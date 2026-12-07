/** 模板与 base 键区包围盒 → 真实 GLB 外壳视图模型（纯函数，无 Three）。 */

import {
  getLinearGradientProjection,
  resolvePaint,
} from "@/modules/design/lib/design/gradientUtils"
import {
  CASE_BODY_COLOR,
  MODEL_SCALE,
} from "./constants"
import { resolveCaseModelAsset } from "./caseModelContract"
import type { KeyboardWorldBounds } from "./layoutToWorld"
import type { PreviewCase } from "./types"

export function buildKeyboardCase(
  templateId: string,
  bounds: KeyboardWorldBounds,
  keyboardPaint: string,
): PreviewCase | null {
  const asset = resolveCaseModelAsset(templateId)
  if (!asset) return null

  const [cx, , cz] = bounds.center
  const position: [number, number, number] = [cx, 0, cz]
  const localMin = asset.localBoundsMeters.min
  const localMax = asset.localBoundsMeters.max
  const tiltRad = (asset.typingAngleDeg * Math.PI) / 180

  // 绕 X 轴旋转 tiltRad 后 z' = y·sin + z·cos；取局部 AABB 四个 YZ 角点的极值
  let minZ = Infinity
  let maxZ = -Infinity
  for (const y of [localMin[1], localMax[1]]) {
    for (const z of [localMin[2], localMax[2]]) {
      const tz = y * Math.sin(tiltRad) + z * Math.cos(tiltRad)
      minZ = Math.min(minZ, tz)
      maxZ = Math.max(maxZ, tz)
    }
  }

  const min: [number, number, number] = [
    cx + localMin[0] * MODEL_SCALE,
    asset.restingYMeters.min * MODEL_SCALE,
    cz + minZ * MODEL_SCALE,
  ]
  const max: [number, number, number] = [
    cx + localMax[0] * MODEL_SCALE,
    asset.restingYMeters.max * MODEL_SCALE,
    cz + maxZ * MODEL_SCALE,
  ]
  const bodyPaint = resolvePaint(keyboardPaint, CASE_BODY_COLOR)
  const paintProjection =
    bodyPaint.kind === "linear-gradient"
      ? getLinearGradientProjection(bodyPaint.gradient.angle, {
          minX: min[0],
          minY: min[2],
          maxX: max[0],
          maxY: max[2],
        })
      : null

  return {
    modelPath: asset.path,
    assetLayoutId: asset.layoutId,
    position,
    scale: MODEL_SCALE,
    tiltRad,
    bounds: {
      min,
      max,
      center: [
        (min[0] + max[0]) / 2,
        (min[1] + max[1]) / 2,
        (min[2] + max[2]) / 2,
      ],
      width: max[0] - min[0],
      depth: max[2] - min[2],
    },
    bodyPaint,
    paintProjection,
  }
}
