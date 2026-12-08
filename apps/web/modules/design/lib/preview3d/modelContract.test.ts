import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { LAYOUT_REGISTRY } from "@/modules/design/data/layouts"
import { flattenLayout } from "@/modules/design/lib/design/layout"
import { normalizeKeyShape } from "@/modules/design/types/design"
import {
  KEYCAP_MODEL_PATHS_BY_PROFILE,
  resolveKeycapModel,
} from "./modelContract"

const PUBLIC_DIR = fileURLToPath(new URL("../../../../public", import.meta.url))

const allLayoutKeys = Object.values(LAYOUT_REGISTRY).flatMap(flattenLayout)

describe("MOA keycap models", () => {
  it("registers only files that exist on disk", () => {
    for (const path of KEYCAP_MODEL_PATHS_BY_PROFILE.moa) {
      expect(existsSync(`${PUBLIC_DIR}${path}`), path).toBe(true)
    }
  })

  it("resolves every layout key regardless of row level", () => {
    for (const key of allLayoutKeys) {
      const shape = normalizeKeyShape(key.shape)
      const model = resolveKeycapModel({
        profile: "moa",
        w: key.w,
        h: key.h,
        rowLevel: key.rowLevel,
        shape,
      })
      expect(model, `${key.keyId} ${key.w}x${key.h} ${shape}`).not.toBeNull()
    }
  })

  it("substitutes stepped keys with the same-size regular keycap", () => {
    const model = resolveKeycapModel({
      profile: "moa",
      w: 1.75,
      h: 1,
      rowLevel: "R2",
      shape: "stepped",
    })
    expect(model).toEqual({
      path: "/models/keycaps/moa/MOA_1_75u.glb",
      substitutedShape: "stepped",
    })
  })

  it("keeps standard stepped keys on their own model", () => {
    const model = resolveKeycapModel({
      profile: "standard",
      w: 1.75,
      h: 1,
      rowLevel: "R2",
      shape: "stepped",
    })
    expect(model).toEqual({
      path: "/models/keycaps/standard/R2_1_75u_Stepped.glb",
    })
  })

  it("resolves 6U spacebars to their own models for both profiles", () => {
    const cases = [
      {
        profile: "standard",
        rowLevel: "R1",
        path: "/models/keycaps/standard/R1_6u.glb",
      },
      {
        profile: "moa",
        rowLevel: "R1",
        path: "/models/keycaps/moa/MOA_6u.glb",
      },
    ] as const
    for (const { profile, rowLevel, path } of cases) {
      const model = resolveKeycapModel({
        profile,
        w: 6,
        h: 1,
        rowLevel,
        shape: "rect",
      })
      expect(model).toEqual({ path })
      expect(existsSync(`${PUBLIC_DIR}${path}`), path).toBe(true)
    }
  })
})
