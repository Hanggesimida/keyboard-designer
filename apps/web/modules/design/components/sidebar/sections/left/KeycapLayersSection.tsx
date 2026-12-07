"use client"

import { useState, useMemo, useRef, useEffect } from "react"
import { useTranslations } from "next-intl"
import { CaseSensitive, ChevronDown, ChevronRight, Image as ImageIcon, Search, X } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { useDesignUIStore, type KeycapOverride, type Layer } from "@/modules/design/store/designUiStore"
import { useLayoutKeys } from "@/modules/design/lib/keycap-inspector/layout104Keys"
import { findHighlightRange, searchKeys } from "@/modules/design/lib/keycap-inspector/keycapSearch"
import { SectionHeader } from "./LayerPrimitives"

interface KeyDef { keyId: string; label: string }

/** 稳定的空 overrides 对象，避免每次渲染产生新引用导致子组件 memo 失效 */
const EMPTY_LAYER_OVERRIDES: Record<string, KeycapOverride> = {}

function HighlightedLabel({ text, query }: { text: string; query: string }) {
  const range = findHighlightRange(text, query)
  if (!range) return <>{text}</>
  return (
    <>
      {text.slice(0, range[0])}
      <mark className="rounded-[2px] bg-primary/25 text-inherit">{text.slice(range[0], range[1])}</mark>
      {text.slice(range[1])}
    </>
  )
}

// ─── 键帽子行 ──────────────────────────────────────────
interface KeycapSubRowProps {
  keyDef: KeyDef
  isSelected: boolean
  isCursor: boolean
  query: string
  hasOverride: boolean
  hasImages: boolean
  onSelect: (shiftKey: boolean) => void
  onEnterEdit: () => void
}

function KeycapSubRow({ keyDef, isSelected, isCursor, query, hasOverride, hasImages, onSelect, onEnterEdit }: KeycapSubRowProps) {
  const t = useTranslations("Design.layers")
  const rowRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    if (isCursor) rowRef.current?.scrollIntoView({ block: "nearest" })
  }, [isCursor])

  return (
    <li
      ref={rowRef}
      onClick={(e) => { e.stopPropagation(); onSelect(e.shiftKey) }}
      onDoubleClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onEnterEdit()
      }}
      className={cn(
        "group flex cursor-pointer select-none items-center gap-1 rounded-md py-0.5 pl-8 pr-1 transition-colors",
        isSelected
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
        isCursor && "ring-1 ring-inset ring-primary/50",
      )}
    >
      <span className="min-w-0 flex-1 truncate px-0.5 text-[11px]">
        <HighlightedLabel text={(keyDef.label || keyDef.keyId).replace(/\n/g, " ")} query={query} />
      </span>
      {hasImages && (
        // TooltipProvider 已由父级 KeycapLayerTreeNode 提供，无需每行实例化
        <Tooltip>
          <TooltipTrigger render={<button type="button" className="inline-flex cursor-default" />}>
            <ImageIcon className="size-2.5 shrink-0 text-chart-2/70" />
          </TooltipTrigger>
          <TooltipContent side="right" className="text-[11px]">
            {t("hasEmbeddedImage")}
          </TooltipContent>
        </Tooltip>
      )}
      {hasOverride && (
        <Badge
          variant="outline"
          className="h-3.5 border-primary/35 bg-primary/10 px-1 text-[8px] font-normal text-primary"
        >
          {t("modified")}
        </Badge>
      )}
    </li>
  )
}

// ─── 键帽设计层行 ──────────────────────────────────────
interface KeycapLayerRowProps {
  layer: Layer
  isActive: boolean
  isExpanded: boolean
  onActivate: () => void
  onToggleExpand: (e: React.MouseEvent) => void
  onToggleLabelsHidden: (e: React.MouseEvent) => void
}

