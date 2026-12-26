"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import { ExternalLink } from "lucide-react"
import useSWR from "swr"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import {
  fetchCompetitionListing, saveCompetitionListing, websiteHref,
  type CompetitionListing, type CompetitionListingDetail, type CompetitionListingFields, type CompetitionRow,
} from "@/lib/comps"

type Field = {
  key: keyof CompetitionListingFields
  label: string
  kind?: "text" | "long" | "date" | "rating" | "difficulty"
}

const groups: { title: string; fields: Field[] }[] = [
  { title: "Overview", fields: [
    { key: "name", label: "Competition name" },
    { key: "cycle", label: "Edition" },
    { key: "description", label: "Description", kind: "long" },
    { key: "primary_domain", label: "Primary domain" },
    { key: "secondary_domains_raw", label: "Secondary domains" },
  ] },
  { title: "Registration and deadlines", fields: [
    { key: "registration_status", label: "Registration status" },
    { key: "registration_opens_date", label: "Registration opens", kind: "date" },
    { key: "registration_opens_text", label: "Opening date as published" },
    { key: "registration_deadline_date", label: "Registration deadline", kind: "date" },
    { key: "registration_deadline_text", label: "Registration deadline as published" },
    { key: "registration_text", label: "Registration details", kind: "long" },
    { key: "deadline_date", label: "Submission deadline", kind: "date" },
    { key: "deadline_text", label: "Submission deadline as published" },
    { key: "additional_round_text", label: "Additional rounds and deadlines", kind: "long" },
  ] },
  { title: "Eligibility and submission", fields: [
    { key: "eligibility_raw", label: "Age and grade eligibility", kind: "long" },
    { key: "geographic_eligibility_raw", label: "Geographic eligibility", kind: "long" },
    { key: "application_restrictions", label: "Application restrictions", kind: "long" },
    { key: "team_raw", label: "Team size and entry mode", kind: "long" },
    { key: "minimum_project_stage", label: "Minimum project stage", kind: "long" },
    { key: "submission_type", label: "Submission type", kind: "long" },
    { key: "submission_details", label: "Required deliverables", kind: "long" },
  ] },
  { title: "Ratings and verification", fields: [
    { key: "prestige", label: "Prestige", kind: "rating" },
    { key: "selectivity", label: "Selectivity", kind: "rating" },
    { key: "complexity", label: "Complexity", kind: "rating" },
    { key: "time_investment", label: "Time investment", kind: "rating" },
    { key: "difficulty", label: "Difficulty", kind: "difficulty" },
    { key: "verification_confidence", label: "Verification confidence" },
  ] },
]
const fields = groups.flatMap(({ fields }) => fields)
const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
const difficultyLabels = { EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" }

function websites(urls: string[]) {
  return urls.flatMap((url) => url.split(/;\s*(?=https?:\/\/)/i)).map((url) => url.trim()).filter(Boolean)
}

function CompetitionFacts({ record, urls }: { record: CompetitionListingFields; urls: string[] }) {
  return (
    <div className="space-y-4">
      {groups.map(({ title, fields }) => {
        const visible = fields.filter(({ key }) => record[key] != null && record[key] !== "")
        const links = title === "Overview" ? websites(urls) : []
        if (!visible.length && !links.length) return null
        return (
          <section key={title} className="space-y-3 rounded-lg border p-4">
            <h3 className="font-semibold">{title}</h3>
            <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
              {visible.map(({ key, label, kind }) => (
                <div key={key} className={kind === "long" ? "sm:col-span-2" : undefined}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-0.5 break-words whitespace-pre-wrap">
                    {kind === "rating" ? `${record[key]} / 5`
                      : kind === "difficulty" ? difficultyLabels[record.difficulty!] ?? record.difficulty
                        : record[key]}
                  </dd>
                </div>
              ))}
              {links.length > 0 && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Official websites</dt>
                  <dd>
                    <ul className="mt-1 space-y-1">
                      {[...new Set(links)].map((link) => {
                        const href = websiteHref(link)
                        return (
                          <li key={link} className="break-all">
                            {href ? <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                              {link} <ExternalLink className="inline size-3" />
                            </a> : link}
                          </li>
                        )
                      })}
                    </ul>
                  </dd>
                </div>
              )}
            </dl>
          </section>
        )
      })}
    </div>
  )
}

