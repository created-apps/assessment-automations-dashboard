"use client"

import * as React from "react"
import { toast } from "sonner"
import { UserPlus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { assignResearchMentor } from "@/lib/api"
import type { GroupCase, Mentor } from "@/lib/types"

export function ResearchMentorDialog({ groupCase, mentors, open, onOpenChange, onDone }: {
  groupCase: GroupCase
  mentors: Mentor[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  const [name, setName] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  React.useEffect(() => { if (open) setName(null) }, [open])

  async function assign() {
    if (!name) return
    setPending(true)
    try {
      const result = await assignResearchMentor(groupCase.id, name)
      toast.success(result.held ? "Research mentor assigned; introduction held" : "Research mentor introduced", {
        description: result.held
          ? "The introduction will be sent when the research mentor joins the group."
          : "Drive access and the Cosmic mentor replacement will run automatically.",
      })
      onOpenChange(false)
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not assign the research mentor.")
    } finally {
      setPending(false)
    }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Assign research mentor</DialogTitle>
        <DialogDescription>The regular mentor remains. Replacing a previous research mentor removes that previous research membership.</DialogDescription>
      </DialogHeader>
      <Field>
        <FieldLabel>Research mentor</FieldLabel>
        <Select value={name ?? undefined} onValueChange={(v) => setName(v as string)}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Select any mentor" /></SelectTrigger>
          <SelectContent><SelectGroup>{mentors.map((mentor) =>
            <SelectItem key={mentor.name} value={mentor.name}>{mentor.name}</SelectItem>
          )}</SelectGroup></SelectContent>
        </Select>
        <FieldDescription>They are invited, introduced after joining, added to SYNC, granted Drive access, and become the Cosmic project mentor.</FieldDescription>
      </Field>
      <DialogFooter showCloseButton><Button onClick={assign} disabled={!name || pending}>
        {pending ? <Spinner data-icon="inline-start" /> : <UserPlus data-icon="inline-start" />}Assign research mentor
      </Button></DialogFooter>
    </DialogContent>
  </Dialog>
}
