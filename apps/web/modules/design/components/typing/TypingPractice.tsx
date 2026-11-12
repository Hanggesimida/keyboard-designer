"use client"

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { useTranslations } from "next-intl"
import {
  Keyboard,
  Lightbulb,
  LightbulbOff,
  RotateCcw,
  Shuffle,
  Volume2,
  VolumeX,
  X,
} from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Separator } from "@workspace/ui/components/separator"
import { cn } from "@workspace/ui/lib/utils"
import { useLatestRef } from "@/hooks/useLatestRef"
import { getLayoutData } from "@/modules/design/data/layouts"
import {
  TYPING_PASSAGES,
  TYPING_SOURCE_KIND,
  type TypingSourceId,
} from "@/modules/design/data/typingPassages"
import { flattenLayout } from "@/modules/design/lib/design/layout"
import { codeToKeyId } from "@/modules/design/lib/design/physicalKeyMap"
import type { KeyEmphasis } from "@/modules/design/lib/preview3d/types"
import {
  computeTypingStats,
  createTypingState,
  isCjkText,
  normalizeTypingText,
  typingReducer,
} from "@/modules/design/lib/typing/engine"
import { keySoundKindForCode, playKeySound } from "@/modules/design/lib/typing/keySound"
import { aggregateKeyMisses, resolveKeyStroke } from "@/modules/design/lib/typing/keyStroke"
import { useDesignUIStore } from "@/modules/design/store/designUiStore"
import { useTypingStore } from "@/modules/design/store/typingStore"
import { Preview3DChunkFallback } from "../preview3d/Preview3DOverlay"
import { TypingCustomTextDialog } from "./TypingCustomTextDialog"
import { Kbd, TypingLiveStats, TypingResults } from "./TypingStats"
import { TypingTextView } from "./TypingTextView"

const Keycap3DPreview = dynamic(
  () => import("../preview3d/Keycap3DPreview").then((m) => m.Keycap3DPreview),
  { ssr: false, loading: Preview3DChunkFallback },
)

type SourceId = TypingSourceId | "custom"

const SOURCES: readonly SourceId[] = ["en", "zh", "code", "custom"]
const HINT_EMPHASIS: KeyEmphasis = { color: "#f59e0b", mix: 0.55, glow: 0.45 }
const SHIFT_EMPHASIS: KeyEmphasis = { color: "#f59e0b", mix: 0.3, glow: 0.2 }
const MISS_COLOR = "#ef4444"
const STATS_TICK_MS = 250

function pickIndex(length: number, exclude?: number): number {
  if (length <= 1) return 0
  let i = Math.floor(Math.random() * length)
  while (i === exclude) i = Math.floor(Math.random() * length)
  return i
}

/** 试打模式入口：仅打开时挂载，关闭即卸载 3D 场景与监听 */
export function TypingPractice() {
  const open = useTypingStore((s) => s.open)
  return open ? <TypingPracticeOverlay /> : null
}