function ListingForm({ listing, onSaved, onCancel, onSaving }: {
  listing: CompetitionListingDetail
  onSaved: (item: CompetitionListingDetail) => void
  onCancel: () => void
  onSaving: (saving: boolean) => void
}) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map(({ key }) => [key, String(listing[key] ?? "")])),
  )
  const initialUrls = websites(listing.official_urls).join("\n")
  const [urls, setUrls] = useState(initialUrls)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const changed = fields.filter(({ key }) => (values[key] ?? "") !== String(listing[key] ?? ""))
    const patch: Partial<CompetitionListingFields> & { official_urls?: string[] } = Object.fromEntries(changed.map(({ key, kind }) => {
      const value = values[key]?.trim()
      return [key, value ? kind === "rating" ? Number(value) : value : null]
    }))
    if (urls !== initialUrls) {
      const items = urls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean)
      if (items.some((url) => !websiteHref(url))) {
        setError("Enter one HTTP or HTTPS website per line.")
        return
      }
      patch.official_urls = items
    }
    if (!Object.keys(patch).length) {
      onCancel()
      return
    }
    setSaving(true)
    onSaving(true)
    setError("")
    try {
      const updated = await saveCompetitionListing(listing.id, listing.updated_at, patch)
      onSaved(updated)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the listing.")
    } finally {
      setSaving(false)
      onSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {groups.map(({ title, fields }) => (
        <fieldset key={title} disabled={saving} className="grid min-w-0 gap-3 rounded-lg border px-4 pb-4 pt-2 sm:grid-cols-2">
          <legend className="px-1 font-semibold">{title}</legend>
          {fields.map(({ key, label, kind }) => {
            const value = values[key] ?? ""
            const change = (text: string) => setValues((prior) => ({ ...prior, [key]: text }))
            return (
              <label key={key} className={`grid content-start gap-1.5 ${kind === "long" ? "sm:col-span-2" : ""}`}>
                <span className="font-medium">{label}{kind === "rating" ? " (1–5)" : ""}</span>
                {kind === "long" ? <Textarea value={value} onChange={(event) => change(event.target.value)} />
                  : kind === "difficulty" ? (
                    <select className={selectClass} value={value} onChange={(event) => change(event.target.value)}>
                      <option value="">Unspecified</option>
                      {value && !(value in difficultyLabels) && <option value={value}>{value}</option>}
                      {Object.entries(difficultyLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                  ) : (
                    <Input type={kind === "rating" ? "number" : kind === "date" ? "date" : "text"}
                      required={key === "name"} min={kind === "rating" ? 1 : undefined} max={kind === "rating" ? 5 : undefined}
                      value={value} onChange={(event) => change(event.target.value)} />
                  )}
              </label>
            )
          })}
          {title === "Overview" && (
            <label className="grid gap-1.5 sm:col-span-2">
              <span className="font-medium">Official websites</span>
              <Textarea value={urls} onChange={(event) => setUrls(event.target.value)} />
              <span className="text-xs text-muted-foreground">One URL per line.</span>
            </label>
          )}
        </fieldset>
      ))}
      {error && <p role="alert" className="rounded-md border border-destructive/25 bg-destructive/5 p-3 text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>Discard changes</Button>
        <Button type="submit" disabled={saving || !values.name?.trim()}>{saving ? "Saving…" : "Save listing"}</Button>
      </div>
    </form>
  )
}

function ListingPanel({ listing, canManage, editing, onEdit, onSaving, onSaved }: {
  listing: CompetitionListing
  canManage: boolean
  editing: boolean
  onEdit: (editing: boolean) => void
  onSaving: (saving: boolean) => void
  onSaved: () => void
}) {
  const { data, error, isLoading, mutate } = useSWR(
    ["competition-listing", listing.id], () => fetchCompetitionListing(listing.id),
  )
  // Keep the original revision and values while editing, even if a background refresh arrives.
  const [draftSource, setDraftSource] = useState<CompetitionListingDetail | null>(null)
  return (
    <div className="space-y-4">
      {isLoading && <p role="status" className="text-muted-foreground">Loading Cosmic listing…</p>}
      {error && !editing && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          {error.message}
          <Button type="button" size="sm" variant="outline" onClick={() => void mutate()}>Retry</Button>
        </div>
      )}
      {editing && draftSource ? (
        <ListingForm listing={draftSource} onSaving={onSaving} onCancel={() => { onEdit(false); void mutate() }}
          onSaved={(updated) => {
            void mutate(updated, { revalidate: false })
            onEdit(false)
            onSaved()
            if (updated.masterlist_index_status === "pending") toast.warning("Listing saved. Pinecone sync is pending.")
            else toast.success("Listing saved in Cosmic.")
          }} />
      ) : data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{data.region}</Badge>
              <Badge variant="outline">{data.current ? "Current listing" : "Non-current listing"}</Badge>
              {data.masterlist_index_status === "pending" && <Badge variant="outline">Index pending</Badge>}
            </div>
            {canManage && <Button type="button" variant="outline" size="sm" onClick={() => {
              setDraftSource(data)
              onEdit(true)
            }}>Edit listing</Button>}
          </div>
          <CompetitionFacts record={data} urls={data.official_urls} />
        </>
      )}
    </div>
  )
}

