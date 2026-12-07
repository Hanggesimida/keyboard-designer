"""
参数化生成客制化风格键盘外壳（在 Blender 内执行）。

坐标（Blender）：米；X 向右、Y 向后、Z 向上。
原点：键区中心、键帽底面所在平面（键盘局部坐标，未施加打字角度）。
导出 glTF（+Y up）后对应 Three：X 右、Y 上、Z 朝使用者。

用法（Blender Python）：
    import runpy
    mod = runpy.run_path(r".../generate_case.py")
    mod["build_case"](mod["layout_params"]("ansi-65"), name="ANSI65")

批量导出全部配列（命令行，无界面）：
    blender --background --factory-startup --python generate_case.py -- <GLB 输出目录> <契约 JSON 路径>
"""

import json
import math
import os
from dataclasses import dataclass

import bmesh
import bpy

U = 0.01905

LAYOUT_DIR = os.path.normpath(
    os.path.join(
        os.path.dirname(os.path.abspath(__file__)),
        "..", "..", "..", "apps", "web", "modules", "design", "data", "layouts",
    )
)

# 模板 ID → (历史 GLB 资产 ID, Blender 根节点前缀)
LAYOUTS = {
    "ansi-60": ("ansi-61", "ANSI60"),
    "ansi-65": ("ansi-68", "ANSI65"),
    "ansi-75": ("ansi-80", "ANSI75"),
    "ansi-75-84": ("ansi-81", "ANSI75_84"),
    "ansi-tkl": ("ansi-87", "ANSI_TKL"),
    "ansi-1800": ("ansi-99", "ANSI1800"),
    "ansi-104": ("ansi-104", "ANSI104"),
    "ansi-108": ("ansi-108", "ANSI108"),
}

BODY_MATERIAL = "CaseBody_Anodized_Navy"
EDGE_MATERIAL = "CaseEdge_Anodized"
PLATE_MATERIAL = "Plate_Dark_Satin"
RUBBER_MATERIAL = "Rubber"
PORT_MATERIAL = "USB_Interior"
PORT_SHELL_MATERIAL = "USB_Shell"


@dataclass
class CaseParams:
    keybed_w_u: float
    keybed_d_u: float
    # 键位占位 (x, y, w, h)，布局 u，原点为键区左上角、y 向前；为空时整块键区开一个孔
    keys: tuple = ()
    # 键位占位与开孔侧壁的间隙
    clearance: float = 0.0008
    bezel_side: float = 0.0095
    bezel_front: float = 0.0095
    bezel_back: float = 0.0115
    corner_radius: float = 0.0055
    corner_segments: int = 14
    # 顶面相对键帽底面的高度
    rim_top: float = 0.0020
    top_chamfer: float = 0.0016
    opening_chamfer: float = 0.0006
    # 开孔侧壁处的圆角：凸角（开孔向外）与凹角（壳体伸入开孔）
    opening_radius: float = 0.0010
    opening_inner_radius: float = 0.0009
    opening_segments: int = 4
    plate_top: float = -0.0055
    # 局部坐标下前缘厚度（顶面到底面）
    front_thickness: float = 0.0185
    typing_angle_deg: float = 6.5
    bottom_chamfer: float = 0.0008
    # 分模线：顶面以下深度、高度、内凹深度
    seam_depth: float = 0.0095
    seam_height: float = 0.0006
    seam_inset: float = 0.0005
    foot_size: tuple = (0.022, 0.009)
    foot_height: float = 0.0015


