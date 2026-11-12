"use client"

import { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber"
import { MathUtils, type Group } from "three"
import { KEYCAP_PRESS_TRAVEL_U, PLACEHOLDER_COLOR, PLACEHOLDER_KEY_HEIGHT } from "@/modules/design/lib/preview3d/constants"
import {
  createKeycapDyeSubMaterial,
  syncDyeSubAppearance,
} from "@/modules/design/lib/preview3d/keycapDyeSubMaterial"
import type { PreviewKey } from "@/modules/design/lib/preview3d/types"
import { useSharedDyeSubUniforms } from "./KeycapDecalProvider"

/** 与 KeycapMesh 一致：超过此位移视为拖拽，不触发选中 */
const CLICK_DELTA_PX = 5

interface PlaceholderKeycapProps {
  previewKey: PreviewKey
  /** shiftKey 为 true 表示 Shift+点击（追加/切换选中） */
  onSelect?: (shiftKey: boolean) => void
  /** 双击进入单键帽编辑模态 */
  onEnterEdit?: () => void
}

/**
 * 缺模占位键帽：消费 PreviewKey。
 * 线框半透明，避免与真模混淆。
 * 原点为底面中心（与 GLB 一致），box 几何中心上移半高。
 * 选中用 emissive，不替换设计色（与 KeycapMesh 一致）。
 * 同样参与世界空间贴花，便于缺模时仍能预览连续图案。
 */
export function PlaceholderKeycap({ previewKey, onSelect, onEnterEdit }: PlaceholderKeycapProps) {
  const invalidate = useThree((s) => s.invalidate)
  const gl = useThree((s) => s.gl)
  const groupRef = useRef<Group>(null)
  const shared = useSharedDyeSubUniforms()
  const [sx, sz] = previewKey.sizeU
  const color = previewKey.color || PLACEHOLDER_COLOR
  const selected = previewKey.selected
  const emphasis = previewKey.emphasis
  const [x, y, z] = previewKey.position
  const targetY = previewKey.pressed ? y - KEYCAP_PRESS_TRAVEL_U : y

  const material = useMemo(
    () =>
      createKeycapDyeSubMaterial({
        shared,
        color,
        selected,
        transparent: true,
        opacity: 0.55,
        wireframe: true,
        roughness: 0.7,
        metalness: 0,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 材质实例创建一次
    [shared],
  )

  useEffect(() => {
    return () => {
      material.dispose()
    }
  }, [material])

  useEffect(() => {
    syncDyeSubAppearance(material, { color, selected, emphasis })
    if (!selected && !emphasis) {
      // 占位未选中时保留微弱暖色 emissive，与旧视觉接近
      material.emissive.set("#664400")
      material.emissiveIntensity = 0.15
    }
    invalidate()
  }, [invalidate, material, color, selected, emphasis, sx, sz])

  useEffect(() => {
    invalidate()
  }, [invalidate, targetY])

  useFrame((_state, delta) => {
    const group = groupRef.current
    if (!group) return
    const damping = previewKey.pressed ? 34 : 22
    const nextY = MathUtils.damp(group.position.y, targetY, damping, delta)
    if (Math.abs(nextY - targetY) < 0.0005) {
      group.position.y = targetY
      return
    }
    group.position.y = nextY
    invalidate()
  })

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > CLICK_DELTA_PX) return
    onSelect?.(e.shiftKey)
  }

  const handleDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > CLICK_DELTA_PX) return
    onEnterEdit?.()
  }

  const interactive = !!(onSelect || onEnterEdit)

  return (
    <group
      ref={groupRef}
      position={[x, y, z]}
      rotation={[0, previewKey.rotationYRad, 0]}
    >
      <mesh
        position={[0, PLACEHOLDER_KEY_HEIGHT / 2, 0]}
        material={material as never}
        onClick={onSelect ? handleClick : undefined}
        onDoubleClick={onEnterEdit ? handleDoubleClick : undefined}
        onPointerOver={
          interactive
            ? (e) => {
                e.stopPropagation()
                gl.domElement.style.cursor = "pointer"
              }
            : undefined
        }
        onPointerOut={
          interactive
            ? () => {
                gl.domElement.style.cursor = "auto"
              }
            : undefined
        }
      >
        <boxGeometry args={[sx, PLACEHOLDER_KEY_HEIGHT, sz]} />
      </mesh>
    </group>
  )
}