export function CompetitionRecordDialog({ row, canManage, relatedRecords, onClose, onSaved }: {
  row: CompetitionRow
  canManage: boolean
  relatedRecords: ReactNode
  onClose: () => void
  onSaved: () => void
}) {
  const [listingId, setListingId] = useState(row.listings[0]?.id)
  const [tab, setTab] = useState(row.listings.length ? "listing" : "masterlist")
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const listing = row.listings.find(({ id }) => id === listingId)
  const close = () => { if (!saving) onClose() }
  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent showCloseButton={!saving} className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-3xl">
        <DialogHeader className="pr-8">
          <DialogTitle>{row.source.name}</DialogTitle>
          <DialogDescription>{[row.source.cycle, row.source.primary_domain].filter(Boolean).join(" · ") || "Competition details"}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Tabs value={tab} onValueChange={(value) => { if (!editing && typeof value === "string") setTab(value) }}>
            <TabsList className="max-w-full">
              {row.listings.length > 0 && <TabsTrigger value="listing" disabled={editing}>Cosmic listing</TabsTrigger>}
              {row.source_row !== null && <TabsTrigger value="masterlist" disabled={editing}>Masterlist entry</TabsTrigger>}
              <TabsTrigger value="related" disabled={editing}>Linked records</TabsTrigger>
            </TabsList>
            {listing && (
              <TabsContent value="listing" className="space-y-4">
                {row.listings.length > 1 && (
                  <label className="grid gap-1.5">
                    <span className="text-sm font-medium">Cosmic listing</span>
                    <select className={selectClass} value={listing.id} disabled={editing}
                      onChange={(event) => setListingId(event.target.value)}>
                      {row.listings.map((item) => <option value={item.id} key={item.id}>
                        {[item.region, item.name, item.cycle, item.slug].filter(Boolean).join(" · ")}
                      </option>)}
                    </select>
                  </label>
                )}
                <ListingPanel key={listing.id} listing={listing} canManage={canManage}
                  editing={editing} onEdit={setEditing} onSaving={setSaving} onSaved={onSaved} />
              </TabsContent>
            )}
            {row.source_row !== null && (
              <TabsContent value="masterlist">
                <CompetitionFacts record={row.source} urls={[row.source.official_url]} />
              </TabsContent>
            )}
            <TabsContent value="related">{relatedRecords}</TabsContent>
          </Tabs>
        </DialogBody>
        <DialogFooter><Button variant="outline" disabled={saving} onClick={close}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
