/**
 * 试打引擎（纯函数，不依赖 React / DOM）。
 * 按码点逐字比对：打错照常前进并标红，可退格修改；全部打完即结束。
 */

export type TypingTextKind = "prose" | "multiline"

export interface TypingState {
  target: readonly string[]
  typed: readonly string[]
  startedAt: number | null
  finishedAt: number | null
  /** 实际输入字符次数（自动缩进不计） */
  keystrokes: number
  /** 输入时与目标不符的次数（改正后仍计入，用于准确率） */
  mistakes: number
  /** 目标字符 → 打错次数 */
  missedChars: Readonly<Record<string, number>>
}

export interface TypingStats {
  correctChars: number
  elapsedMs: number
  /** 英文标准：每 5 个正确字符记 1 词 */
  wpm: number
  /** 每分钟正确字符数（中文使用） */
  cpm: number
  /** 0–1 */
  accuracy: number
  /** 0–1 */
  progress: number
}

export type TypingAction =
  | { type: "reset"; text: string }
  | { type: "input"; chars: string; now: number }
  | { type: "delete"; unit: "char" | "word" }

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/
const WORD_CHAR_RE = /[\p{L}\p{N}_]/u

export function isCjkChar(ch: string): boolean {
  return CJK_RE.test(ch)
}

/** 文本中 CJK 字占比超过三成即按中文计速（字/分） */
export function isCjkText(text: string): boolean {
  const chars = Array.from(text.replace(/\s/g, ""))
  if (chars.length === 0) return false
  const cjk = chars.filter(isCjkChar).length
  return cjk / chars.length > 0.3
}

/**
 * prose：所有空白折叠为单个空格；
 * multiline：保留换行，Tab→2 空格，去行尾空白与空行，并移除公共缩进。
 */
export function normalizeTypingText(raw: string, kind: TypingTextKind): string {
  if (kind === "prose") return raw.replace(/\s+/g, " ").trim()
  const lines = raw
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "  ")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .filter((line) => line.length > 0)
  const indent = Math.min(
    ...lines.map((line) => line.length - line.trimStart().length),
  )
  return lines.map((line) => line.slice(indent)).join("\n")
}

export function createTypingState(text: string): TypingState {
  return {
    target: Array.from(text),
    typed: [],
    startedAt: null,
    finishedAt: null,
    keystrokes: 0,
    mistakes: 0,
    missedChars: {},
  }
}

export function typeChars(
  state: TypingState,
  chars: string,
  now: number,
): TypingState {
  if (state.finishedAt !== null || chars.length === 0) return state
  const { target } = state
  const typed = [...state.typed]
  const missed = { ...state.missedChars }
  let keystrokes = state.keystrokes
  let mistakes = state.mistakes

  for (const ch of Array.from(chars)) {
    if (typed.length >= target.length) break
    const expected = target[typed.length]!
    keystrokes++
    if (ch !== expected) {
      mistakes++
      missed[expected] = (missed[expected] ?? 0) + 1
    }
    typed.push(ch)
    // 换行打对后自动跳过下一行缩进
    if (ch === "\n" && expected === "\n") {
      while (typed.length < target.length && target[typed.length] === " ") {
        typed.push(" ")
      }
    }
  }

  return {
    ...state,
    typed,
    keystrokes,
    mistakes,
    missedChars: missed,
    startedAt: state.startedAt ?? now,
    finishedAt: typed.length >= target.length ? now : null,
  }
}

function isWordChar(ch: string): boolean {
  return WORD_CHAR_RE.test(ch) && !isCjkChar(ch)
}

/** word：删除末尾空白及其前的一个词；CJK 字与标点按单字处理 */
export function deleteBackward(
  state: TypingState,
  unit: "char" | "word",
): TypingState {
  if (state.finishedAt !== null || state.typed.length === 0) return state
  let end = state.typed.length
  if (unit === "char") {
    end--
  } else {
    while (end > 0 && /\s/.test(state.typed[end - 1]!)) end--
    if (end > 0 && isWordChar(state.typed[end - 1]!)) {
      while (end > 0 && isWordChar(state.typed[end - 1]!)) end--
    } else if (end > 0) {
      end--
    }
  }
  return { ...state, typed: state.typed.slice(0, end) }
}

export function typingReducer(
  state: TypingState,
  action: TypingAction,
): TypingState {
  switch (action.type) {
    case "reset":
      return createTypingState(action.text)
    case "input":
      return typeChars(state, action.chars, action.now)
    case "delete":
      return deleteBackward(state, action.unit)
  }
}

export function countCorrectChars(state: TypingState): number {
  let n = 0
  state.typed.forEach((ch, i) => {
    if (ch === state.target[i]) n++
  })
  return n
}

export function computeTypingStats(
  state: TypingState,
  now: number,
): TypingStats {
  const correctChars = countCorrectChars(state)
  const elapsedMs =
    state.startedAt === null
      ? 0
      : Math.max(0, (state.finishedAt ?? now) - state.startedAt)
  // 不足 1 秒按 1 秒计，避免起手瞬间速度虚高
  const minutes = Math.max(elapsedMs, 1000) / 60000
  return {
    correctChars,
    elapsedMs,
    wpm: state.startedAt === null ? 0 : correctChars / 5 / minutes,
    cpm: state.startedAt === null ? 0 : correctChars / minutes,
    accuracy:
      state.keystrokes === 0
        ? 1
        : (state.keystrokes - state.mistakes) / state.keystrokes,
    progress:
      state.target.length === 0 ? 0 : state.typed.length / state.target.length,
  }
}
