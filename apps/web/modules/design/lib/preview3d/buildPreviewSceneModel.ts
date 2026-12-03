import type { LayoutData } from "@/modules/design/data/layouts"
import { flattenLayout } from "@/modules/design/lib/design/layout"
import {
  buildGlobalDistributedColors,
  resolveKeycapAppearance,
} from "@/modules/design/lib/design/resolveKeycapAppearance"
import { keyCentersFromDefs } from "@/modules/design/lib/design/distributeGradientColors"
import { buildImageProjectionAtlasSpec } from "@/modules/design/lib/design/imageProjection"
import { normalizeKeyShape, type KeyShape } from "@/modules/design/types/design"
import { buildLegendDrawList } from "./legendAtlas"
import { buildKeyboardCase } from "./buildKeyboardCase"
import { getKeyboardBounds, keyDefToWorld } from "./layoutToWorld"
import {
  expectedKeycapModelName,
  resolveKeycapModel,
} from "./modelContract"
import type {
  PreviewDesignStateInput,
  PreviewKey,
  PreviewSceneModel,
} from "./types"

/**
 * 纯函数：layout + 设计状态快照 → PreviewSceneModel。
 * 不依赖 React / Zustand / Three；可供单测与场景组件共用。
 */
export function buildPreviewSceneModel(
  layout: LayoutData,
  designState: PreviewDesignStateInput,
): PreviewSceneModel {
  const flatKeys = flattenLayout(layout)
  const baseUnit =
    Number.isFinite(layout.baseUnit) && layout.baseUnit > 0
      ? layout.baseUnit
      : 54

  const selected = new Set(designState.selectedKeycapIds)
  const pressed = new Set(designState.pressedKeyIds ?? [])
  const g = designState.globalKeycapStyle
  const globalDistributedColors = buildGlobalDistributedColors(
    g.color,
    keyCentersFromDefs(flatKeys),
  )

  const missingSet = new Set<string>()
  const substitutedShapeSet = new Set<KeyShape>()

  const imageProjectionAtlas = buildImageProjectionAtlasSpec({
    elements: designState.canvasElements ?? [],
    assetMap: designState.assetMap ?? {},
    baseUnit,
    keys: flatKeys.map((k) => ({
      keyId: k.keyId,
      x: k.x,
      y: k.y,
      w: k.w,
      h: k.h,
      shape: k.shape,
      rotationDeg: k.rotationDeg,
    })),
    liveDragOverrides: designState.liveDragOverrides,
  })
  const legendAtlas = buildLegendDrawList(layout, designState)

  const keys: PreviewKey[] = flatKeys.map((key) => {
    const appearance = resolveKeycapAppearance({
      globalStyle: g,
      layers: designState.layers,
      layerOverrides: designState.layerKeycapOverrides,
      keyId: key.keyId,
      defaultLabel: key.label,
      globalDistributedColors,
    })
    const { position, size, rotationYRad } = keyDefToWorld(key, baseUnit)
    const shape = normalizeKeyShape(key.shape)
    const lookup = {
      profile: designState.keycapProfile,
      w: key.w,
      h: key.h,
      rowLevel: key.rowLevel,
      shape,
    }
    const model = resolveKeycapModel(lookup)
    if (model?.substitutedShape) substitutedShapeSet.add(model.substitutedShape)
    if (!model) {
      const expected = expectedKeycapModelName(lookup)
      if (expected) missingSet.add(expected)
    }

    return {
      id: key.keyId,
      label: appearance.labelText,
      shape,
      section: key.section ?? "base",
      rowLevel: key.rowLevel,
      position,
      sizeU: [size[0], size[2]],
      rotationYRad,
      modelPath: model?.path,
      color: appearance.color,
      labelColor: appearance.labelColor,
      labelsHidden: appearance.labelsHidden,
      selected: selected.has(key.keyId),
      pressed: pressed.has(key.keyId),
      emphasis: designState.keyEmphasis?.[key.keyId] ?? null,
      visible: appearance.visible,
    }
  })

  const missingModels = Array.from(missingSet).sort()
  const substitutedShapes = Array.from(substitutedShapeSet).sort()

  const worldBounds = getKeyboardBounds(flatKeys)
  const bounds = {
    min: worldBounds.min,
    max: worldBounds.max,
    center: worldBounds.center,
    width: worldBounds.width,
    depth: worldBounds.depth,
  }
  const baseKeys = flatKeys.filter((key) => key.section === "base")
  const caseBounds = getKeyboardBounds(baseKeys)
  const keyboardCase = buildKeyboardCase(
    designState.templateId,
    caseBounds,
    designState.keyboardCasePaint,
  )

  const geometryRevision = [
    `${designState.templateId}:${designState.keycapProfile}:${flatKeys.length}`,
    keyboardCase?.modelPath ?? "no-case",
    keys
      .map(
        (k) =>
          `${k.id}:${k.sizeU[0]}x${k.sizeU[1]}:${k.rotationYRad}:${k.shape}:${k.modelPath ?? "-"}`,
      )
      .join("|"),
  ].join(":")

  const layerRevision = designState.layers
    .map(
      (l) =>
        `${l.id}:${l.visible ? 1 : 0}:${l.opacity}:${l.labelsHidden ? 1 : 0}`,
    )
    .join(",")

  const overridesRevision = Object.entries(designState.layerKeycapOverrides)
    .map(([layerId, byKey]) => {
      const keysPart = Object.entries(byKey ?? {})
        .map(([keyId, o]) => {
          if (!o) return `${keyId}:`
          return `${keyId}:${o.color ?? ""}|${o.labelColor ?? ""}|${o.labelText ?? ""}|${o.borderColor ?? ""}|${o.borderHidden ?? ""}|${o.fontSize ?? ""}|${o.fontFamily ?? ""}|${o.fontWeight ?? ""}|${o.fontStyle ?? ""}|${o.letterSpacing ?? ""}|${o.lineHeightRatio ?? ""}|${o.labelOffsetX ?? ""}|${o.labelOffsetY ?? ""}`
        })
        .sort()
        .join(";")
      return `${layerId}>{${keysPart}}`
    })
    .sort()
    .join(",")

  const appearanceRevision = [
    designState.keyboardCasePaint,
    g.color,
    g.labelColor,
    g.borderColor,
    g.borderHidden ? 1 : 0,
    g.fontSize,
    designState.fontFamily,
    designState.fontWeight,
    designState.fontStyle,
    layerRevision,
    overridesRevision,
  ].join("||")

  const selectionRevision = designState.selectedKeycapIds.join(",")
  const pressedRevision = (designState.pressedKeyIds ?? []).join(",")
  const emphasisRevision = Object.entries(designState.keyEmphasis ?? {})
    .map(([id, e]) => `${id}:${e.color}:${e.mix}:${e.glow}`)
    .join(",")
  const missingRevision = missingModels.join(",")

  return {
    templateId: designState.templateId,
    baseUnit,
    keys,
    bounds,
    case: keyboardCase,
    missingModels,
    substitutedShapes,
    imageProjectionAtlas,
    legendAtlas,
    revision: `${geometryRevision}#${appearanceRevision}#${selectionRevision}#${pressedRevision}#${emphasisRevision}#${missingRevision}#${imageProjectionAtlas.revision}#${legendAtlas.revision}`,
  }
}
