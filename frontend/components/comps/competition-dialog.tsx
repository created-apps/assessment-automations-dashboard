"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import { ArrowDown, ArrowUp, FileText, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  competitionAction, sectionTypes, templateNeedsSections,
  type CompetitionOverview, type CompetitionTarget, type GuideSection, type ListingDraft,
} from "@/lib/comps"
import { CompetitionOverviewContent } from "./competition-overview"

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
const extraFields = {
  description: "Description",
  deadline_text: "Submission deadline as published",
  additional_round_text: "Additional rounds and deadlines",
  eligibility_raw: "Age and grade eligibility",
  geographic_eligibility_raw: "Geographic eligibility",
  application_restrictions: "Application restrictions",
  team_raw: "Team size and entry mode",
  minimum_project_stage: "Minimum project stage",
  registration_status: "Cycle status as published",
  registration_opens_text: "Registration opens",
  registration_deadline_text: "Registration deadline",
  submission_type: "Submission type",
  submission_details: "Required deliverables",
  verification_confidence: "Verification confidence",
} as const
const ratingFields = {
  prestige: "Prestige",
  selectivity: "Selectivity",
  complexity: "Complexity",
  time_investment: "Time investment",
} as const

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1.5 text-sm font-medium">{label}{children}</label>
}

function blankSection(): GuideSection {
  return {
    req_key: `section_${crypto.randomUUID().replaceAll("-", "")}`,
    title: "", submission_type: "rich_text", parent_key: null,
    instructions: null, help_text: null, required: true, min_words: null,
    max_words: null, file_max_mb: null, options: null,
  }
}

function editableSections(sections: GuideSection[]): GuideSection[] {
  const keys = new Map<string, string>()
  return sections.map((section) => {
    const parent = section.parent_key ? keys.get(section.parent_key) ?? null : null
    const unique = /^[a-z0-9][a-z0-9_-]{0,79}$/.test(section.req_key) && !keys.has(section.req_key)
    const key = unique ? section.req_key : blankSection().req_key
    if (!keys.has(section.req_key)) keys.set(section.req_key, key)
    return { ...section, req_key: key, parent_key: parent }
  })
}

