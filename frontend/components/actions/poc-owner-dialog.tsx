"use client"

import * as React from "react"
import { toast } from "sonner"
import { UserCheck } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { usePocOwners } from "@/hooks/use-data"
import { assignPocOwner } from "@/lib/api"
import type { GroupCase } from "@/lib/types"

export function PocOwnerDialog({ groupCase, open, onOpenChange, onDone }: {
  groupCase: GroupCase
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  const { data: owners } = usePocOwners()
  const [ownerId, setOwnerId] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  React.useEffect(() => { if (open) setOwnerId(null) }, [open])

  async function assign() {
    if (!ownerId) return
    setPending(true)
    try {
      const result = await assignPocOwner(groupCase.id, ownerId)
      toast.success(`${result.owner.name} assigned as POC owner`, {
        description: "This is final. The early Cosmic student and POC project setup will now run.",
      })
      if (result.invite_warning) toast.warning(result.invite_warning)
      if (result.membership_warning) toast.warning(result.membership_warning)
      onOpenChange(false)
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not assign the POC owner.")
    } finally {
      setPending(false)
    }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Who is the POC owner?</DialogTitle>
        <DialogDescription>The dashboard and emailed links share one first-entry-wins assignment. It cannot be changed afterward.</DialogDescription>
      </DialogHeader>
      <Field>
        <FieldLabel>POC owner</FieldLabel>
        <Select value={ownerId ?? undefined} onValueChange={(v) => setOwnerId(v as string)}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Select Aashna, Dhruv, or Urja" /></SelectTrigger>
          <SelectContent><SelectGroup>{(owners ?? []).map((owner) =>
            <SelectItem key={owner.id} value={owner.id}>{owner.name}</SelectItem>
          )}</SelectGroup></SelectContent>
        </Select>
        <FieldDescription>The selected owner receives Drive access and is linked to the SYNC group as a POC.</FieldDescription>
      </Field>
      <DialogFooter showCloseButton><Button onClick={assign} disabled={!ownerId || pending}>
        {pending ? <Spinner data-icon="inline-start" /> : <UserCheck data-icon="inline-start" />}Assign permanently
      </Button></DialogFooter>
    </DialogContent>
  </Dialog>
}
