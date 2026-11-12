"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CompositionEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react"
import { useTranslations } from "next-intl"
import { cn } from "@workspace/ui/lib/utils"
import { TYPING_INPUT_ATTR } from "@/modules/design/lib/typing/keyStroke"

const LINE_HEIGHT_PX = 44
const VISIBLE_LINES = 3

interface TypingTextViewProps {
  target: readonly string[]
  typed: readonly string[]
  mono: boolean
  inputRef: RefObject<HTMLTextAreaElement | null>
  onInsert: (chars: string) => void
  onDelete: (unit: "char" | "word") => void
  /** 每次物理按下（含输入法拼写阶段），用于按键音 */
  onKeyFeedback: (e: KeyboardEvent) => void
}

/**
 * 目标文本 + 光标 + 隐藏输入框。
 * 输入框跟随光标定位，保证输入法候选窗出现在正确位置；
 * 拼写中的拼音以下划线内联显示，上屏（compositionend）后才判定。
 */
export function TypingTextView({
  target,
  typed,
  mono,
  inputRef,
  onInsert,
  onDelete,
  onKeyFeedback,
}: TypingTextViewProps) {
  const t = useTranslations("Design.typing")
  const contentRef = useRef<HTMLDivElement>(null)
  const caretRef = useRef<HTMLSpanElement>(null)
  const composingRef = useRef(false)
  const [composition, setComposition] = useState("")
  const [focused, setFocused] = useState(false)
  const cursor = typed.length

  // 直接写 DOM：每次按键都要测量，避免多一轮 React 渲染
  const syncCaret = useCallback(() => {
    const content = contentRef.current
    const caret = caretRef.current
    const input = inputRef.current
    if (!content || !caret || target.length === 0) return
    const atEnd = cursor >= target.length
    const el = content.querySelector<HTMLElement>(
      `[data-idx="${atEnd ? target.length - 1 : cursor}"]`,
    )
    if (!el) return
    const x = el.offsetLeft + (atEnd ? el.offsetWidth : 0)
    const line = Math.floor((el.offsetTop + el.offsetHeight / 2) / LINE_HEIGHT_PX)
    const y = line * LINE_HEIGHT_PX
    caret.style.transform = `translate(${x}px, ${y + LINE_HEIGHT_PX * 0.18}px)`
    content.style.transform = `translateY(${-Math.max(0, line - 1) * LINE_HEIGHT_PX}px)`
    if (input) {
      input.style.left = `${x}px`
      input.style.top = `${y}px`
    }
  }, [cursor, inputRef, target.length])

  useLayoutEffect(() => {
    syncCaret()
  }, [syncCaret, composition])

  useEffect(() => {
    const content = contentRef.current
    if (!content) return
    const ro = new ResizeObserver(() => syncCaret())
    ro.observe(content)
    return () => ro.disconnect()
  }, [syncCaret])

  useEffect(() => {
    inputRef.current?.focus()
  }, [inputRef])

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    const native = e.nativeEvent
    if (!e.repeat) onKeyFeedback(native)
    if (native.isComposing || native.keyCode === 229) return
    if (e.key === "Enter") {
      e.preventDefault()
      onInsert("\n")
    } else if (e.key === "Backspace") {
      e.preventDefault()
      onDelete(e.ctrlKey || e.altKey || e.metaKey ? "word" : "char")
    }
  }

  const handleInput = (e: FormEvent<HTMLTextAreaElement>) => {
    if (composingRef.current) return
    const el = e.currentTarget
    const value = el.value
    el.value = ""
    if (value) onInsert(value.replace(/\r\n?/g, "\n"))
  }

  const handleCompositionEnd = (e: CompositionEvent<HTMLTextAreaElement>) => {
    composingRef.current = false
    setComposition("")
    const el = e.currentTarget
    const value = e.data || el.value
    el.value = ""
    if (value) onInsert(value)
  }

  const nodes: ReactNode[] = []
  target.forEach((ch, i) => {
    if (i === cursor && composition) {
      nodes.push(
        <span
          key="ime"
          className="text-foreground underline decoration-primary decoration-2 underline-offset-[6px]"
        >
          {composition}
        </span>,
      )
    }
    const done = i < cursor
    const wrong = done && typed[i] !== ch
    nodes.push(
      <span
        key={i}
        data-idx={i}
        className={cn(
          !done && "text-muted-foreground/55",
          done && !wrong && "text-foreground",
          wrong && "rounded-[3px] bg-destructive/15 text-destructive",
          ch === "\n" && "px-1 text-[0.7em] opacity-60",
        )}
      >
        {ch === "\n" ? "↵" : ch}
      </span>,
    )
    if (ch === "\n") nodes.push(<br key={`br-${i}`} />)
  })

  return (
    <div
      className="relative cursor-text overflow-hidden"
      style={{ height: LINE_HEIGHT_PX * VISIBLE_LINES }}
      onMouseDown={(e) => {
        e.preventDefault()
        inputRef.current?.focus()
      }}
    >
      <div
        ref={contentRef}
        className={cn(
          "relative whitespace-pre-wrap break-words text-2xl transition-transform duration-150 ease-out",
          mono ? "font-mono" : "tracking-wide",
        )}
        style={{ lineHeight: `${LINE_HEIGHT_PX}px` }}
      >
        {nodes}
        <span
          ref={caretRef}
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-0 left-0 w-0.5 rounded-full bg-primary transition-transform duration-75 ease-out",
            cursor === 0 && !composition && "animate-pulse",
            !focused && "opacity-0",
          )}
          style={{ height: LINE_HEIGHT_PX * 0.64 }}
        />
        <textarea
          ref={inputRef}
          {...{ [TYPING_INPUT_ATTR]: "" }}
          aria-label={t("inputLabel")}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="absolute top-0 left-0 h-11 w-8 resize-none overflow-hidden border-0 bg-transparent p-0 text-2xl text-transparent caret-transparent opacity-0 outline-none"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={handleKeyDown}
          onInput={handleInput}
          onCompositionStart={() => {
            composingRef.current = true
            setComposition("")
          }}
          onCompositionUpdate={(e) => setComposition(e.data)}
          onCompositionEnd={handleCompositionEnd}
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
        />
      </div>

      {!focused && (
        <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-background/70 text-sm text-muted-foreground backdrop-blur-[2px]">
          {t("focusPrompt")}
        </div>
      )}
    </div>
  )
}
