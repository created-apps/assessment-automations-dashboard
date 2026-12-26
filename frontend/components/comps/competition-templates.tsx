"use client"

import { useId, useState, type FormEvent } from "react"
import { Search } from "lucide-react"
import useSWR from "swr"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  changeCompetitionTemplate, fetchCompetitionTemplate, fetchCompetitionTemplates, savePublishedCompetitionDetails,
  sectionTypes, templateStatus, type CompetitionOverview, type CompetitionTemplate,
  type TemplateDetailsFields, type TemplateRequirement,
} from "@/lib/comps"
import { CompetitionOverviewContent } from "./competition-overview"
import { PublishedDetailsEditor, TemplateDetailsEditor } from "./competition-details-editor"

export function CompetitionTemplates({ onView, onToggle, canManage, busy }: {
  onView: (template: CompetitionTemplate) => void
  onToggle: (template: CompetitionTemplate) => void
  canManage: boolean
  busy: boolean
}) {
  const { data, error, isLoading, mutate } = useSWR("competition-templates", fetchCompetitionTemplates)
  const [query, setQuery] = useState("")
  const search = query.trim().toLowerCase()
  const templates = (data ?? []).filter((template) => `${template.name} ${template.slug}`.toLowerCase().includes(search))
    .sort((left, right) => left.name.localeCompare(right.name))

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
        <label className="relative min-w-48 flex-1 sm:max-w-sm">
          <span className="sr-only">Search templates</span>
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input type="search" placeholder="Search templates" value={query} className="pl-8"
            onChange={(event) => setQuery(event.target.value)} />
        </label>
        {data && <span className="text-sm text-muted-foreground">{templates.length} templates</span>}
      </div>
      {isLoading && <p role="status" className="p-4 text-muted-foreground">Loading Cosmic templates…</p>}
      {error && (
        <div role="alert" className="flex items-center gap-3 p-4">
          <span>{error.message}</span>
          <Button variant="outline" size="sm" onClick={() => void mutate()}>Retry</Button>
        </div>
      )}
      {data && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Template</TableHead>
              <TableHead>LMS sections</TableHead>
              <TableHead>Status</TableHead>
              <TableHead><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {templates.map((template) => (
              <TableRow key={template.id}>
                <TableCell className="min-w-48 whitespace-normal">
                  <p className="font-medium">{template.name}</p>
                  <p className="text-xs text-muted-foreground">{template.slug}</p>
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{templateStatus(template)}</Badge>
                  <span className="ml-2 text-xs text-muted-foreground">{template.section_count}</span>
                </TableCell>
                <TableCell>{template.active ? "Active" : "Inactive"}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" aria-label={`View template for ${template.name}`}
                    onClick={() => onView(template)}>View template</Button>
                  {canManage && (
                    <Button variant="outline" size="sm" disabled={busy}
                      aria-label={`${template.active ? "Deactivate" : "Activate"} ${template.name}`}
                      onClick={() => onToggle(template)}>{template.active ? "Deactivate" : "Activate"}</Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {templates.length === 0 && (
              <TableRow><TableCell colSpan={4} className="p-4 text-muted-foreground">No matching templates.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      )}
    </div>
  )
}

function RequirementList({ sections }: { sections: TemplateRequirement[] }) {
  return (
    <ul className="space-y-2.5">
      {sections.map((section) => {
        const words = section.min_words && section.max_words ? `${section.min_words}–${section.max_words} words`
          : section.min_words ? `At least ${section.min_words} words`
            : section.max_words ? `Up to ${section.max_words} words` : null
        const metadata = [
          section.submission_type === "group" ? null : section.required ? "Required" : "Optional",
          words, section.file_max_mb ? `Up to ${section.file_max_mb} MB` : null,
        ].filter(Boolean)
        return (
          <li key={section.id} className="space-y-2 rounded-lg border p-3 break-words">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{section.title}</span>
              <Badge variant="outline">{sectionTypes[section.submission_type] ?? section.submission_type}</Badge>
              {section.is_default && <Badge variant="secondary">Default</Badge>}
            </div>
            {metadata.length > 0 && <p className="text-xs text-muted-foreground">{metadata.join(" · ")}</p>}
            {section.instructions && <p className="whitespace-pre-wrap">{section.instructions}</p>}
            {section.help_text && <p className="whitespace-pre-wrap text-muted-foreground">{section.help_text}</p>}
            {section.options && section.options.length > 0 && (
              <ul className="list-disc pl-5">{section.options.map((option) => <li key={option}>{option}</li>)}</ul>
            )}
            {section.example_response && (
              <details>
                <summary className="cursor-pointer text-muted-foreground">Example response</summary>
                <p className="mt-1 whitespace-pre-wrap">{section.example_response}</p>
              </details>
            )}
            {section.children.length > 0 && <RequirementList sections={section.children} />}
          </li>
        )
      })}
    </ul>
  )
}

type DetailsEdit =
  | { mode: "template"; initial: TemplateDetailsFields; draft: TemplateDetailsFields }
  | { mode: "published"; draft: CompetitionOverview }

export function CompetitionTemplateDialog({ template, canManage, onClose, onSaved }: {
  template: CompetitionTemplate
  canManage: boolean
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const { data, error, isLoading, mutate } = useSWR(
    ["competition-template", template.id],
    () => fetchCompetitionTemplate(template.id),
  )
  const [editing, setEditing] = useState<DetailsEdit | null>(null)
  const [tab, setTab] = useState<"sections" | "overview">("sections")
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState("")
  const formId = useId()

  function editTemplate() {
    if (!data) return
    const fields = {
      name: data.name,
      description: data.description ?? "",
      final_deadline: data.final_deadline ?? "",
      compliance_warning: data.compliance_warning ?? "",
      comp_ai_slug: data.comp_ai_slug ?? "",
      downloads_enabled: data.downloads_enabled ?? true,
    }
    setSaveError("")
    setEditing({ mode: "template", initial: fields, draft: fields })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing || busy) return
    setBusy(true)
    setSaveError("")
    try {
      if (editing.mode === "template") {
        const { draft, initial } = editing
        const fields = Object.fromEntries((Object.keys(draft) as (keyof TemplateDetailsFields)[])
          .filter((key) => draft[key] !== initial[key]).map((key) => [key, draft[key]]))
        if (Object.keys(fields).length) await changeCompetitionTemplate(template.id, fields)
      } else {
        await savePublishedCompetitionDetails(template.id, editing.draft)
      }
      toast.success(editing.mode === "template" ? "Competition details saved." : "Details published in Cosmic.")
      setEditing(null)
      await Promise.allSettled([mutate(), onSaved()])
    } catch (failure) {
      setSaveError(failure instanceof Error ? failure.message : "The competition details could not be saved.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogContent showCloseButton={!busy} className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-2xl">
        <DialogHeader className="pr-8">
          <DialogTitle>{editing ? editing.mode === "template" ? "Edit competition details" : "Edit published Details" : data?.name ?? template.name}</DialogTitle>
          <DialogDescription>
            {editing ? (editing.mode === "published" ? "Saving publishes these Details to students in Cosmic." : data?.name)
              : `${templateStatus(template)} · ${(data?.active ?? template.active) ? "Active" : "Inactive"} · ${template.slug}`}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {isLoading && <p role="status" className="text-muted-foreground">Loading template…</p>}
          {error && (
            <div role="alert" className="flex flex-wrap items-center gap-3">
              <span>{error.message}</span>
              <Button variant="outline" size="sm" onClick={() => void mutate()}>Retry</Button>
            </div>
          )}
          {editing && (
            <form id={formId} onSubmit={save}>
              <fieldset disabled={busy} className="min-w-0">
                {editing.mode === "template"
                  ? <TemplateDetailsEditor value={editing.draft} onChange={(draft) => setEditing({ ...editing, draft })} />
                  : <PublishedDetailsEditor value={editing.draft} onChange={(draft) => setEditing({ ...editing, draft })} />}
              </fieldset>
              {saveError && <p role="alert" className="mt-3 text-destructive">{saveError}</p>}
            </form>
          )}
          {data && !editing && (
            <Tabs value={tab} onValueChange={(value) => {
              if (value === "sections" || value === "overview") setTab(value)
            }}>
              <TabsList>
                <TabsTrigger value="sections">Sections</TabsTrigger>
                <TabsTrigger value="overview">Published Details</TabsTrigger>
              </TabsList>
              <TabsContent value="sections" className="space-y-3">
                {data.description && <p className="text-muted-foreground">{data.description}</p>}
                {data.final_deadline && (
                  <p className="text-muted-foreground">Final deadline <time dateTime={data.final_deadline}>{data.final_deadline}</time></p>
                )}
                {data.compliance_warning && <p className="rounded-lg border border-amber-500/40 p-3">{data.compliance_warning}</p>}
                {data.requirements.length > 0 ? <RequirementList sections={data.requirements} />
                  : <p className="text-muted-foreground">No visible sections in this template.</p>}
              </TabsContent>
              <TabsContent value="overview" className="space-y-3">
                {canManage && (
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => {
                    setSaveError("")
                    setEditing({ mode: "published", draft: data.overview ?? {} })
                  }}>Edit published Details</Button>
                )}
                {data.overview_inherited && <p className="text-xs text-muted-foreground">Details are inherited from the root stage. Editing publishes a version for this stage.</p>}
                {data.overview_source_filename && (
                  <p className="break-all text-xs text-muted-foreground">Source guide {data.overview_source_filename}</p>
                )}
                {data.overview ? <CompetitionOverviewContent overview={data.overview} />
                  : <p className="text-muted-foreground">Cosmic has no published Details for this template.</p>}
              </TabsContent>
            </Tabs>
          )}
        </DialogBody>
        <DialogFooter>
          {editing ? (
            <>
              <Button variant="outline" disabled={busy} onClick={() => setEditing(null)}>Back</Button>
              <Button type="submit" form={formId} disabled={busy}>{busy ? "Saving…" : "Save details"}</Button>
            </>
          ) : (
            <>
              <Button variant="outline" disabled={busy} onClick={onClose}>Close</Button>
              {canManage && data && <Button disabled={busy} onClick={editTemplate}>Edit competition details</Button>}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