function SectionEditor({ section, groups, onChange }: {
  section: GuideSection
  groups: GuideSection[]
  onChange: (patch: Partial<GuideSection>) => void
}) {
  const type = section.submission_type
  const limit = (field: "min_words" | "max_words" | "file_max_mb", label: string) => (
    <Field label={label}>
      <Input type="number" min={1} max={100000} value={section[field] ?? ""}
        onChange={(event) => onChange({ [field]: event.target.valueAsNumber || null })} />
    </Field>
  )
  return (
    <div className="grid gap-3 border-t px-3 py-3">
      <Field label="Section title">
        <Input required maxLength={200} value={section.title} onChange={(event) => onChange({ title: event.target.value })} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Field type">
          <select className={selectClass} value={type}
            onChange={(event) => onChange({ submission_type: event.target.value as GuideSection["submission_type"] })}>
            {Object.entries(sectionTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field label="Parent group">
          <select className={selectClass} value={section.parent_key ?? ""}
            onChange={(event) => onChange({ parent_key: event.target.value || null })}>
            <option value="">Top level</option>
            {groups.map((group) => <option key={group.req_key} value={group.req_key}>{group.title || "Untitled group"}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Instructions">
        <Textarea maxLength={3500} value={section.instructions ?? ""}
          onChange={(event) => onChange({ instructions: event.target.value || null })} />
      </Field>
      <Field label="Guidance">
        <Textarea maxLength={3500} value={section.help_text ?? ""}
          onChange={(event) => onChange({ help_text: event.target.value || null })} />
      </Field>
      {type !== "group" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={section.required} onChange={(event) => onChange({ required: event.target.checked })} />
          Required
        </label>
      )}
      {type === "rich_text" && <div className="grid grid-cols-2 gap-3">{limit("min_words", "Minimum words")}{limit("max_words", "Maximum words")}</div>}
      {(type === "file" || type === "file_or_link") && limit("file_max_mb", "Maximum file size (MB)")}
      {(type === "select" || type === "multi_select") && (
        <Field label="Options, one per line">
          <Textarea value={section.options?.join("\n") ?? ""}
            onChange={(event) => onChange({ options: event.target.value.split("\n") })} />
        </Field>
      )}
    </div>
  )
}

export function CompetitionDialog({ target, onClose, onSaved }: {
  target: CompetitionTarget
  onClose: () => void
  onSaved: (message: string, pending: boolean) => void
}) {
  const templateRegion = target.template?.comp_ai_slug?.match(/--(in|us|ww)$/)?.[1]?.toUpperCase()
  const [listing, setListing] = useState<ListingDraft>({
    name: "", official_url: "", ...target.source, region_code: templateRegion ?? "",
  })
  const [file, setFile] = useState<File | null>(null)
  const [sections, setSections] = useState<GuideSection[] | null>(null)
  const [overview, setOverview] = useState<CompetitionOverview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [requestId, setRequestId] = useState<string | null>(null)
  const guideRequired = !target.createListing || !target.template || templateNeedsSections(target.template)
  const name = target.createListing ? listing.name : target.template?.name ?? target.listing?.name ?? ""
  const title = target.createListing
    ? target.template ? "Add Cosmic listing" : "Add competition"
    : target.template ? "Update LMS sections" : "Add LMS template"

  function changeListing<K extends keyof ListingDraft>(field: K, value: ListingDraft[K]) {
    setListing((previous) => ({ ...previous, [field]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      const body = new FormData()
      if (guideRequired) {
        if (!file || !file.name.toLowerCase().endsWith(".pdf") || file.size === 0 || file.size > 4 * 1024 * 1024) {
          throw new Error("Choose a PDF submission guide of 4 MB or less.")
        }
        body.set("file", file)
      }
      if (guideRequired && sections === null) {
        body.set("name", name.trim())
        const draft = await competitionAction<{ sections: GuideSection[]; overview: CompetitionOverview }>("extract", body)
        setSections(editableSections(draft.sections))
        setOverview(draft.overview)
        return
      }
      const id = requestId ?? crypto.randomUUID()
      setRequestId(id)
      const cleanListing = Object.fromEntries(Object.entries(listing).map(([key, value]) => [
        key, typeof value === "string" ? value.trim() || null : value,
      ]))
      body.set("payload", JSON.stringify({
        request_id: id,
        listing: target.createListing ? cleanListing : null,
        listing_id: target.listing?.id ?? null,
        template_id: target.template?.id ?? null,
        sections,
        overview,
      }))
      const result = await competitionAction<{ index_status: "indexed" | "pending" | null }>("save", body)
      const saved = target.createListing ? "Competition saved in Cosmic." : "LMS sections and guide saved in Cosmic."
      onSaved(overview ? `${saved} Details published.` : saved, result.index_status === "pending")
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The competition could not be saved.")
    } finally {
      setBusy(false)
    }
  }

  function moveSection(index: number, offset: number) {
    setSections((previous) => {
      if (!previous) return previous
      const next = [...previous]
      const [section] = next.splice(index, 1)
      next.splice(index + offset, 0, section)
      return next
    })
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent showCloseButton={!busy} className="max-h-[calc(100dvh-2rem)] sm:max-w-2xl">
        <form onSubmit={submit} className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {sections ? "Review the draft sections and Details. Approval publishes both in Cosmic and replaces any existing Details."
                : target.createListing ? "New listings start as non-current."
                : name}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4">
              {target.createListing && sections === null && (
                <>
                  <Field label="Competition name">
                    <Input required maxLength={300} value={listing.name} onChange={(event) => changeListing("name", event.target.value)} />
                  </Field>
                  <Field label="Official website">
                    <Input required type="url" maxLength={300} value={listing.official_url}
                      onChange={(event) => changeListing("official_url", event.target.value)} />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Region">
                      <select className={selectClass} required disabled={Boolean(templateRegion)} value={listing.region_code ?? ""}
                        onChange={(event) => changeListing("region_code", event.target.value)}>
                        <option value="">Select region</option>
                        <option value="WW">Worldwide</option>
                        <option value="US">USA</option>
                        <option value="IN">India</option>
                      </select>
                    </Field>
                    <Field label="Edition">
                      <Input value={listing.cycle ?? ""} onChange={(event) => changeListing("cycle", event.target.value)} />
                    </Field>
                    <Field label="Exact submission date">
                      <Input type="date" value={listing.deadline_date ?? ""}
                        onChange={(event) => changeListing("deadline_date", event.target.value)} />
                    </Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Primary domain">
                      <Input value={listing.primary_domain ?? ""} onChange={(event) => changeListing("primary_domain", event.target.value)} />
                    </Field>
                    <Field label="Secondary domains">
                      <Input value={listing.secondary_domains_raw ?? ""}
                        onChange={(event) => changeListing("secondary_domains_raw", event.target.value)} />
                    </Field>
                  </div>
                  <details className="rounded-md border">
                    <summary className="cursor-pointer px-3 py-2 font-medium">Listing details</summary>
                    <div className="grid gap-3 border-t p-3 sm:grid-cols-2">
                      {Object.entries(extraFields).map(([key, label]) => (
                        <Field key={key} label={label}>
                          <Textarea maxLength={3500} value={listing[key as keyof typeof extraFields] ?? ""}
                            onChange={(event) => changeListing(key as keyof typeof extraFields, event.target.value)} />
                        </Field>
                      ))}
                      {Object.entries(ratingFields).map(([key, label]) => {
                        const field = key as keyof typeof ratingFields
                        return (
                          <Field key={key} label={`${label} (1–5)`}>
                            <Input type="number" min={1} max={5} value={listing[field] ?? ""}
                              onChange={(event) => changeListing(field, event.target.valueAsNumber || null)} />
                          </Field>
                        )
                      })}
                      <Field label="Difficulty">
                        <select className={selectClass} value={listing.difficulty ?? ""}
                          onChange={(event) => changeListing("difficulty", (event.target.value || null) as ListingDraft["difficulty"])}>
                          <option value="">Unspecified</option>
                          <option value="EASY">Easy</option>
                          <option value="MEDIUM">Medium</option>
                          <option value="HARD">Hard</option>
                        </select>
                      </Field>
                    </div>
                  </details>
                </>
              )}
              {guideRequired && sections === null && (
                <Field label="Student submission guide (PDF, up to 4 MB)">
                  <Input type="file" accept=".pdf,application/pdf" required={!file}
                    onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
                  {file && <span className="font-normal text-muted-foreground">{file.name}</span>}
                </Field>
              )}
              {sections !== null && (
                <>
                  <div className="flex items-center gap-2 rounded-md border bg-muted/30 p-3">
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 truncate">{file?.name}</span>
                    <span className="ml-auto shrink-0 text-muted-foreground">{sections.length} sections</span>
                  </div>
                  {overview && (
                    <details className="rounded-md border">
                      <summary className="cursor-pointer px-3 py-2 font-medium">Preview published Details</summary>
                      <div className="border-t p-3"><CompetitionOverviewContent overview={overview} /></div>
                    </details>
                  )}
                  {sections.map((section, index) => (
                    <details key={section.req_key} className="rounded-md border">
                      <summary className="cursor-pointer px-3 py-2">
                        <span className="font-medium">{section.title || "Untitled section"}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{sectionTypes[section.submission_type]}</span>
                      </summary>
                      <SectionEditor
                        section={section}
                        groups={sections.slice(0, index).filter((candidate) => candidate.submission_type === "group")}
                        onChange={(patch) => setSections(sections.map((item) => item === section ? { ...item, ...patch } : item))}
                      />
                      <div className="flex flex-wrap items-center gap-2 border-t px-3 py-2">
                        <Button type="button" variant="outline" size="sm" disabled={index === 0} onClick={() => moveSection(index, -1)}>
                          <ArrowUp /> Move up
                        </Button>
                        <Button type="button" variant="outline" size="sm" disabled={index === sections.length - 1}
                          onClick={() => moveSection(index, 1)}>
                          <ArrowDown /> Move down
                        </Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => {
                          setSections(sections.filter((item) => item !== section)
                            .map((item) => item.parent_key === section.req_key ? { ...item, parent_key: section.parent_key } : item))
                        }}>
                          <Trash2 /> Remove
                        </Button>
                      </div>
                    </details>
                  ))}
                  <Button type="button" variant="outline" className="self-start" disabled={sections.length >= 60}
                    onClick={() => setSections([...sections, blankSection()])}>
                    <Plus /> Add section
                  </Button>
                </>
              )}
            </fieldset>
            {error && <p role="alert" className="rounded-md border border-destructive/25 bg-destructive/5 p-3 text-destructive">{error}</p>}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
            {sections !== null && (
              <Button type="button" variant="outline" disabled={busy} onClick={() => {
                setSections(null)
                setOverview(null)
                setRequestId(null)
                setError("")
              }}>
                Back to guide
              </Button>
            )}
            <Button type="submit" disabled={busy || (sections !== null && (
              !overview || sections.length === 0 || sections.some((item) => !item.title.trim())
            ))}>
              {busy ? (guideRequired && sections === null ? "Reading guide…" : "Saving…")
                : guideRequired && sections === null ? "Extract guide"
                  : sections !== null ? "Approve and publish" : "Save listing"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
