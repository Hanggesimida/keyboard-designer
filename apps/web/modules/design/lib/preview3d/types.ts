import type {
  KeycapProfile,
  KeyShape,
  KeySection,
} from "@/modules/design/types/design"
import type {
  ImageProjectionAtlasSpec,
  TextureMatrixElements,
} from "@/modules/design/lib/design/imageProjection"
import type {
  LinearGradientProjection,
  ResolvedPaint,
} from "@/modules/design/lib/design/gradientUtils"

/** 键帽临时强调（试打的下一键提示、出错热力图） */
export interface KeyEmphasis {
  /** hex */
  color: string
  /** 本体色向强调色混合比例 0–1（浅色键帽也能看清） */
  mix: number
  /** emissive 强度 */
  glow: number
}

/** 与 React / Zustand / Three 无关的单键预览数据 */
export interface PreviewKey {
  id: string
  label: string
  shape: KeyShape
  section: KeySection
  rowLevel?: string
  /** Three 世界坐标：键帽底面中心 [x, y, z]（y ≈ 0 贴地） */
  position: [number, number, number]
  /**
   * 键帽在 XZ 平面上的可视尺寸（世界单位，已扣 gap）。
   * `[widthX, depthZ]`；高度由渲染层使用占位/模型常量。
   */
  sizeU: [number, number]
  /** 绕世界 Y 轴旋转（弧度）；设计顺时针为正时取负值 */
  rotationYRad: number
  /** 命中尺寸族时的 GLB 路径；未命中则走占位兜底 */
  modelPath?: string
  /** 整颗键帽本体色（纯色 hex，已做渐变降级与多层合成） */
  color: string
  labelColor: string
  /** 最顶可见层是否隐藏标签（图集烘焙按层处理；此字段供调试/选择态） */
  labelsHidden: boolean
  selected: boolean
  /** 真实键盘按下 */
  pressed: boolean
  emphasis: KeyEmphasis | null
  visible: boolean
}

/** 图集中单条刻字（SVG 坐标，与 KeycapNode 一致） */
export interface LegendDrawItem {
  keyId: string
  layerId: string
  lines: readonly string[]
  color: string
  opacity: number
  fontSize: number
  /** store 字体引用：`var(--font-xxx)` 或 `uf:{id}` */
  fontFamily: string
  fontWeight: number
  fontStyle: string
  letterSpacing: number
  lineHeight: number
  textX: number
  textYDraw: number
  rotationDeg: number
  pivotX: number
  pivotY: number
}

/** 整盘刻字图集：烘焙输入 + 世界采样矩阵 */
export interface LegendAtlasSpec {
  items: readonly LegendDrawItem[]
  svgWidth: number
  svgHeight: number
  matrixElements: TextureMatrixElements
  revision: string
}

export interface PreviewSceneBounds {
  min: [number, number, number]
  max: [number, number, number]
  center: [number, number, number]
  /** XZ 平面宽度（世界单位） */
  width: number
  /** XZ 平面深度（世界单位） */
  depth: number
}

/** 按布局解析后的真实 GLB 外壳 */
export interface PreviewCase {
  modelPath: string
  /** GLB 内声明的布局 ID；108-kit 复用 108 外壳，值为 ansi-108 */
  assetLayoutId: string
  /** 模型原点放置位置；XZ 为对应 base 键区中心 */
  position: [number, number, number]
  /** 米制 GLB → 1u 世界单位 */
  scale: number
  /** 打字角度（弧度）：外壳与键帽一起绕 position 的 X 轴后仰；0 为平放 */
  tiltRad: number
  /** 倾斜后包含脚垫与 USB 结构的世界包围盒；min[1] 即桌面高度 */
  bounds: PreviewSceneBounds
  /** 主体涂装，来自全局「键盘颜色」。 */
  bodyPaint: ResolvedPaint
  /** 渐变在 Three XZ 平面中的世界坐标投影；纯色时为 null。 */
  paintProjection: LinearGradientProjection | null
}

/** 渲染层只消费此模型，不直接读 layout JSON / store */
export interface PreviewSceneModel {
  templateId: string
  baseUnit: number
  keys: PreviewKey[]
  bounds: PreviewSceneBounds
  /** 当前模板对应的真实外壳；未知模板为 null */
  case: PreviewCase | null
  /**
   * 当前布局未命中的期望 GLB 文件名（去重排序）。
   * 空数组表示全部有真模。
   */
  missingModels: string[]
  /**
   * 当前 Profile 缺模、已用同尺寸替代模型显示的 shape（去重排序），
   * 如 MOA 的阶梯键。
   */
  substitutedShapes: KeyShape[]
  /** 按 2D 规则合成的整盘图片图集，由世界 XZ 正交投影。 */
  imageProjectionAtlas: ImageProjectionAtlasSpec
  /**
   * 整盘刻字图集描述（纯数据）。渲染层烘焙为 CanvasTexture，
   * 仅在键帽顶面世界空间采样。
   */
  legendAtlas: LegendAtlasSpec
  /** 几何/外观/选择态变化标记 */
  revision: string
}

/** buildPreviewSceneModel 所需的设计状态快照（纯数据，非 Zustand） */
export interface PreviewDesignStateInput {
  templateId: string
  keycapProfile: KeycapProfile
  /** 全局字体（store 根字段，不在 globalKeycapStyle 内） */
  fontFamily: string
  fontWeight: number
  fontStyle: string
  /** 全局键盘外壳涂装（store.keyboardCasePaint） */
  keyboardCasePaint: string
  globalKeycapStyle: {
    color: string
    labelColor: string
    borderColor: string
    borderHidden: boolean
    fontSize: number
  }
  layers: ReadonlyArray<{
    id: string
    visible: boolean
    opacity: number
    labelsHidden?: boolean
  }>
  activeLayerId: string | null
  layerKeycapOverrides: Readonly<
    Record<
      string,
      Record<
        string,
        {
          color?: string
          labelColor?: string
          labelText?: string
          borderColor?: string
          borderHidden?: boolean
          fontSize?: number
          fontFamily?: string
          fontWeight?: number
          fontStyle?: string
          letterSpacing?: number
          lineHeightRatio?: number
          labelOffsetX?: number
          labelOffsetY?: number
        }
      >
    >
  >
  selectedKeycapIds: ReadonlyArray<string>
  /** 真实键盘当前按下的键帽 id */
  pressedKeyIds?: ReadonlyArray<string>
  /** keyId → 临时强调 */
  keyEmphasis?: Readonly<Record<string, KeyEmphasis>>
  /** 画布图片元素（含 clipToKeycaps） */
  canvasElements?: ReadonlyArray<{
    id: string
    type: "image"
    assetId: string
    x: number
    y: number
    width: number
    height: number
    opacity: number
    rotation?: number
    clipToKeycaps?: boolean
    clipToKeycapId?: string
    clipToKeycapIds?: string[]
    clipToTopFace?: boolean
  }>
  /** assetId → data URL */
  assetMap?: Readonly<Record<string, string>>
  /** 拖拽跟手偏移（画板 px） */
  liveDragOverrides?: Readonly<Record<string, { dx: number; dy: number }>>
}