def _rounded_rect(x0, y0, x1, y1, r, seg):
    """逆时针，四角各 seg+1 点；不同 r 生成的环点数与拓扑一致，便于桥接。"""
    r = max(r, 1e-5)
    corners = [
        (x1 - r, y0 + r, -math.pi / 2),
        (x1 - r, y1 - r, 0.0),
        (x0 + r, y1 - r, math.pi / 2),
        (x0 + r, y0 + r, math.pi),
    ]
    pts = []
    for cx, cy, a0 in corners:
        for i in range(seg + 1):
            a = a0 + (math.pi / 2) * i / seg
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def layout_params(template_id, **overrides):
    """读取 apps/web 的布局 JSON，生成该配列的 CaseParams。"""
    with open(os.path.join(LAYOUT_DIR, f"{template_id}.json"), encoding="utf-8") as f:
        layout = json.load(f)
    keys = [(k["x"], k["y"], k["w"], k["h"]) for row in layout["rows"] for k in row["keys"]]
    x0 = min(k[0] for k in keys)
    y0 = min(k[1] for k in keys)
    x1 = max(k[0] + k[2] for k in keys)
    y1 = max(k[1] + k[3] for k in keys)
    return CaseParams(
        keybed_w_u=x1 - x0,
        keybed_d_u=y1 - y0,
        keys=tuple((x - x0, y - y0, w, h) for x, y, w, h in keys),
        **overrides,
    )


def _key_outlines(p: CaseParams):
    """键位占位合并成开孔轮廓：逆时针多边形列表，Blender 坐标（米），以键区中心为原点。"""
    keys = p.keys or ((0, 0, p.keybed_w_u, p.keybed_d_u),)
    cx, cy = p.keybed_w_u / 2, p.keybed_d_u / 2
    rects = [
        (round(x - cx, 6), round(cy - y - h, 6), round(x + w - cx, 6), round(cy - y, 6))
        for x, y, w, h in keys
    ]
    xs = sorted({v for r in rects for v in (r[0], r[2])})
    ys = sorted({v for r in rects for v in (r[1], r[3])})
    covered = set()
    for i in range(len(xs) - 1):
        mx = (xs[i] + xs[i + 1]) / 2
        for j in range(len(ys) - 1):
            my = (ys[j] + ys[j + 1]) / 2
            if any(r[0] < mx < r[2] and r[1] < my < r[3] for r in rects):
                covered.add((i, j))

    # 被覆盖单元格的外露边，方向使内部位于左侧
    edges = {}
    for i, j in covered:
        x0, x1, y0, y1 = xs[i], xs[i + 1], ys[j], ys[j + 1]
        for (ni, nj), a, b in (
            ((i, j - 1), (x0, y0), (x1, y0)),
            ((i + 1, j), (x1, y0), (x1, y1)),
            ((i, j + 1), (x1, y1), (x0, y1)),
            ((i - 1, j), (x0, y1), (x0, y0)),
        ):
            if (ni, nj) not in covered:
                edges.setdefault(a, []).append(b)

    def direction(a, b):
        return (math.copysign(1, b[0] - a[0]) if b[0] != a[0] else 0, math.copysign(1, b[1] - a[1]) if b[1] != a[1] else 0)

    loops = []
    while edges:
        start = next(iter(edges))
        loop, cur, prev_dir = [], start, None
        while True:
            ends = edges[cur]
            nxt = ends[0]
            if len(ends) > 1 and prev_dir:
                # 对角相接处优先左转，保持各团簇独立
                nxt = max(ends, key=lambda e: prev_dir[0] * direction(cur, e)[1] - prev_dir[1] * direction(cur, e)[0])
            ends.remove(nxt)
            if not ends:
                del edges[cur]
            d = direction(cur, nxt)
            if d != prev_dir:
                loop.append(cur)
            prev_dir = d
            cur = nxt
            if cur == start:
                break
        if direction(loop[-1], loop[0]) == direction(loop[0], loop[1]):
            loop.pop(0)
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(loop, loop[1:] + loop[:1]))
        if area <= 0:
            raise ValueError("键位轮廓内出现孤岛，开孔无法表示为简单多边形")
        loops.append([(x * U, y * U) for x, y in loop])
    return loops


