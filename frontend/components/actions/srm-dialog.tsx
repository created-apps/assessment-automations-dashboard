"use client"

import * as React from "react"
import { toast } from "sonner"
import { SendIcon } from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Field, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { WhatsappPreview } from "@/components/whatsapp-preview"
import { useMessagePreview } from "@/lib/messages"
import { introduceSrm, queueAction } from "@/lib/api"
import { authorizeSend } from "@/lib/authorize-send"
import type { GroupCase, Srm } from "@/lib/types"

/**
 * Mirrors the backend's config.srm.people. Each SRM's contact number lives in
 * the backend env (SRM_<NAME>_PHONE) and is filled into the preview there.
 */
const SRMS: Srm[] = ["Riya", "Rashi"]

export function SrmDialog({
  groupCase,
  open,
  onOpenChange,
  onDone,
}: {
  groupCase: GroupCase
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone?: () => void
}) {
  const [srm, setSrm] = React.useState<Srm>(SRMS[0])
  const [pending, setPending] = React.useState(false)

  React.useEffect(() => {
    if (open) setSrm(SRMS[0])
  }, [open])

  // Rendered by the backend, so the phone number comes from its env.
  const {
    message,
    error: previewError,
    isLoading: previewLoading,
  } = useMessagePreview(groupCase.id, { kind: "INTRODUCE_SRM", srm })

  /**
   * The introduction must only go out once the participants are in the group.
   * Until then it is queued, and the runner sends it once the family joins.
   */
  const queueing = groupCase.stage === "AWAITING_JOIN"

  async function handleSend() {
    setPending(true)
    try {
      if (queueing) {
        await queueAction(groupCase.id, { kind: "INTRODUCE_SRM", srm })
        toast.success("SRM introduction queued", {
          description: `${srm} will be introduced once ${groupCase.student_name} joins the group.`,
        })
        onOpenChange(false)
        onDone?.()
        return
      }

      const actor = await authorizeSend()
      await introduceSrm(groupCase.id, srm, actor)
      toast.success("SRM introduced", {
        description: `${srm} has been introduced to ${groupCase.group_name}.`,
      })
      onOpenChange(false)
      onDone?.()
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Could not send the SRM introduction. Please try again.",
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Introduce SRM</DialogTitle>
          <DialogDescription>
            {queueing
              ? `Nobody has joined ${groupCase.group_name} yet, so the introduction is queued and goes out once the family joins.`
              : `Choose the Student Relationship Manager to introduce to ${groupCase.group_name}.`}
          </DialogDescription>
        </DialogHeader>

        <Field>
          <FieldLabel>SRM</FieldLabel>
          <Select value={srm} onValueChange={(v) => setSrm(v as Srm)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select an SRM" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {SRMS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">Message preview</span>
          {previewError ? (
            <p className="text-sm text-destructive">
              {previewError}
            </p>
          ) : (
            <WhatsappPreview message={message ?? ""} groupName={groupCase.group_name} />
          )}
        </div>

        <DialogFooter showCloseButton>
          <Button onClick={handleSend} disabled={pending || previewLoading || !message || Boolean(previewError)}>
            {pending ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
            {queueing ? "Add to queue" : "Send message"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
