/**
 * 字符 → US ANSI 物理键位（KC_*），用于「下一键」提示与出错热力图。
 * 中文输入法下的全角标点映射到对应的半角键位。
 */

export interface KeyStroke {
  keyId: string
  shift: boolean
}

export interface ResolvedKeyStroke {
  keyId: string
  /** 需要配合的 Shift 键；按指法优先用另一只手 */
  shiftKeyId: string | null
}

/** 试打输入框标记：物理按键动画需放行此元素 */
export const TYPING_INPUT_ATTR = "data-typing-input"

const BASE_KEYS: Readonly<Record<string, string>> = {
  "`": "KC_GRV",
  "1": "KC_1",
  "2": "KC_2",
  "3": "KC_3",
  "4": "KC_4",
  "5": "KC_5",
  "6": "KC_6",
  "7": "KC_7",
  "8": "KC_8",
  "9": "KC_9",
  "0": "KC_0",
  "-": "KC_MINS",
  "=": "KC_EQL",
  "[": "KC_LBRC",
  "]": "KC_RBRC",
  "\\": "KC_BSLS",
  ";": "KC_SCLN",
  "'": "KC_QUOT",
  ",": "KC_COMM",
  ".": "KC_DOT",
  "/": "KC_SLSH",
  " ": "KC_SPC",
  "\n": "KC_ENT",
}

const SHIFTED_TO_BASE: Readonly<Record<string, string>> = {
  "~": "`",
  "!": "1",
  "@": "2",
  "#": "3",
  "$": "4",
  "%": "5",
  "^": "6",
  "&": "7",
  "*": "8",
  "(": "9",
  ")": "0",
  "_": "-",
  "+": "=",
  "{": "[",
  "}": "]",
  "|": "\\",
  ":": ";",
  '"': "'",
  "<": ",",
  ">": ".",
  "?": "/",
}

const FULLWIDTH_TO_ASCII: Readonly<Record<string, string>> = {
  "，": ",",
  "。": ".",
  "；": ";",
  "：": ":",
  "？": "?",
  "！": "!",
  "“": '"',
  "”": '"',
  "‘": "'",
  "’": "'",
  "（": "(",
  "）": ")",
  "《": "<",
  "》": ">",
  "、": "\\",
  "【": "[",
  "】": "]",
  "—": "_",
  "…": "^",
  "·": "`",
  "￥": "$",
}

/** 左手负责的键：这些键配右 Shift */
const LEFT_HAND_KEYS = new Set([
  "KC_GRV",
  "KC_1",
  "KC_2",
  "KC_3",
  "KC_4",
  "KC_5",
  "KC_Q",
  "KC_W",
  "KC_E",
  "KC_R",
  "KC_T",
  "KC_A",
  "KC_S",
  "KC_D",
  "KC_F",
  "KC_G",
  "KC_Z",
  "KC_X",
  "KC_C",
  "KC_V",
  "KC_B",
])

export function charToKeyStroke(input: string): KeyStroke | null {
  const ch = FULLWIDTH_TO_ASCII[input] ?? input
  if (/^[a-z]$/.test(ch)) return { keyId: `KC_${ch.toUpperCase()}`, shift: false }
  if (/^[A-Z]$/.test(ch)) return { keyId: `KC_${ch}`, shift: true }
  const base = BASE_KEYS[ch]
  if (base) return { keyId: base, shift: false }
  const shifted = SHIFTED_TO_BASE[ch]
  if (shifted) return { keyId: BASE_KEYS[shifted]!, shift: true }
  return null
}

/** 结合当前布局是否存在该键，解析出要高亮的主键与 Shift 键 */
export function resolveKeyStroke(
  ch: string,
  hasKey: (keyId: string) => boolean,
): ResolvedKeyStroke | null {
  const stroke = charToKeyStroke(ch)
  if (!stroke || !hasKey(stroke.keyId)) return null
  if (!stroke.shift) return { keyId: stroke.keyId, shiftKeyId: null }
  const preferred = LEFT_HAND_KEYS.has(stroke.keyId) ? "KC_RSFT" : "KC_LSFT"
  const fallback = preferred === "KC_RSFT" ? "KC_LSFT" : "KC_RSFT"
  return {
    keyId: stroke.keyId,
    shiftKeyId: hasKey(preferred) ? preferred : hasKey(fallback) ? fallback : null,
  }
}

/** 出错字符统计 → 按键位聚合（无法映射的字符如汉字忽略） */
export function aggregateKeyMisses(
  missedChars: Readonly<Record<string, number>>,
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [ch, count] of Object.entries(missedChars)) {
    const stroke = charToKeyStroke(ch)
    if (!stroke) continue
    out[stroke.keyId] = (out[stroke.keyId] ?? 0) + count
  }
  return out
}
