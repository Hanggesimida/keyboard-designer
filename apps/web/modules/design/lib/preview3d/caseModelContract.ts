/**
 * 外壳 GLB 资产契约。
 *
 * - 单位：米；Y-up，X 为宽、Z 为深
 * - 原点：键区中心、键帽底面所在平面（键盘局部坐标，未倾斜）
 * - localBoundsMeters：包含脚垫与 USB 结构的完整场景 AABB
 * - typingAngleDeg：整盘（外壳 + 键帽）绕原点 X 轴后仰的角度；0 为平放
 * - restingYMeters：倾斜后整盘的 Y 范围，min 即桌面高度
 *
 * 外壳由 artifacts/blender/keybeds/generate_case.py 批量生成，
 * 数值取自其 case_contract() 输出；重新生成 GLB 后需同步更新此处。
 *
 * GLB 文件名沿用历史资产 ID（如 ansi-61.glb），与当前模板规范 ID 通过
 * CASE_MODEL_REGISTRY 映射，避免改名导致现有外壳资产失效。
 */

import { resolveLayoutId } from "@/modules/design/data/layouts"

export type CaseModelVec3 = readonly [number, number, number]

export interface CaseModelAsset {
  path: string
  /** GLB 文件及资产内声明的布局 ID；可与当前模板 ID 不同 */
  layoutId: string
  localBoundsMeters: {
    min: CaseModelVec3
    max: CaseModelVec3
  }
  typingAngleDeg: number
  restingYMeters: {
    min: number
    max: number
  }
}

const CASE_DIR = "/models/cases"
const TYPING_ANGLE_DEG = 6.5

function defineCaseAsset(
  assetLayoutId: string,
  contract: {
    min: CaseModelVec3
    max: CaseModelVec3
    restingMinY: number
    restingMaxY: number
  },
): CaseModelAsset {
  return {
    path: `${CASE_DIR}/${assetLayoutId}.glb`,
    layoutId: assetLayoutId,
    localBoundsMeters: { min: contract.min, max: contract.max },
    typingAngleDeg: TYPING_ANGLE_DEG,
    restingYMeters: { min: contract.restingMinY, max: contract.restingMaxY },
  }
}

const ANSI_60_CASE = defineCaseAsset("ansi-61", {
  min: [-0.152375, -0.029722, -0.060225],
  max: [0.152375, 0.002, 0.057125],
  restingMinY: -0.024162,
  restingMaxY: 0.008499,
})
const ANSI_65_CASE = defineCaseAsset("ansi-68", {
  min: [-0.1619, -0.029722, -0.060225],
  max: [0.1619, 0.002, 0.057125],
  restingMinY: -0.024162,
  restingMaxY: 0.008499,
})
const ANSI_75_CASE = defineCaseAsset("ansi-80", {
  min: [-0.1619, -0.032435, -0.072131],
  max: [0.1619, 0.002, 0.069031],
  restingMinY: -0.02551,
  restingMaxY: 0.009847,
})
const ANSI_75_84_CASE = defineCaseAsset("ansi-81", {
  min: [-0.1619, -0.031892, -0.06975],
  max: [0.1619, 0.002, 0.06665],
  restingMinY: -0.02524,
  restingMaxY: 0.009577,
})
const ANSI_TKL_CASE = defineCaseAsset("ansi-87", {
  min: [-0.183331, -0.032435, -0.072131],
  max: [0.183331, 0.002, 0.069031],
  restingMinY: -0.02551,
  restingMaxY: 0.009847,
})
const ANSI_104_CASE = defineCaseAsset("ansi-104", {
  min: [-0.223813, -0.032435, -0.072131],
  max: [0.223813, 0.002, 0.069031],
  restingMinY: -0.02551,
  restingMaxY: 0.009847,
})
const ANSI_1800_CASE = defineCaseAsset("ansi-99", {
  min: [-0.192856, -0.032706, -0.073322],
  max: [0.192856, 0.002, 0.070222],
  restingMinY: -0.025645,
  restingMaxY: 0.009982,
})
const ANSI_108_CASE = defineCaseAsset("ansi-108", {
  min: [-0.223813, -0.032435, -0.072131],
  max: [0.223813, 0.002, 0.069031],
  restingMinY: -0.02551,
  restingMaxY: 0.009847,
})

/** 以规范模板 ID 为键。 */
export const CASE_MODEL_REGISTRY: Readonly<Record<string, CaseModelAsset>> = {
  "ansi-60": ANSI_60_CASE,
  "ansi-65": ANSI_65_CASE,
  "ansi-75": ANSI_75_CASE,
  "ansi-75-84": ANSI_75_84_CASE,
  "ansi-tkl": ANSI_TKL_CASE,
  "ansi-104": ANSI_104_CASE,
  "ansi-1800": ANSI_1800_CASE,
  "ansi-108": ANSI_108_CASE,
  // 108-kit 的 base 区与 108 完全一致；supplement 区不需要外壳。
  "ansi-108-kit": ANSI_108_CASE,
}

export const CASE_MODEL_PATHS: readonly string[] = Array.from(
  new Set(Object.values(CASE_MODEL_REGISTRY).map((asset) => asset.path)),
)

export const CASE_BODY_MATERIAL_NAME = "CaseBody_Anodized_Navy"
export const CASE_EDGE_MATERIAL_NAME = "CaseEdge_Anodized"

export function resolveCaseModelAsset(
  templateId: string,
): CaseModelAsset | null {
  return CASE_MODEL_REGISTRY[resolveLayoutId(templateId)] ?? null
}
