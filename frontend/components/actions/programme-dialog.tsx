"use client"

import * as React from "react"
import { toast } from "sonner"
import { Save } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { setProgramme } from "@/lib/api"
import type { GroupCase } from "@/lib/types"

export function ProgrammeDialog({ groupCase, open, onOpenChange, onDone }: {
  groupCase: GroupCase
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  const [value, setValue] = React.useState<"PPP" | "RBP" | "CMP" | "ENC" | null>(null)
  const [pending, setPending] = React.useState(false)
  React.useEffect(() => { if (open) setValue(groupCase.program_code) }, [open, groupCase.program_code])

  async function save() {
    if (!value) return
    setPending(true)
    try {
      await setProgramme(groupCase.id, value)
      toast.success(`Programme set to ${value}`)
      onOpenChange(false)
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the programme.")
    } finally {
      setPending(false)
    }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Programme</DialogTitle>
        <DialogDescription>Choose the programme before any downstream setup proceeds.</DialogDescription>
      </DialogHeader>
      <Field>
        <FieldLabel>Programme code</FieldLabel>
        <Select value={value ?? undefined} onValueChange={(v) => setValue(v as "PPP" | "RBP" | "CMP" | "ENC")}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Select PPP, RBP, CMP, or ENC" /></SelectTrigger>
          <SelectContent><SelectGroup>
            <SelectItem value="PPP">PPP</SelectItem>
            <SelectItem value="RBP">RBP</SelectItem>
            <SelectItem value="CMP">CMP</SelectItem>
            <SelectItem value="ENC">ENC</SelectItem>
          </SelectGroup></SelectContent>
        </Select>
        <FieldDescription>
          This is saved here, added to the student's Cosmic programme memberships, and attached to this project's programme rules.
        </FieldDescription>
      </Field>
      <DialogFooter showCloseButton><Button onClick={save} disabled={!value || pending}>
        {pending ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" />}Save programme
      </Button></DialogFooter>
    </DialogContent>
  </Dialog>
}