def _outline_ring(loop, offset, r_convex, r_concave, seg):
    """直角轮廓向外偏移 offset 并倒圆角；同一轮廓不同偏移生成的环点数一致，便于桥接。"""
    n = len(loop)
    dirs = []
    for i in range(n):
        (ax, ay), (bx, by) = loop[i], loop[(i + 1) % n]
        length = math.hypot(bx - ax, by - ay)
        dirs.append(((bx - ax) / length, (by - ay) / length))
    corners = []
    for i in range(n):
        din, dout = dirs[i - 1], dirs[i]
        x = loop[i][0] + offset * (din[1] + dout[1])
        y = loop[i][1] - offset * (din[0] + dout[0])
        corners.append(((x, y), din, dout, din[0] * dout[1] - din[1] * dout[0] > 0))
    pts = []
    for i, (c, din, dout, convex) in enumerate(corners):
        prev_c, next_c = corners[i - 1][0], corners[(i + 1) % n][0]
        r = r_convex if convex else r_concave
        r = max(min(r, 0.45 * math.dist(prev_c, c), 0.45 * math.dist(c, next_c)), 1e-5)
        center = (c[0] - r * din[0] + r * dout[0], c[1] - r * din[1] + r * dout[1])
        a0 = math.atan2(-dout[1], -dout[0])
        sweep = math.pi / 2 if convex else -math.pi / 2
        for k in range(seg + 1):
            a = a0 + sweep * k / seg
            pts.append((center[0] + r * math.cos(a), center[1] + r * math.sin(a)))
    return pts


def _material(name, color, metallic, roughness, clearcoat=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    for key in ("Coat Weight", "Clearcoat"):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = clearcoat
            break
    mat.diffuse_color = (*color, 1.0)
    return mat


def ensure_materials():
    return {
        BODY_MATERIAL: _material(BODY_MATERIAL, (0.035, 0.045, 0.07), 0.75, 0.38),
        EDGE_MATERIAL: _material(EDGE_MATERIAL, (0.035, 0.045, 0.07), 0.85, 0.22),
        PLATE_MATERIAL: _material(PLATE_MATERIAL, (0.018, 0.018, 0.02), 0.6, 0.5),
        RUBBER_MATERIAL: _material(RUBBER_MATERIAL, (0.01, 0.01, 0.01), 0.0, 0.9),
        PORT_MATERIAL: _material(PORT_MATERIAL, (0.004, 0.004, 0.005), 0.0, 0.8),
        PORT_SHELL_MATERIAL: _material(PORT_SHELL_MATERIAL, (0.6, 0.6, 0.62), 1.0, 0.3),
    }


class _Geometry:
    def __init__(self, p: CaseParams):
        self.p = p
        hw = p.keybed_w_u * U / 2
        hd = p.keybed_d_u * U / 2
        self.out_x0 = -hw - p.bezel_side
        self.out_x1 = hw + p.bezel_side
        self.out_y0 = -hd - p.bezel_front
        self.out_y1 = hd + p.bezel_back
        self.slope = math.tan(math.radians(p.typing_angle_deg))

    def bottom_z(self, y):
        """局部坐标下底面：前缘最薄、向后加厚（世界坐标中底面水平）。"""
        p = self.p
        return p.rim_top - p.front_thickness - (y - self.out_y0) * self.slope

    def outer(self, inset):
        p = self.p
        return _rounded_rect(
            self.out_x0 + inset,
            self.out_y0 + inset,
            self.out_x1 - inset,
            self.out_y1 - inset,
            p.corner_radius - inset,
            p.corner_segments,
        )

    def opening(self, loop, outset):
        """开孔环：侧壁处 outset=0，向外为正（凸角圆角随之变大、凹角随之变小）。"""
        p = self.p
        return _outline_ring(
            loop,
            p.clearance + outset,
            p.opening_radius + outset,
            p.opening_inner_radius - outset,
            p.opening_segments,
        )


def _ring(bm, pts, z):
    if callable(z):
        return [bm.verts.new((x, y, z(y))) for x, y in pts]
    return [bm.verts.new((x, y, z)) for x, y in pts]


def _bridge(bm, upper, lower, mat_index):
    n = len(upper)
    faces = []
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((upper[i], upper[j], lower[j], lower[i]))
        f.material_index = mat_index
        faces.append(f)
    return faces


def _new_object(name, mesh, parent, collection):
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj.parent = parent
    return obj


def _to_mesh(bm, name, sharp_angle_deg=32):
    """平滑着色，夹角超过阈值的边标记为硬边（glTF 导出时据此拆分法线）。"""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    threshold = math.radians(sharp_angle_deg)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0.0) > threshold)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def build_body(g: _Geometry, mats, name):
    p = g.p
    bm = bmesh.new()
    BODY, EDGE, PLATE = 0, 1, 2

    top = p.rim_top
    seam_top = top - p.seam_depth + p.seam_height / 2
    seam_bot = top - p.seam_depth - p.seam_height / 2

    def above_bottom(offset):
        return lambda y: g.bottom_z(y) + offset

    outer_rings = [
        _ring(bm, g.outer(p.top_chamfer), top),
        _ring(bm, g.outer(0), top - p.top_chamfer),
        _ring(bm, g.outer(0), seam_top),
        _ring(bm, g.outer(p.seam_inset), seam_top),
        _ring(bm, g.outer(p.seam_inset), seam_bot),
        _ring(bm, g.outer(0), seam_bot),
        _ring(bm, g.outer(0), above_bottom(p.bottom_chamfer)),
        _ring(bm, g.outer(p.bottom_chamfer), g.bottom_z),
    ]
    outer_mats = [EDGE, BODY, BODY, BODY, BODY, BODY, BODY]
    for (a, b), m in zip(zip(outer_rings, outer_rings[1:]), outer_mats):
        _bridge(bm, a, b, m)

    bottom = bm.faces.new(list(reversed(outer_rings[-1])))
    bottom.material_index = BODY

    # 顶盖按键位团簇开孔：倒角 → 侧壁 → 孔底露出定位板
    top_loops = [outer_rings[0]]
    for loop in _key_outlines(p):
        rings = [
            _ring(bm, g.opening(loop, p.opening_chamfer), top),
            _ring(bm, g.opening(loop, 0), top - p.opening_chamfer),
            _ring(bm, g.opening(loop, 0), p.plate_top),
        ]
        _bridge(bm, rings[0], rings[1], EDGE)
        _bridge(bm, rings[1], rings[2], BODY)
        floor = bm.faces.new(rings[2])
        floor.material_index = PLATE
        top_loops.append(rings[0])

    top_edges = [
        bm.edges.get((ring[i], ring[(i + 1) % len(ring)]))
        for ring in top_loops
        for i in range(len(ring))
    ]
    filled = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=top_edges, normal=(0, 0, 1))
    for f in filled["geom"]:
        if isinstance(f, bmesh.types.BMFace):
            f.material_index = BODY

    mesh = _to_mesh(bm, name)
    for key in (BODY_MATERIAL, EDGE_MATERIAL, PLATE_MATERIAL):
        mesh.materials.append(mats[key])
    return mesh