function TypingPracticeOverlay() {
  const t = useTranslations("Design.typing")
  const setOpen = useTypingStore((s) => s.setOpen)
  const soundEnabled = useTypingStore((s) => s.soundEnabled)
  const hintEnabled = useTypingStore((s) => s.hintEnabled)
  const toggleSound = useTypingStore((s) => s.toggleSound)
  const toggleHint = useTypingStore((s) => s.toggleHint)
  const hydratePreferences = useTypingStore((s) => s.hydratePreferences)
  const templateId = useDesignUIStore((s) => s.templateId)

  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState<SourceId>("en")
  const [passageIndex, setPassageIndex] = useState(0)
  const [customText, setCustomText] = useState("")
  const [customOpen, setCustomOpen] = useState(false)
  const [session, setSession] = useState(0)
  const [now, setNow] = useState(0)
  const [state, dispatch] = useReducer(
    typingReducer,
    TYPING_PASSAGES.en[0]!,
    (text) => createTypingState(normalizeTypingText(text, "prose")),
  )

  useEffect(() => {
    hydratePreferences()
  }, [hydratePreferences])

  const started = state.startedAt !== null
  const finished = state.finishedAt !== null
  const running = started && !finished

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), STATS_TICK_MS)
    return () => window.clearInterval(id)
  }, [running])

  const text = useMemo(() => state.target.join(""), [state.target])
  const cjk = useMemo(() => isCjkText(text), [text])
  const stats = computeTypingStats(state, state.finishedAt ?? now)

  const startText = useCallback((normalized: string) => {
    dispatch({ type: "reset", text: normalized })
    setSession((s) => s + 1)
  }, [])

  const restart = useCallback(() => startText(text), [startText, text])

  const startPassage = useCallback(
    (next: TypingSourceId, index: number) => {
      setSource(next)
      setPassageIndex(index)
      startText(normalizeTypingText(TYPING_PASSAGES[next][index]!, TYPING_SOURCE_KIND[next]))
    },
    [startText],
  )

  const nextPassage = useCallback(() => {
    if (source === "custom") {
      restart()
      return
    }
    startPassage(source, pickIndex(TYPING_PASSAGES[source].length, passageIndex))
  }, [passageIndex, restart, source, startPassage])

  const selectSource = (next: SourceId) => {
    if (next === "custom") {
      setCustomOpen(true)
      return
    }
    startPassage(next, pickIndex(TYPING_PASSAGES[next].length))
  }

  const submitCustom = (raw: string) => {
    const normalized = normalizeTypingText(raw, TYPING_SOURCE_KIND.custom)
    if (!normalized) return
    setCustomText(raw)
    setSource("custom")
    setCustomOpen(false)
    startText(normalized)
  }

  const exit = useCallback(() => setOpen(false), [setOpen])

  const handleInsert = useCallback((chars: string) => {
    dispatch({ type: "input", chars, now: Date.now() })
  }, [])

  const handleDelete = useCallback((unit: "char" | "word") => {
    dispatch({ type: "delete", unit })
  }, [])

  const handleKeyFeedback = useCallback((e: KeyboardEvent) => {
    if (!useTypingStore.getState().soundEnabled || !codeToKeyId(e.code)) return
    playKeySound(keySoundKindForCode(e.code))
  }, [])

  // 全局快捷键：Esc 退出、Tab 重来、完成后 Enter 下一段；失焦时直接打字即回到输入框
  const shortcuts = useLatestRef({ customOpen, finished, exit, restart, nextPassage })
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = shortcuts.current
      if (s.customOpen || e.isComposing || e.keyCode === 229) return
      if (e.key === "Escape") {
        e.preventDefault()
        s.exit()
      } else if (e.key === "Tab") {
        e.preventDefault()
        s.restart()
      } else if (e.key === "Enter" && s.finished) {
        e.preventDefault()
        s.nextPassage()
      } else {
        const input = inputRef.current
        if (
          input &&
          document.activeElement !== input &&
          e.key.length === 1 &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey
        ) {
          input.focus()
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [shortcuts])

  const layoutKeyIds = useMemo(
    () => new Set(flattenLayout(getLayoutData(templateId)).map((k) => k.keyId)),
    [templateId],
  )

  const keyEmphasis = useMemo(() => {
    const out: Record<string, KeyEmphasis> = {}
    if (finished) {
      const misses = aggregateKeyMisses(state.missedChars)
      const max = Math.max(0, ...Object.values(misses))
      for (const [keyId, n] of Object.entries(misses)) {
        if (!layoutKeyIds.has(keyId)) continue
        const ratio = n / max
        out[keyId] = { color: MISS_COLOR, mix: 0.3 + 0.5 * ratio, glow: 0.15 + 0.5 * ratio }
      }
      return out
    }
    const next = state.target[state.typed.length]
    if (!hintEnabled || !next) return out
    const stroke = resolveKeyStroke(next, (id) => layoutKeyIds.has(id))
    if (!stroke) return out
    out[stroke.keyId] = HINT_EMPHASIS
    if (stroke.shiftKeyId) out[stroke.shiftKeyId] = SHIFT_EMPHASIS
    return out
  }, [finished, hintEnabled, layoutKeyIds, state.missedChars, state.target, state.typed.length])

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      {/* 按钮不抢焦点，打字不中断 */}
      <header
        className="flex h-12 shrink-0 items-center gap-3 border-b border-border px-4"
        onMouseDown={(e) => e.preventDefault()}
      >
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Keyboard className="size-4" />
          {t("title")}
        </div>

        <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5">
          {SOURCES.map((id) => (
            <Button
              key={id}
              type="button"
              size="xs"
              variant="ghost"
              aria-pressed={source === id}
              className={cn(
                "px-2.5 text-muted-foreground",
                source === id && "bg-background text-foreground shadow-sm hover:bg-background",
              )}
              onClick={() => selectSource(id)}
            >
              {t(`sources.${id}`)}
            </Button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1">
          <Button type="button" size="xs" variant="ghost" onClick={nextPassage}>
            <Shuffle />
            {t("nextPassage")}
          </Button>
          <Button type="button" size="xs" variant="ghost" onClick={restart}>
            <RotateCcw />
            {t("restart")}
            <Kbd>Tab</Kbd>
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-pressed={hintEnabled}
            title={hintEnabled ? t("hintOff") : t("hintOn")}
            onClick={toggleHint}
          >
            {hintEnabled ? <Lightbulb /> : <LightbulbOff className="text-muted-foreground" />}
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-pressed={soundEnabled}
            title={soundEnabled ? t("soundOff") : t("soundOn")}
            onClick={toggleSound}
          >
            {soundEnabled ? <Volume2 /> : <VolumeX className="text-muted-foreground" />}
          </Button>
          <Separator orientation="vertical" className="mx-1 h-4" />
          <Button type="button" size="xs" variant="ghost" onClick={exit}>
            <X />
            {t("exit")}
            <Kbd>Esc</Kbd>
          </Button>
        </div>
      </header>

      <section className="flex shrink-0 justify-center px-8 pt-8 pb-6">
        <div className="w-full max-w-4xl">
          {finished ? (
            <TypingResults
              stats={stats}
              cjk={cjk}
              keystrokes={state.keystrokes}
              mistakes={state.mistakes}
              missedChars={state.missedChars}
              canNext={source !== "custom"}
              onAgain={restart}
              onNext={nextPassage}
            />
          ) : (
            <>
              <TypingLiveStats
                stats={stats}
                cjk={cjk}
                started={started}
                typedCount={state.typed.length}
                totalCount={state.target.length}
              />
              <TypingTextView
                key={session}
                target={state.target}
                typed={state.typed}
                mono={!cjk}
                inputRef={inputRef}
                onInsert={handleInsert}
                onDelete={handleDelete}
                onKeyFeedback={handleKeyFeedback}
              />
              <div className="mt-4 h-0.5 overflow-hidden rounded-full bg-border">
                <div
                  className="h-full bg-primary transition-[width] duration-150"
                  style={{ width: `${stats.progress * 100}%` }}
                />
              </div>
              <p className="mt-3 h-4 text-xs text-muted-foreground">
                {cjk ? t("imeHint") : hintEnabled ? t("hintLegend") : null}
              </p>
            </>
          )}
        </div>
      </section>

      {/* 拖动旋转 3D 时不让输入框失焦 */}
      <div
        className="relative min-h-0 flex-1 border-t border-border"
        onMouseDownCapture={(e) => e.preventDefault()}
      >
        <Keycap3DPreview variant="typing" keyEmphasis={keyEmphasis} />
      </div>

      <TypingCustomTextDialog
        open={customOpen}
        onOpenChange={setCustomOpen}
        initialText={customText}
        finalFocus={inputRef}
        onSubmit={submitCustom}
      />
    </div>
  )
}
