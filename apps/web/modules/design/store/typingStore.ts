import { create } from "zustand"

const SOUND_STORAGE_KEY = "kd.typing.sound"
const HINT_STORAGE_KEY = "kd.typing.hint"

function readFlag(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback
  const raw = window.localStorage.getItem(key)
  return raw === null ? fallback : raw === "1"
}

function writeFlag(key: string, value: boolean) {
  window.localStorage.setItem(key, value ? "1" : "0")
}

interface TypingUIState {
  /** 试打模式是否打开（纯 UI，不参与 undo / 导出） */
  open: boolean
  soundEnabled: boolean
  hintEnabled: boolean
  setOpen: (open: boolean) => void
  /** 从 localStorage 恢复偏好（客户端打开试打时调用，避免 SSR mismatch） */
  hydratePreferences: () => void
  toggleSound: () => void
  toggleHint: () => void
}

export const useTypingStore = create<TypingUIState>((set, get) => ({
  open: false,
  soundEnabled: true,
  hintEnabled: true,
  setOpen: (open) => set({ open }),
  hydratePreferences: () =>
    set({
      soundEnabled: readFlag(SOUND_STORAGE_KEY, true),
      hintEnabled: readFlag(HINT_STORAGE_KEY, true),
    }),
  toggleSound: () => {
    const next = !get().soundEnabled
    writeFlag(SOUND_STORAGE_KEY, next)
    set({ soundEnabled: next })
  },
  toggleHint: () => {
    const next = !get().hintEnabled
    writeFlag(HINT_STORAGE_KEY, next)
    set({ hintEnabled: next })
  },
}))