def _rounded_box(name, w, h, d, r, mat, seg=8):
    """XY 平面圆角矩形挤出，Z 方向 0..d。"""
    bm = bmesh.new()
    pts = _rounded_rect(-w / 2, -h / 2, w / 2, h / 2, r, seg)
    lo = _ring(bm, pts, 0.0)
    hi = _ring(bm, pts, d)
    _bridge(bm, hi, lo, 0)
    bm.faces.new(list(reversed(lo)))
    bm.faces.new(hi)
    mesh = _to_mesh(bm, name, 40)
    mesh.materials.append(mat)
    return mesh


def build_case(params: CaseParams, name: str, collection=None):
    """生成外壳层级：{name}_CaseRoot 下包含 CaseBody、RubberFoot_*、USB_C_*。"""
    collection = collection or bpy.context.scene.collection
    mats = ensure_materials()
    g = _Geometry(params)
    p = params

    root = bpy.data.objects.new(f"{name}_CaseRoot", None)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = 0.02
    collection.objects.link(root)

    _new_object("CaseBody", build_body(g, mats, f"{name}_CaseBody"), root, collection)

    # 脚垫贴合倾斜底面
    fw, fd = p.foot_size
    fx = g.out_x1 - 0.028 - fw / 2
    for i, (sx, y) in enumerate(
        [(-1, g.out_y0 + 0.016), (1, g.out_y0 + 0.016), (-1, g.out_y1 - 0.016), (1, g.out_y1 - 0.016)],
        start=1,
    ):
        mesh = _rounded_box(f"{name}_RubberFoot_{i:02d}", fw, fd, p.foot_height, fd / 2, mats[RUBBER_MATERIAL])
        foot = _new_object(f"RubberFoot_{i:02d}", mesh, root, collection)
        foot.rotation_euler.x = math.pi - math.atan(g.slope)
        foot.location = (sx * fx, y, g.bottom_z(y) + 0.0002)

    # 后侧 USB-C：深色开口 + 金属外圈，嵌入后壁
    port_z = p.rim_top - p.seam_depth - 0.0062
    for obj_name, w, h, depth, mat_key in (
        ("USB_C_Recess", 0.0112, 0.0046, 0.0006, PORT_SHELL_MATERIAL),
        ("USB_C_Opening", 0.0090, 0.0032, 0.0008, PORT_MATERIAL),
    ):
        mesh = _rounded_box(f"{name}_{obj_name}", w, h, depth, h / 2, mats[mat_key])
        port = _new_object(obj_name, mesh, root, collection)
        port.rotation_euler.x = -math.pi / 2
        port.location = (0.0, g.out_y1 + depth - 0.0005, port_z)

    return root, g


