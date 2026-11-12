import { describe, expect, it } from "vitest"
import {
  aggregateKeyMisses,
  charToKeyStroke,
  resolveKeyStroke,
} from "./keyStroke"

const all = () => true

describe("charToKeyStroke", () => {
  it("maps letters, digits and shifted symbols", () => {
    expect(charToKeyStroke("a")).toEqual({ keyId: "KC_A", shift: false })
    expect(charToKeyStroke("Q")).toEqual({ keyId: "KC_Q", shift: true })
    expect(charToKeyStroke("!")).toEqual({ keyId: "KC_1", shift: true })
    expect(charToKeyStroke("?")).toEqual({ keyId: "KC_SLSH", shift: true })
    expect(charToKeyStroke(" ")).toEqual({ keyId: "KC_SPC", shift: false })
    expect(charToKeyStroke("\n")).toEqual({ keyId: "KC_ENT", shift: false })
  })

  it("maps full-width IME punctuation", () => {
    expect(charToKeyStroke("，")).toEqual({ keyId: "KC_COMM", shift: false })
    expect(charToKeyStroke("：")).toEqual({ keyId: "KC_SCLN", shift: true })
    expect(charToKeyStroke("、")).toEqual({ keyId: "KC_BSLS", shift: false })
  })

  it("returns null for chars without a key", () => {
    expect(charToKeyStroke("好")).toBeNull()
  })
})

describe("resolveKeyStroke", () => {
  it("uses the opposite-hand shift", () => {
    expect(resolveKeyStroke("A", all)?.shiftKeyId).toBe("KC_RSFT")
    expect(resolveKeyStroke("P", all)?.shiftKeyId).toBe("KC_LSFT")
  })

  it("falls back when the preferred shift is missing", () => {
    const hasKey = (id: string) => id !== "KC_RSFT"
    expect(resolveKeyStroke("A", hasKey)?.shiftKeyId).toBe("KC_LSFT")
  })

  it("returns null when the layout lacks the key", () => {
    expect(resolveKeyStroke("a", (id) => id !== "KC_A")).toBeNull()
  })
})

describe("aggregateKeyMisses", () => {
  it("merges chars sharing a key and drops unmappable chars", () => {
    expect(aggregateKeyMisses({ a: 2, A: 1, 好: 3, "，": 1 })).toEqual({
      KC_A: 3,
      KC_COMM: 1,
    })
  })
})
