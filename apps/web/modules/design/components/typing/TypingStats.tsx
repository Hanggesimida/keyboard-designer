"use client"

import { useTranslations } from "next-intl"
import { RotateCcw, Shuffle } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"
import type { TypingStats } from "@/modules/design/lib/typing/engine"

const TOP_MISSES = 6

export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`
}

function displayChar(ch: string): string {
  if (ch === " ") return "␣"
  if (ch === "\n") return "↵"
  return ch
}

function StatItem({
  value,
  label,
  large = false,
  accent = false,
}: {
  value: string | number
  label: string
  large?: boolean
  accent?: boolean
}) {
  return (
    <div className="flex flex-col">
      <span
        className={cn(
          "font-semibold tabular-nums leading-none",
          large ? "text-5xl" : "text-2xl",
          accent ? "text-primary" : "text-foreground",
        )}
      >
        {value}
      </span>
      <span className="mt-1.5 text-[11px] text-muted-foreground">{label}</span>
    </div>
  )
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-border bg-muted px-1 py-px font-mono text-[10px] leading-none text-muted-foreground">
      {children}
    </kbd>
  )
}

/** 打字过程中的实时数据 */
export function TypingLiveStats({
  stats,
  cjk,
  started,
  typedCount,
  totalCount,
}: {
  stats: TypingStats
  cjk: boolean
  started: boolean
  typedCount: number
  totalCount: number
}) {
  const t = useTranslations("Design.typing")
  return (
    <div className="mb-4 flex items-end gap-8">
      <StatItem
        value={Math.round(cjk ? stats.cpm : stats.wpm)}
        label={cjk ? t("cpm") : t("wpm")}
        accent
      />
      <StatItem value={`${Math.round(stats.accuracy * 100)}%`} label={t("accuracy")} />
      <StatItem value={formatSeconds(stats.elapsedMs)} label={t("time")} />
      <span className="ml-auto pb-0.5 text-xs text-muted-foreground tabular-nums">
        {started ? `${typedCount} / ${totalCount}` : t("startHint")}
      </span>
    </div>
  )
}

/** 结算：速度、准确率与最常出错字符；键盘上同步显示出错热力图 */
export function TypingResults({
  stats,
  cjk,
  keystrokes,
  mistakes,
  missedChars,
  canNext,
  onAgain,
  onNext,
}: {
  stats: TypingStats
  cjk: boolean
  keystrokes: number
  mistakes: number
  missedChars: Readonly<Record<string, number>>
  canNext: boolean
  onAgain: () => void
  onNext: () => void
}) {
  const t = useTranslations("Design.typing")
  const misses = Object.entries(missedChars)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_MISSES)

  return (
    <div className="flex flex-col gap-5" style={{ minHeight: 44 * 3 + 52 }}>
      <div className="flex items-end gap-10">
        <StatItem
          value={Math.round(cjk ? stats.cpm : stats.wpm)}
          label={cjk ? t("cpm") : t("wpm")}
          large
          accent
        />
        <StatItem value={`${Math.round(stats.accuracy * 100)}%`} label={t("accuracy")} />
        <StatItem value={formatSeconds(stats.elapsedMs)} label={t("time")} />
        <StatItem value={`${keystrokes - mistakes}/${keystrokes}`} label={t("keystrokes")} />
      </div>

      <div className="flex min-h-7 flex-wrap items-center gap-2 text-sm">
        {misses.length === 0 ? (
          <span className="text-muted-foreground">{t("perfect")}</span>
        ) : (
          <>
            <span className="text-muted-foreground">{t("topMisses")}</span>
            {misses.map(([ch, n]) => (
              <span
                key={ch}
                className="inline-flex items-center gap-1 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-0.5 font-mono text-destructive"
              >
                {displayChar(ch)}
                <span className="text-[11px] opacity-70">×{n}</span>
              </span>
            ))}
            <span className="text-xs text-muted-foreground">{t("heatmapHint")}</span>
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onAgain}>
          <RotateCcw />
          {t("again")}
          <Kbd>Tab</Kbd>
        </Button>
        {canNext && (
          <Button type="button" size="sm" onClick={onNext}>
            <Shuffle />
            {t("nextPassage")}
            <Kbd>Enter</Kbd>
          </Button>
        )}
      </div>
    </div>
  )
}
