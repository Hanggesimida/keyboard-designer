import { describe, expect, it } from "vitest"
import { getAllKeysWithRow, getLayoutData } from "@/modules/design/data/layouts"
import { findHighlightRange, searchKeys } from "./keycapSearch"
import type { RowedKeyDef } from "./layout104Keys"

const keys = getAllKeysWithRow(getLayoutData("ansi-108")) as RowedKeyDef[]
const ids = (q: string) => searchKeys(keys, q).map((k) => k.keyId)

describe("searchKeys", () => {
  it("returns all keys for an empty query", () => {
    expect(searchKeys(keys, "  ")).toBe(keys)
  })

  it("matches by label, keyId and alias, case-insensitively", () => {
    expect(ids("esc")).toEqual(["KC_ESC"])
    expect(ids("escape")).toEqual(["KC_ESC"])
    expect(ids("BACKSPACE")).toEqual(["KC_BSPC"])
    expect(ids("退格")).toEqual(["KC_BSPC"])
    expect(ids("prtsc")).toContain("KC_PSCR")
  })

  it("ignores whitespace in query and terms", () => {
    expect(ids("page up")).toEqual(["KC_PGUP"])
    expect(ids("Caps Lock")).toEqual(["KC_CAPS"])
  })

  it("only matches exactly for single-character queries", () => {
    expect(ids("a")).toEqual(["KC_A"])
    expect(ids("f")).toEqual(["KC_F"])
  })

  it("matches the shifted legend of multi-line labels", () => {
    expect(ids("7")).toEqual(expect.arrayContaining(["KC_7", "KC_P7"]))
    expect(ids("@")).toContain("KC_2")
  })

  it("ranks exact before prefix before substring, then keeps layout order", () => {
    const result = ids("f1")
    expect(result[0]).toBe("KC_F1")
    expect(result.slice(1)).toEqual(["KC_F10", "KC_F11", "KC_F12"])
  })

  it("supports numpad and row aliases", () => {
    expect(ids("小键盘")).toEqual(expect.arrayContaining(["KC_P0", "KC_PENT", "KC_NLCK"]))
    expect(ids("功能行")).toEqual(expect.arrayContaining(["KC_ESC", "KC_F12"]))
  })

  it("returns nothing when no key matches", () => {
    expect(ids("zzzz")).toEqual([])
  })
})

describe("findHighlightRange", () => {
  it("locates the query case-insensitively", () => {
    expect(findHighlightRange("Backspace", "SPA")).toEqual([4, 7])
  })

  it("returns null when absent or blank", () => {
    expect(findHighlightRange("Esc", "f1")).toBeNull()
    expect(findHighlightRange("Esc", " ")).toBeNull()
  })
})
