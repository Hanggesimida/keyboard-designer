/**
 * 设计器领域类型（与 React / Three.js 无关）。
 *
 * 坐标契约（全项目统一）：
 * - 设计坐标：X 向右、Y 向下；单位为 u（1u = 布局网格一格）。
 * - Three 坐标：X 向右、Y 向上、Z 朝使用者（空格侧）；`1u = 1 world unit`。
 * - 键帽原点：底面中心（与 GLB 资产一致；Three 中 y = 0 贴地）。
 * - 布局旋转：`rotationDeg` 以槽中心 `(x + w/2, y + h/2)` 为枢轴，设计坐标顺时针为正。
 */

/** 布局中已知的键帽外形；未知值在适配层归一为 `"rect"` */
export type KeyShape = "rect" | "iso" | "stepped"

export type KeySection = "base" | "supplement"

/** 全局键帽造型；standard 保持历史设计使用的现有模型。 */
export type KeycapProfile = "standard" | "moa"

export const DEFAULT_KEYCAP_PROFILE: KeycapProfile = "standard"

export const KEYCAP_PROFILES: readonly KeycapProfile[] = ["standard", "moa"]

/** 导入历史或未知值时统一使用标准造型。 */
export function normalizeKeycapProfile(value: unknown): KeycapProfile {
  return KEYCAP_PROFILES.includes(value as KeycapProfile)
    ? (value as KeycapProfile)
    : DEFAULT_KEYCAP_PROFILE
}

export interface KeyDef {
  keyId: string
  label: string
  /** 设计坐标 X（u），向右为正 */
  x: number
  /** 设计坐标 Y（u），向下为正 */
  y: number
  /** 键宽（u） */
  w: number
  /** 键高（u） */
  h: number
  /**
   * 布局固定旋转（度），可选，缺省 0。
   * 设计坐标顺时针为正；枢轴为槽中心 `(x + w/2, y + h/2)`。
   */
  rotationDeg?: number
  /** 原始 shape 字符串；未知值由 normalizeKeyShape 处理 */
  shape: string
  rowLevel?: string
  /** 键所属区域：标准键盘区（base）或增补键帽区（supplement） */
  section?: KeySection
}

/** 将 layout / JSON 中的 shape 归一为已知联合类型；未知 → `"rect"` */
export function normalizeKeyShape(shape: string | undefined | null): KeyShape {
  if (shape === "iso" || shape === "stepped" || shape === "rect") return shape
  return "rect"
}
