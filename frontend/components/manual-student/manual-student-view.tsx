"use client"

import * as React from "react"
import { AlertTriangleIcon, CheckCircle2Icon, RefreshCwIcon } from "lucide-react"
import { toast } from "sonner"

import { useCanSendActions } from "@/components/auth/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/ui/spinner"
import { createManualStudent, listManualStudents, previewManualStudent, retryManualStudent } from "@/lib/api"
import { useCurriculumSubjects, useMentors, usePocOwners } from "@/hooks/use-data"
import type { ManualStudentInput, ManualStudentPreview, ManualStudentRequestStatus } from "@/lib/types"

const ENC = [
  "MagniClean – ENCMC", "FarmSoap – ENCFS", "SpellMotion – ENCSM", "SoundCipher – ENCSC",
  "ReflectIQ – ENCRIQ", "MindMusic – ENCMM", "MandiMitra – ENCMT", "TradeWars – ENCTW",
]

const initial: ManualStudentInput = {
  student_name: "", student_email: "", student_phone: "",
  parent_name: "", parent_email: "", parent_phone: "",
  program_code: "PPP", program_label: "PPP",
  project_name: "", project_title: "", project_description: "", curriculum_subject: "",
  poc_owner_id: "", mentor_name: "", research_mentor_name: "",
  group_exists: false, whatsapp_jid: "", is_primary: true,
}

function Field({ label, value, onChange, type = "text", placeholder }: {
  label: string; value: string; onChange: (value: string) => void; type?: string; placeholder?: string
}) {
  return <div className="grid gap-1.5"><Label>{label}</Label><Input required type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></div>
}

function Pick({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: React.ReactNode }) {
  return <div className="grid gap-1.5"><Label>{label}</Label><select required className="h-9 rounded-md border bg-background px-3 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>{children}</select></div>
}

