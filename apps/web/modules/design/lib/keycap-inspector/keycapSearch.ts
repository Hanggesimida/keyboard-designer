import type { RowedKeyDef } from "./layout104Keys"

/** 按 keyId（去掉 KC_ 前缀）登记的别名，便于用常用叫法搜索键位 */
const NUMPAD = ["numpad", "keypad", "小键盘"]
const KEY_ALIASES: Record<string, string[]> = {
  ESC: ["escape", "退出"],
  PSCR: ["printscreen", "prtsc", "截屏"],
  SLCK: ["scrolllock", "scroll"],
  PAUS: ["pausebreak", "break"],
  MUTE: ["静音"],
  VOLD: ["volumedown", "音量减"],
  VOLU: ["volumeup", "音量加"],
  CALC: ["calculator", "计算器"],
  GRV: ["grave", "backtick", "tilde", "`", "~"],
  MINS: ["minus", "dash", "-"],
  EQL: ["equal", "equals", "="],
  BSPC: ["backspace", "退格", "⌫"],
  INS: ["insert", "插入"],
  HOME: ["起始"],
  PGUP: ["pageup", "上一页"],
  PGDN: ["pagedown", "下一页"],
  DEL: ["delete", "删除"],
  END: ["结束"],
  TAB: ["制表"],
  LBRC: ["[", "bracket", "leftbracket"],
  RBRC: ["]", "bracket", "rightbracket"],
  BSLS: ["backslash", "\\"],
  CAPS: ["capslock", "大写"],
  SCLN: ["semicolon", ";"],
  QUOT: ["quote", "apostrophe", "'"],
  ENT: ["enter", "return", "回车"],
  LSFT: ["shift", "leftshift", "左shift", "上档"],
  RSFT: ["shift", "rightshift", "右shift", "上档"],
  COMM: ["comma", ","],
  DOT: ["period", "fullstop", "."],
  SLSH: ["slash", "/"],
  UP: ["arrow", "方向", "上"],
  DOWN: ["arrow", "方向", "下"],
  LEFT: ["arrow", "方向", "左"],
  RGHT: ["right", "arrow", "方向", "右"],
  LCTL: ["control", "ctrl", "leftctrl", "控制"],
  RCTL: ["control", "ctrl", "rightctrl", "控制"],
  LGUI: ["win", "windows", "super", "cmd", "command", "meta"],
  LALT: ["alt", "option", "opt", "leftalt"],
  RALT: ["alt", "option", "opt", "rightalt"],
  SPC: ["space", "spacebar", "空格"],
  APP: ["menu", "菜单"],
  FN: ["function"],
  NLCK: ["numlock", "数字锁", ...NUMPAD],
  PSLS: ["/", ...NUMPAD],
  PAST: ["*", ...NUMPAD],
  PMNS: ["-", "minus", ...NUMPAD],
  PPLS: ["+", "plus", ...NUMPAD],
  PENT: ["enter", "回车", ...NUMPAD],
  PDOT: [".", ...NUMPAD],
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`P${i}`, NUMPAD])),
}

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, "")

/** 单字符查询只做精确匹配，避免 "a" 命中 Backspace / Alt 等一大片 */
const MIN_SUBSTRING_LENGTH = 2

const SCORE_EXACT = 3
const SCORE_PREFIX = 2
const SCORE_SUBSTRING = 1

function scoreTerm(term: string, q: string): number {
  if (!term) return 0
  if (term === q) return SCORE_EXACT
  if (q.length < MIN_SUBSTRING_LENGTH) return 0
  if (term.startsWith(q)) return SCORE_PREFIX
  return term.includes(q) ? SCORE_SUBSTRING : 0
}

/** 返回该键对查询的最高匹配分；0 表示不匹配 */
export function scoreKey(key: RowedKeyDef, query: string): number {
  const q = normalize(query)
  if (!q) return 0
  const id = key.keyId.replace(/^KC_/, "")
  const terms = [
    ...key.label.split("\n"),
    key.label.replace(/\n/g, ""),
    id,
    ...(KEY_ALIASES[id] ?? []),
    key.rowLabel,
  ].map(normalize)
  return terms.reduce((best, term) => Math.max(best, scoreTerm(term, q)), 0)
}

/** 过滤并按匹配度（精确 > 前缀 > 子串）稳定排序；空查询返回原数组 */
export function searchKeys<T extends RowedKeyDef>(keys: readonly T[], query: string): T[] {
  if (!normalize(query)) return keys as T[]
  return keys
    .map((key, index) => ({ key, index, score: scoreKey(key, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((r) => r.key)
}

/** 在文本中定位查询词（忽略大小写）；找不到返回 null，用于高亮 */
export function findHighlightRange(text: string, query: string): [number, number] | null {
  const q = query.trim().toLowerCase()
  if (q.length === 0) return null
  const i = text.toLowerCase().indexOf(q)
  return i < 0 ? null : [i, i + q.length]
}
