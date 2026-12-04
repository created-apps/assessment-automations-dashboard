"use client"

import * as React from "react"
import { SearchIcon, UsersRoundIcon } from "lucide-react"
import { toast } from "sonner"

import { useCanSendActions } from "@/components/auth/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { createIntakeRoster } from "@/lib/api"
import type { IntakeStudent } from "@/lib/types"
import { useIntakeStudents } from "@/hooks/use-data"

type Program = "PPP" | "RBP" | "CMP" | "ENC"

export function IntakeRosterView() {
  const canCreate = useCanSendActions()
  const { data, isLoading, mutate } = useIntakeStudents()
  const [query, setQuery] = React.useState("")
  const [selected, setSelected] = React.useState<string[]>([])
  const [primary, setPrimary] = React.useState<string | null>(null)
  const [program, setProgram] = React.useState<Program | null>(null)
  const [projectName, setProjectName] = React.useState("")
  const [pending, setPending] = React.useState(false)

  const students = data ?? []
  const selectedRows = students.filter((student) => selected.includes(student.id))
  const fixedPrograms = new Set(
    selectedRows.map((student) => student.program_code).filter(Boolean),
  )
  const hasProgramConflict = fixedPrograms.size > 1
  const encLabels = new Set(
    selectedRows
      .filter((student) => student.program_code === "ENC")
      .map((student) => student.program_label)
      .filter(Boolean),
  )
  const hasEncLabelConflict = program === "ENC" && encLabels.size > 1
  const encNeedsMoreStudents = program === "ENC" && selected.length < 2

  React.useEffect(() => {
    if (fixedPrograms.size === 1) setProgram([...fixedPrograms][0] as Program)
  }, [selected.join("|"), fixedPrograms.size])

  const visible = students.filter((student) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return [
      student.student_name,
      student.student_email,
      student.student_phone,
      student.parent_name,
      student.project_name,
    ].some((value) => value?.toLowerCase().includes(q))
  })

  function toggle(student: IntakeStudent) {
    setSelected((current) => {
      if (current.includes(student.id)) {
        const next = current.filter((id) => id !== student.id)
        if (primary === student.id) setPrimary(next[0] ?? null)
        return next
      }
      if (!primary) setPrimary(student.id)
      if (!projectName && student.project_name) setProjectName(student.project_name)
      if (!program && student.program_code) setProgram(student.program_code)
      return [...current, student.id]
    })
  }

  async function createGroup() {
    if (
      !primary || !program || selected.length === 0 || hasProgramConflict ||
      hasEncLabelConflict || encNeedsMoreStudents
    ) return
    setPending(true)
    try {
      const result = await createIntakeRoster({
        intake_row_ids: selected,
        primary_intake_row_id: primary,
        program_code: program,
        ...(projectName.trim() ? { project_name: projectName.trim() } : {}),
      })
      toast.success(`Created ${result.group_name}`)
      if (result.warning) toast.warning(result.warning)
      setSelected([])
      setPrimary(null)
      setProgram(null)
      setProjectName("")
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the project group")
      await mutate()
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">Intake students</h1>
        <p className="text-sm text-muted-foreground">
          Select one or more students before creating their single shared WhatsApp group and project flow.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader className="gap-3">
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Available students</CardTitle>
              <Badge variant="secondary">{students.length} available</Badge>
            </div>
            <div className="relative">
              <SearchIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, email, phone, parent, or project"
              />
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                <Spinner /> Loading intake students…
              </div>
            ) : visible.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No available intake students.
              </div>
            ) : visible.map((student) => {
              const checked = selected.includes(student.id)
              return (
                <label
                  key={student.id}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-muted/40"
                >
                  <input
                    type="checkbox"
                    className="mt-1 size-4"
                    checked={checked}
                    disabled={!canCreate || pending}
                    onChange={() => toggle(student)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{student.student_name}</span>
                      {student.program_code ? (
                        <Badge variant="outline">
                          {student.program_label ?? student.program_code}
                        </Badge>
                      ) : null}
                      <span className="text-xs text-muted-foreground">row {student.row_number}</span>
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      {student.student_email ?? "No email"} · {student.student_phone}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      Parent: {student.parent_name ?? "Unknown"} · {student.parent_phone ?? "No phone"}
                    </p>
                  </div>
                  {checked ? (
                    <input
                      type="radio"
                      name="primary-student"
                      aria-label={`Make ${student.student_name} primary`}
                      checked={primary === student.id}
                      onChange={() => setPrimary(student.id)}
                    />
                  ) : null}
                </label>
              )
            })}
          </CardContent>
        </Card>

        <Card className="h-fit lg:sticky lg:top-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UsersRoundIcon className="size-4" /> Project roster
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="text-sm text-muted-foreground">
              {selected.length === 0
                ? "Select students from the intake pool."
                : `${selected.length} student${selected.length === 1 ? "" : "s"} selected. All students and parents must join before the welcome is sent.`}
            </div>
            {selectedRows.map((student) => (
              <div key={student.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{student.student_name}</span>
                {primary === student.id ? <Badge>Primary</Badge> : null}
              </div>
            ))}

            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Programme
              <Select value={program ?? undefined} onValueChange={(value) => setProgram(value as Program)}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Select programme" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="PPP">PPP</SelectItem>
                  <SelectItem value="RBP">RBP</SelectItem>
                  <SelectItem value="CMP">CMP</SelectItem>
                  <SelectItem value="ENC">ENC</SelectItem>
                </SelectContent>
              </Select>
            </label>
            {hasProgramConflict ? (
              <p className="text-sm text-destructive">Selected students have conflicting programme codes.</p>
            ) : null}
            {hasEncLabelConflict ? (
              <p className="text-sm text-destructive">ENC students must belong to the same specific programme.</p>
            ) : null}
            {encNeedsMoreStudents ? (
              <p className="text-sm text-destructive">ENC project groups require at least two students.</p>
            ) : null}

            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Project name
              <Input
                value={projectName}
                onChange={(event) => setProjectName(event.target.value)}
                placeholder="Custom Project"
              />
            </label>

            <Button
              onClick={createGroup}
              disabled={
                !canCreate || pending || !primary || !program || selected.length === 0 ||
                hasProgramConflict || hasEncLabelConflict || encNeedsMoreStudents
              }
            >
              {pending ? <Spinner data-icon="inline-start" /> : null}
              Create shared group
            </Button>
            {!canCreate ? (
              <p className="text-xs text-muted-foreground">Admin access is required to create a roster.</p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