function KeycapLayerRow({
  layer,
  isActive,
  isExpanded,
  onActivate,
  onToggleExpand,
  onToggleLabelsHidden,
}: KeycapLayerRowProps) {
  const t = useTranslations("Design.layers")
  const displayName = layer.id === "layer-default-keycap" ? t("defaultName") : layer.name

  return (
    <li
      onClick={onActivate}
      className={cn(
        "group flex cursor-pointer items-center gap-1 rounded-md px-1 py-0.5 transition-colors",
        isActive
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground hover:bg-sidebar-accent/50",
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="shrink-0 text-muted-foreground hover:text-foreground"
        title={isExpanded ? t("collapseKeys") : t("expandKeys")}
        onClick={onToggleExpand}
      >
        {isExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
      </Button>

      <span className="min-w-0 flex-1 truncate px-0.5 text-left text-[12px]">
        {displayName}
      </span>

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className={
          layer.labelsHidden
            ? "text-chart-4 hover:text-chart-4/80"
            : "text-muted-foreground hover:text-foreground"
        }
        title={layer.labelsHidden ? t("showLabels") : t("hideLabels")}
        onClick={onToggleLabelsHidden}
      >
        <CaseSensitive className="size-3" />
      </Button>
    </li>
  )
}

// ─── 键帽设计层树节点（含可展开子键帽列表） ──────────
interface KeycapLayerTreeNodeProps {
  layer: Layer
  isActive: boolean
  isExpanded: boolean
  selectedKeycapIds: string[]
  layerOverrides: Record<string, KeycapOverride>
  keycapIdsWithImages: Set<string>
  allKeys: KeyDef[]
  query: string
  cursorKeyId: string | null
  onActivate: () => void
  onToggleExpand: () => void
  onToggleLabelsHidden: (e: React.MouseEvent) => void
  onSelectKeycap: (keyId: string, shiftKey: boolean) => void
  onEnterKeycapEdit: (keyId: string) => void
}

function KeycapLayerTreeNode({
  layer,
  isActive,
  isExpanded,
  selectedKeycapIds,
  layerOverrides,
  keycapIdsWithImages,
  allKeys,
  query,
  cursorKeyId,
  onActivate,
  onToggleExpand,
  onToggleLabelsHidden,
  onSelectKeycap,
  onEnterKeycapEdit,
}: KeycapLayerTreeNodeProps) {
  return (
    <div className="flex flex-col gap-px">
      <KeycapLayerRow
        layer={layer}
        isActive={isActive}
        isExpanded={isExpanded}
        onActivate={onActivate}
        onToggleExpand={(e) => { e.stopPropagation(); onToggleExpand() }}
        onToggleLabelsHidden={onToggleLabelsHidden}
      />

      {isExpanded && (
        // 单个 TooltipProvider 覆盖整个子键帽列表，替代每行独立 Provider
        <TooltipProvider delay={200}>
          <ul className="flex flex-col gap-px">
            {allKeys.map((keyDef) => {
              const override = layerOverrides[keyDef.keyId]
              const hasImages = keycapIdsWithImages.has(keyDef.keyId)
              return (
                <KeycapSubRow
                  key={keyDef.keyId}
                  keyDef={keyDef}
                  isSelected={isActive && selectedKeycapIds.includes(keyDef.keyId)}
                  isCursor={cursorKeyId === keyDef.keyId}
                  query={query}
                  hasOverride={Boolean(override)}
                  hasImages={hasImages}
                  onSelect={(shiftKey) => onSelectKeycap(keyDef.keyId, shiftKey)}
                  onEnterEdit={() => onEnterKeycapEdit(keyDef.keyId)}
                />
              )
            })}
          </ul>
        </TooltipProvider>
      )}
    </div>
  )
}

// ─── 键帽设计层区 ──────────────────────────────────────
// 产品只暴露一层键帽层：无层叠序号 / 上下移 / 显隐 / 锁定，仅保留隐藏文字
export function KeycapLayersSection() {
  const t = useTranslations("Design.layers")
  const { allKeys: ALL_KEYS } = useLayoutKeys()
  const layers = useDesignUIStore((s) => s.layers)
  const activeLayerId = useDesignUIStore((s) => s.activeLayerId)
  const selectedKeycapIds = useDesignUIStore((s) => s.selectedKeycapIds)
  const layerKeycapOverrides = useDesignUIStore((s) => s.layerKeycapOverrides)
  const canvasElements = useDesignUIStore((s) => s.canvasElements)
  const setActiveLayer = useDesignUIStore((s) => s.setActiveLayer)
  const setSelectedKeycapIds = useDesignUIStore((s) => s.setSelectedKeycapIds)
  const toggleKeycapSelection = useDesignUIStore((s) => s.toggleKeycapSelection)
  const setKeycapEditTarget = useDesignUIStore((s) => s.setKeycapEditTarget)
  const clearSelection = useDesignUIStore((s) => s.clearSelection)
  const toggleLayerLabelsHidden = useDesignUIStore((s) => s.toggleLayerLabelsHidden)

  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {}
    layers.forEach((l, i) => { init[l.id] = i === 0 })
    return init
  })

  if (selectedKeycapIds.length > 0 && activeLayerId && !expanded[activeLayerId]) {
    setExpanded((prev) => ({ ...prev, [activeLayerId]: true }))
  }

  const toggleExpanded = (layerId: string) => {
    setExpanded((prev) => ({ ...prev, [layerId]: !prev[layerId] }))
  }

  // ── 搜索：inputValue 为输入框显示值，query 为已提交（非输入法组合中）的过滤词
  const [inputValue, setInputValue] = useState("")
  const [query, setQuery] = useState("")
  const [cursorIndex, setCursorIndex] = useState(0)
  const composingRef = useRef(false)
  const searching = query.trim() !== ""

  const hits = useMemo(() => (searching ? searchKeys(ALL_KEYS, query) : ALL_KEYS), [ALL_KEYS, query, searching])
  const cursor = searching && hits.length > 0 ? Math.min(cursorIndex, hits.length - 1) : -1
  const cursorKeyId = cursor >= 0 ? hits[cursor]!.keyId : null
  const targetLayerId = activeLayerId ?? layers[0]?.id ?? null

  const updateQuery = (value: string) => {
    setQuery(value)
    setCursorIndex(0)
  }

  const clearSearch = () => {
    composingRef.current = false
    setInputValue("")
    updateQuery("")
  }

  // 切换模板后键位集合变化，旧搜索词不再有意义
  const [searchedKeys, setSearchedKeys] = useState(ALL_KEYS)
  if (searchedKeys !== ALL_KEYS) {
    setSearchedKeys(ALL_KEYS)
    setInputValue("")
    setQuery("")
    setCursorIndex(0)
  }

  const selectHit = (keyId: string, additive: boolean) => {
    if (!targetLayerId) return
    setActiveLayer(targetLayerId)
    if (additive) toggleKeycapSelection(keyId)
    else setSelectedKeycapIds([keyId])
  }

  const selectAllHits = () => {
    if (!targetLayerId || hits.length === 0) return
    setActiveLayer(targetLayerId)
    setSelectedKeycapIds(hits.map((k) => k.keyId))
  }

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || composingRef.current) return
    if (e.key === "Escape") {
      if (inputValue) {
        e.preventDefault()
        e.stopPropagation()
        clearSearch()
      }
      return
    }
    if (!searching || hits.length === 0) return
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      const step = e.key === "ArrowDown" ? 1 : -1
      setCursorIndex((Math.max(cursor, 0) + step + hits.length) % hits.length)
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) selectAllHits()
      else if (cursorKeyId) selectHit(cursorKeyId, e.shiftKey)
    }
  }

  const keycapIdsWithImages = useMemo(() => {
    const ids = new Set<string>()
    for (const el of canvasElements) {
      if (el.type === "image" && el.clipToKeycapId) {
        ids.add(el.clipToKeycapId)
      }
      if (el.type === "image" && el.clipToKeycapIds) {
        for (const kid of el.clipToKeycapIds) {
          ids.add(kid)
        }
      }
    }
    return ids
  }, [canvasElements])

  return (
    <div className="flex flex-col gap-px">
      <SectionHeader
        label={t("keycapGroup")}
        tooltip={t("keycapGroupHint")}
      />
      {layers.length === 0 && (
        <p className="py-2 text-center text-[11px] text-muted-foreground">
          {t("noKeycapLayers")}
        </p>
      )}
      {layers.length > 0 && (
        <div className="flex flex-col gap-1 px-1 pb-1">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={inputValue}
              onChange={(e) => {
                const value = e.target.value
                setInputValue(value)
                if (!composingRef.current) updateQuery(value)
              }}
              onCompositionStart={() => { composingRef.current = true }}
              onCompositionEnd={(e) => {
                composingRef.current = false
                updateQuery(e.currentTarget.value)
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={t("searchPlaceholder")}
              title={t("searchShortcuts")}
              aria-label={t("searchPlaceholder")}
              spellCheck={false}
              autoComplete="off"
              className="h-6 rounded-md pl-6 pr-6 text-[11px] md:text-[11px]"
            />
            {inputValue && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent"
                title={t("searchClear")}
                onClick={clearSearch}
              >
                <X className="size-3" />
              </Button>
            )}
          </div>
          {searching && (
            <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
              <span className="min-w-0 truncate">
                {hits.length === 0
                  ? t("searchNoResult")
                  : t("searchResultCount", { count: hits.length })}
                {selectedKeycapIds.length > 0 && ` · ${t("searchSelectedCount", { count: selectedKeycapIds.length })}`}
              </span>
              {hits.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-5 shrink-0 px-1.5 text-[10px]"
                  onClick={selectAllHits}
                >
                  {t("selectAllMatches")}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      <div className="flex flex-col gap-px">
        {layers.map((layer) => (
          <KeycapLayerTreeNode
            key={layer.id}
            layer={layer}
            isActive={layer.id === activeLayerId}
            isExpanded={searching || Boolean(expanded[layer.id])}
            selectedKeycapIds={selectedKeycapIds}
            layerOverrides={layerKeycapOverrides[layer.id] ?? EMPTY_LAYER_OVERRIDES}
            keycapIdsWithImages={keycapIdsWithImages}
            allKeys={hits}
            query={query}
            cursorKeyId={layer.id === targetLayerId ? cursorKeyId : null}
            onActivate={() => { setActiveLayer(layer.id); clearSelection() }}
            onToggleExpand={() => toggleExpanded(layer.id)}
            onToggleLabelsHidden={(e) => { e.stopPropagation(); toggleLayerLabelsHidden(layer.id) }}
            onSelectKeycap={(keyId, shiftKey) => {
              setActiveLayer(layer.id)
              if (shiftKey) {
                toggleKeycapSelection(keyId)
              } else {
                setSelectedKeycapIds([keyId])
              }
            }}
            onEnterKeycapEdit={(keyId) => {
              setActiveLayer(layer.id)
              setSelectedKeycapIds([keyId])
              setKeycapEditTarget({ layerId: layer.id, keyId })
            }}
          />
        ))}
      </div>
    </div>
  )
}