export function ManualStudentView() {
  const canCreate = useCanSendActions()
  const { data: mentors } = useMentors()
  const { data: pocs } = usePocOwners()
  const { data: subjects } = useCurriculumSubjects()
  const [form, setForm] = React.useState(initial)
  const [groupChoice, setGroupChoice] = React.useState<"" | "yes" | "no">("")
  const [preview, setPreview] = React.useState<ManualStudentPreview | null>(null)
  const [reviewing, setReviewing] = React.useState(false)
  const [pending, setPending] = React.useState(false)
  const [requests, setRequests] = React.useState<ManualStudentRequestStatus[]>([])

  const set = <K extends keyof ManualStudentInput>(key: K, value: ManualStudentInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const reload = React.useCallback(async () => {
    if (!canCreate) return
    try { setRequests(await listManualStudents()) } catch { /* form remains usable */ }
  }, [canCreate])
  React.useEffect(() => { void reload() }, [reload])

  function chooseProgram(code: ManualStudentInput["program_code"]) {
    setForm((current) => ({ ...current, program_code: code, program_label: code === "ENC" ? ENC[0] : code,
      mentor_name: code === "CMP" ? "" : current.mentor_name,
      research_mentor_name: code === "RBP" ? current.research_mentor_name : "" }))
  }

  const complete = Boolean(
    groupChoice && form.student_name && form.student_email && form.student_phone && form.parent_name &&
    form.parent_email && form.parent_phone && form.project_name && form.project_title && form.project_description &&
    form.curriculum_subject && form.poc_owner_id && (groupChoice === "no" || form.whatsapp_jid) &&
    (form.program_code === "CMP" || form.mentor_name) && (form.program_code !== "RBP" || form.research_mentor_name),
  )

  async function review() {
    if (!complete) return
    setPending(true)
    try {
      const body = { ...form, group_exists: groupChoice === "yes" }
      const checked = await previewManualStudent(body)
      setPreview(checked)
      setReviewing(true)
    } catch (err) { toast.error(err instanceof Error ? err.message : "Connection checks failed") }
    finally { setPending(false) }
  }

  async function submit() {
    if (!preview || preview.blocked) return
    setPending(true)
    try {
      const created = await createManualStudent({ ...form, group_exists: groupChoice === "yes" })
      toast.success(created.status === "ROSTER_PENDING" ? "Student saved in the roster pool" : "Student flow started")
      setReviewing(false); setPreview(null); setForm(initial); setGroupChoice("")
      await reload()
    } catch (err) {
      toast.error(err instanceof Error ? `${err.message}. The pending request can be retried.` : "Student flow was saved for retry")
      await reload()
    } finally { setPending(false) }
  }

  async function retry(id: string) {
    setPending(true)
    try { await retryManualStudent(id); toast.success("Retry completed"); await reload() }
    catch (err) { toast.error(err instanceof Error ? err.message : "Retry failed"); await reload() }
    finally { setPending(false) }
  }

  return <div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 md:p-6">
    <div><h1 className="text-xl font-semibold">Add a student</h1><p className="text-sm text-muted-foreground">Check identities and connections, then add the student to the roster or an existing WhatsApp project group.</p></div>

    {!reviewing ? <Card><CardHeader><CardTitle>Student and project details</CardTitle></CardHeader><CardContent className="grid gap-6">
      <section className="grid gap-4 md:grid-cols-3">
        <Field label="Student name" value={form.student_name} onChange={(v) => set("student_name", v)} />
        <Field label="Student email" type="email" value={form.student_email} onChange={(v) => set("student_email", v)} />
        <Field label="Student phone (with country code)" value={form.student_phone} onChange={(v) => set("student_phone", v)} />
        <Field label="Parent name" value={form.parent_name} onChange={(v) => set("parent_name", v)} />
        <Field label="Parent email" type="email" value={form.parent_email} onChange={(v) => set("parent_email", v)} />
        <Field label="Parent phone (with country code)" value={form.parent_phone} onChange={(v) => set("parent_phone", v)} />
      </section>
      <section className="grid gap-4 md:grid-cols-3">
        <Pick label="Programme" value={form.program_code} onChange={(v) => chooseProgram(v as ManualStudentInput["program_code"])}><option>PPP</option><option>RBP</option><option>CMP</option><option>ENC</option></Pick>
        {form.program_code === "ENC" ? <Pick label="ENC programme" value={form.program_label} onChange={(v) => set("program_label", v)}>{ENC.map((label) => <option key={label}>{label}</option>)}</Pick> : null}
        <Field label="Project name" value={form.project_name} onChange={(v) => set("project_name", v)} />
        <Field label="Project title" value={form.project_title} onChange={(v) => set("project_title", v)} />
        <Pick label="Curriculum" value={form.curriculum_subject} onChange={(v) => set("curriculum_subject", v)}><option value="">Select</option>{(subjects ?? []).map((s) => <option key={s}>{s}</option>)}</Pick>
        <Pick label="POC owner" value={form.poc_owner_id} onChange={(v) => set("poc_owner_id", v)}><option value="">Select</option>{(pocs ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Pick>
        {form.program_code !== "CMP" ? <Pick label="Regular mentor" value={form.mentor_name ?? ""} onChange={(v) => set("mentor_name", v)}><option value="">Select</option>{(mentors ?? []).map((m) => <option key={m.name}>{m.name}</option>)}</Pick> : null}
        {form.program_code === "RBP" ? <Pick label="Research mentor" value={form.research_mentor_name ?? ""} onChange={(v) => set("research_mentor_name", v)}><option value="">Select</option>{(mentors ?? []).map((m) => <option key={m.name}>{m.name}</option>)}</Pick> : null}
        <div className="md:col-span-3 grid gap-1.5"><Label>Project description</Label><Textarea required value={form.project_description} onChange={(e) => set("project_description", e.target.value)} /></div>
      </section>
      <section className="grid gap-4 md:grid-cols-3">
        <fieldset className="grid gap-2"><legend className="text-sm font-medium">WhatsApp group already created? <span className="text-destructive">*</span></legend><div className="flex gap-5 text-sm"><label className="flex items-center gap-2"><input required type="radio" name="group-exists" checked={groupChoice === "yes"} onChange={() => { setGroupChoice("yes"); set("group_exists", true) }} />Yes</label><label className="flex items-center gap-2"><input required type="radio" name="group-exists" checked={groupChoice === "no"} onChange={() => { setGroupChoice("no"); set("group_exists", false) }} />No</label></div></fieldset>
        {groupChoice === "yes" ? <Field label="WhatsApp JID" value={form.whatsapp_jid ?? ""} onChange={(v) => set("whatsapp_jid", v)} placeholder="120363…@g.us" /> : null}
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={form.is_primary} onChange={(e) => set("is_primary", e.target.checked)} /> Primary student for a new case</label>
      </section>
      <div className="flex justify-end"><Button disabled={!canCreate || !complete || pending} onClick={review}>{pending ? <Spinner data-icon="inline-start" /> : null}Review & check connections</Button></div>
    </CardContent></Card> : <Card><CardHeader><CardTitle>Final review</CardTitle></CardHeader><CardContent className="grid gap-5">
      <div className="grid gap-3 text-sm md:grid-cols-2">
        <div><span className="text-muted-foreground">Student</span><p className="font-medium">{form.student_name} · {form.student_email} · {form.student_phone}</p></div>
        <div><span className="text-muted-foreground">Parent</span><p className="font-medium">{form.parent_name} · {form.parent_email} · {form.parent_phone}</p></div>
        <div><span className="text-muted-foreground">Programme and project</span><p className="font-medium">{form.program_label} · {form.project_title}</p></div>
        <div><span className="text-muted-foreground">Group</span><p className="font-medium">{groupChoice === "yes" ? form.whatsapp_jid : "No group — save to roster pool"}</p></div>
      </div>
      <div className="rounded-lg border p-4">
        <div className="mb-3 flex items-center gap-2 font-medium">{preview?.blocked ? <AlertTriangleIcon className="size-4 text-destructive" /> : <CheckCircle2Icon className="size-4 text-emerald-600" />} Connection and identity checks</div>
        {preview?.conflicts.map((c) => <p key={c} className="text-sm text-destructive">{c}</p>)}
        {preview?.integration_errors?.map((error) => <p key={error} className="text-sm text-amber-700">Unavailable now; the request will be saved for retry: {error}</p>)}
        <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{JSON.stringify(preview?.checks, null, 2)}</pre>
      </div>
      <div className="flex justify-between"><Button variant="outline" onClick={() => setReviewing(false)}>Back</Button><Button disabled={pending || preview?.blocked} onClick={submit}>{pending ? <Spinner data-icon="inline-start" /> : null}Create student flow</Button></div>
    </CardContent></Card>}

    <Card><CardHeader><CardTitle>Recent manual additions</CardTitle></CardHeader><CardContent className="grid gap-3">
      {requests.length === 0 ? <p className="text-sm text-muted-foreground">No manual additions yet.</p> : requests.map((row) => <div key={row.id} className="flex flex-col gap-2 rounded-lg border p-3 md:flex-row md:items-center md:justify-between">
        <div><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{row.payload.student_name}</span><Badge variant="outline">{row.status}</Badge></div><p className="text-xs text-muted-foreground">Assessment {row.assessment} · WhatsApp {row.whatsapp} · SYNC {row.sync} · COSMIC {row.cosmic}</p>{row.lastError ? <p className="text-xs text-destructive">{row.lastError}</p> : null}</div>
        {!["DONE", "ROSTER_PENDING", "BLOCKED"].includes(row.status) ? <Button size="sm" variant="outline" disabled={pending} onClick={() => retry(row.id)}><RefreshCwIcon data-icon="inline-start" />Retry now</Button> : null}
      </div>)}
    </CardContent></Card>
  </div>
}
