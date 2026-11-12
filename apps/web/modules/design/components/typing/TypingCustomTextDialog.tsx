"use client"

import { useState, type RefObject } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { Textarea } from "@workspace/ui/components/textarea"
import { normalizeTypingText } from "@/modules/design/lib/typing/engine"

const MAX_CUSTOM_LENGTH = 3000

interface TypingCustomTextDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialText: string
  /** 关闭后焦点回到试打输入框 */
  finalFocus: RefObject<HTMLElement | null>
  onSubmit: (raw: string) => void
}

export function TypingCustomTextDialog({
  open,
  onOpenChange,
  initialText,
  finalFocus,
  onSubmit,
}: TypingCustomTextDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" finalFocus={finalFocus}>
        {open && <CustomTextForm initialText={initialText} onSubmit={onSubmit} />}
      </DialogContent>
    </Dialog>
  )
}

function CustomTextForm({
  initialText,
  onSubmit,
}: {
  initialText: string
  onSubmit: (raw: string) => void
}) {
  const t = useTranslations("Design.typing.custom")
  const tCommon = useTranslations("Common")
  const [text, setText] = useState(initialText)
  const valid = normalizeTypingText(text, "multiline").length > 0

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>
      <Textarea
        autoFocus
        value={text}
        maxLength={MAX_CUSTOM_LENGTH}
        placeholder={t("placeholder")}
        className="max-h-72 min-h-40 font-mono text-sm"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && valid) {
            e.preventDefault()
            onSubmit(text)
          }
        }}
      />
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>{tCommon("cancel")}</DialogClose>
        <Button disabled={!valid} onClick={() => onSubmit(text)}>
          {t("start")}
        </Button>
      </DialogFooter>
    </>
  )
}