def case_contract(root, typing_angle_deg):
    """按 Three 坐标（x, z_b, -y_b）统计 caseModelContract 所需数值（米）。"""
    inv = root.matrix_world.inverted()
    pts = []
    for obj in root.children_recursive:
        if obj.type != "MESH":
            continue
        m = inv @ obj.matrix_world
        pts.extend(m @ v.co for v in obj.data.vertices)
    three = [(p.x, p.z, -p.y) for p in pts]
    t = math.radians(typing_angle_deg)
    # Three 中绕 X 轴旋转 +t：y' = y cos t - z sin t，后侧（-Z）抬起
    tilted_y = [y * math.cos(t) - z * math.sin(t) for _, y, z in three]
    r = lambda v: round(v, 6)
    return {
        "min": [r(min(p[i] for p in three)) for i in range(3)],
        "max": [r(max(p[i] for p in three)) for i in range(3)],
        "typingAngleDeg": typing_angle_deg,
        "restingMinY": r(min(tilted_y)),
        "restingMaxY": r(max(tilted_y)),
    }


def export_case(root, path):
    """只导出外壳层级；导出期间临时解除父级，保证 GLB 位于键盘局部坐标。

    root 必须位于当前场景：Blender 5.2 的 glTF 导出器导出其他场景的对象会崩溃。
    """
    view_layer = bpy.context.view_layer
    parent = root.parent
    root.parent = None
    view_layer.update()
    for obj in view_layer.objects:
        obj.select_set(False, view_layer=view_layer)
    for obj in [root, *root.children_recursive]:
        obj.select_set(True, view_layer=view_layer)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=False,
    )
    root.parent = parent


def build_all(out_dir, **overrides):
    """在当前场景的临时集合中逐个生成、导出全部配列，返回 {模板 ID: case_contract}。"""
    collection = bpy.data.collections.new("_CaseExport")
    bpy.context.scene.collection.children.link(collection)
    results = {}
    try:
        for template_id, (asset_id, prefix) in LAYOUTS.items():
            params = layout_params(template_id, **overrides)
            root, _ = build_case(params, prefix, collection)
            root.name = f"{prefix}_CaseRoot"
            for obj in root.children:
                obj.name = obj.name.split(".")[0]
            export_case(root, f"{out_dir}/{asset_id}.glb")
            results[template_id] = case_contract(root, params.typing_angle_deg)
            for obj in [*root.children_recursive, root]:
                mesh = obj.data if obj.type == "MESH" else None
                bpy.data.objects.remove(obj)
                if mesh and mesh.users == 0:
                    bpy.data.meshes.remove(mesh)
    finally:
        bpy.data.collections.remove(collection)
    return results


if __name__ == "__main__":
    import json
    import sys

    out_dir, contract_path = sys.argv[sys.argv.index("--") + 1 :][:2]
    with open(contract_path, "w", encoding="utf-8") as f:
        json.dump(build_all(out_dir), f, indent=2)
