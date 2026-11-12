import { describe, expect, it } from "vitest"
import {
  computeTypingStats,
  createTypingState,
  deleteBackward,
  isCjkText,
  normalizeTypingText,
  typeChars,
} from "./engine"

describe("typing engine", () => {
  it("advances on mistakes and records the expected char", () => {
    let s = createTypingState("abc")
    s = typeChars(s, "ax", 1000)
    expect(s.typed).toEqual(["a", "x"])
    expect(s.mistakes).toBe(1)
    expect(s.missedChars).toEqual({ b: 1 })
    expect(s.startedAt).toBe(1000)
    expect(s.finishedAt).toBeNull()
  })

  it("finishes when the last char is typed and ignores further input", () => {
    let s = createTypingState("ab")
    s = typeChars(s, "abzz", 2000)
    expect(s.typed).toEqual(["a", "b"])
    expect(s.keystrokes).toBe(2)
    expect(s.finishedAt).toBe(2000)
    expect(typeChars(s, "c", 3000)).toBe(s)
  })

  it("commits multi-char IME text by code point", () => {
    let s = createTypingState("你好，世界")
    s = typeChars(s, "你好，", 0)
    expect(s.typed).toEqual(["你", "好", "，"])
    expect(s.mistakes).toBe(0)
  })

  it("auto-skips indentation after a correct newline", () => {
    let s = createTypingState("a\n  b")
    s = typeChars(s, "a\n", 0)
    expect(s.typed.join("")).toBe("a\n  ")
    expect(s.keystrokes).toBe(2)
  })

  it("keeps mistakes counted after backspace", () => {
    let s = createTypingState("abc")
    s = typeChars(s, "ax", 0)
    s = deleteBackward(s, "char")
    s = typeChars(s, "b", 0)
    expect(s.typed).toEqual(["a", "b"])
    expect(s.mistakes).toBe(1)
    expect(s.keystrokes).toBe(3)
  })

  it("deletes a whole word, but only one CJK char", () => {
    let s = createTypingState("hello world")
    s = typeChars(s, "hello wor", 0)
    expect(deleteBackward(s, "word").typed.join("")).toBe("hello ")

    let z = createTypingState("你好世界")
    z = typeChars(z, "你好世", 0)
    expect(deleteBackward(z, "word").typed.join("")).toBe("你好")
  })

  it("computes wpm, cpm and accuracy", () => {
    let s = createTypingState("aaaaaaaaaa")
    s = typeChars(s, "aaaaaaaaa", 0)
    s = typeChars(s, "b", 60_000)
    const stats = computeTypingStats(s, 60_000)
    expect(stats.correctChars).toBe(9)
    expect(stats.cpm).toBeCloseTo(9)
    expect(stats.wpm).toBeCloseTo(1.8)
    expect(stats.accuracy).toBeCloseTo(0.9)
    expect(stats.progress).toBe(1)
  })
})

describe("text helpers", () => {
  it("normalizes prose whitespace", () => {
    expect(normalizeTypingText("  a \n\n b\tc ", "prose")).toBe("a b c")
  })

  it("keeps lines and strips common indentation for multiline", () => {
    expect(normalizeTypingText("    if x:\r\n\n        y()  \n", "multiline")).toBe(
      "if x:\n    y()",
    )
  })

  it("detects CJK text", () => {
    expect(isCjkText("学而时习之，不亦说乎？")).toBe(true)
    expect(isCjkText("hello 世界 world")).toBe(false)
  })
})
