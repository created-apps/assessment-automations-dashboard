"use client"

import { Fragment, useState } from "react"
import { ChevronDown, ChevronRight, ExternalLink, Plus, Search } from "lucide-react"
import useSWR from "swr"
import { toast } from "sonner"
import { useCanSendActions } from "@/components/auth/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CompetitionDialog } from "./competition-dialog"
import { CompetitionTemplateDialog, CompetitionTemplates } from "./competition-templates"
import {
  competitionAction, fetchCompetitionMasterlist, isLinked, templateNeedsSections, templateStatus, websiteHref,
  type CompetitionListing, type CompetitionRow, type CompetitionTarget, type CompetitionTemplate,
} from "@/lib/comps"

const filters = [
  { value: "all", label: "All competitions" },
  { value: "added", label: "Listing added" },
  { value: "missing", label: "Missing listing" },
  { value: "sections", label: "Needs sections" },
  { value: "pending", label: "Index pending" },
] as const

const PAGE_SIZE = 30
const needsSections = (row: CompetitionRow) =>
  row.templates.length === 0 || row.templates.some(templateNeedsSections)

function ListingStatus({ listings }: { listings: CompetitionListing[] }) {
  if (listings.length === 0) return <Badge variant="outline">Missing</Badge>
  const current = listings.filter((listing) => listing.current).length
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant="secondary">Added</Badge>
      <span className="text-xs text-muted-foreground">
        {listings.length === 1 ? current ? "Active" : "Inactive" : `${current} of ${listings.length} active`}
      </span>
      {listings.some((listing) => listing.masterlist_index_status === "pending") &&
        <Badge variant="outline" className="border-amber-500/40">Index pending</Badge>}
    </div>
  )
}

function TemplateStatus({ row }: { row: CompetitionRow }) {
  if (row.templates.length === 0) return <Badge variant="outline">No template</Badge>
  const labels = [...new Set(row.templates.map(templateStatus))]
  const unlinked = row.listings.length > 0 && !row.templates.some((template) =>
    row.listings.some((listing) => isLinked(template, listing)),
  )
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {labels.map((label) => <Badge key={label} variant={label === "Custom sections" ? "secondary" : "outline"}
        className={label.includes("default") || label === "Default sections" ? "border-amber-500/40" : undefined}>{label}</Badge>)}
      {unlinked && <span className="text-xs text-muted-foreground">Unlinked</span>}
    </div>
  )
}

function CompetitionDetails({ row, canManage, pendingId, onSelect, onViewTemplate, onListingAction }: {
  row: CompetitionRow
  canManage: boolean
  pendingId: string | null
  onSelect: (target: CompetitionTarget) => void
  onViewTemplate: (template: CompetitionTemplate) => void
  onListingAction: (listing: CompetitionListing, action: "current" | "index") => void
}) {
  const website = websiteHref(row.source.official_url)
  return (
    <div className="grid gap-5 p-4 md:grid-cols-2">
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Cosmic listings</h3>
        {row.listings.length === 0 && <p className="text-sm text-muted-foreground">No listing matches this entry.</p>}
        {row.listings.map((listing) => (
          <div key={listing.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2.5">
            <div className="min-w-0">
              <p className="whitespace-normal font-medium">{listing.name}</p>
              <p className="whitespace-normal text-xs text-muted-foreground">
                {[listing.region, listing.cycle, listing.current ? "Active" : "Inactive", listing.matched_by === "Created here"
                  ? listing.matched_by : `Matched by ${listing.matched_by.toLowerCase()}`].filter(Boolean).join(" · ")}
              </p>
            </div>
            {canManage && (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={pendingId !== null}
                  onClick={() => onListingAction(listing, "current")}>
                  {listing.current ? "Deactivate" : "Activate"}
                </Button>
                {listing.masterlist_index_status === "pending" && (
                  <Button type="button" variant="outline" size="sm" disabled={pendingId !== null}
                    onClick={() => onListingAction(listing, "index")}>Retry Pinecone</Button>
                )}
                {!row.templates.some((template) => isLinked(template, listing)) && (
                  <Button type="button" variant="outline" size="sm" onClick={() => onSelect({ listing })}>
                    Add linked LMS template
                  </Button>
                )}
              </div>
            )}
          </div>
        ))}
        {canManage && row.listings.length === 0 && row.templates.length === 0 && (
          <Button type="button" size="sm" onClick={() => onSelect({ createListing: true, source: row.source })}>
            <Plus /> Add competition
          </Button>
        )}
        {website && (
          <a href={website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline">
            Official website <ExternalLink className="size-3" />
          </a>
        )}
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Cosmic LMS templates</h3>
        {row.templates.length === 0 && <p className="text-sm text-muted-foreground">No matching LMS template.</p>}
        {row.templates.map((template) => {
          const linked = row.listings.find((listing) => isLinked(template, listing))
          return (
            <div key={template.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2.5">
              <div className="min-w-0">
                <p className="whitespace-normal font-medium">{template.name}</p>
                <p className="whitespace-normal text-xs text-muted-foreground">
                  {templateStatus(template)} · {template.section_count} sections
                  {linked ? ` · Linked to ${linked.region}` : " · Matched by name"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm"
                  onClick={() => onViewTemplate(template)}>View template</Button>
                {canManage && row.listings.length === 0 && (
                  <Button type="button" variant="outline" size="sm"
                    onClick={() => onSelect({ createListing: true, source: row.source, template })}>Add listing</Button>
                )}
                {canManage && templateNeedsSections(template) && (
                  <Button type="button" variant="outline" size="sm" onClick={() => onSelect({ template })}>
                    {template.section_count ? "Update default sections" : "Add sections"}
                  </Button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function CompetitionsView() {
  const { data, error, isLoading, mutate } = useSWR("competition-masterlist", fetchCompetitionMasterlist)
  const canManage = useCanSendActions()
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<(typeof filters)[number]["value"]>("all")
  const [page, setPage] = useState(0)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [target, setTarget] = useState<CompetitionTarget | null>(null)
  const [template, setTemplate] = useState<CompetitionTemplate | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const rows = data ?? []
  const search = query.trim().toLowerCase()
  const visible = rows.filter((row) => {
    const text = [row.source.name, row.source.cycle, row.source.official_url,
      ...row.listings.map((listing) => listing.name), ...row.templates.map((template) => template.name)]
      .join(" ").toLowerCase()
    if (search && !text.includes(search)) return false
    if (filter === "added") return row.listings.length > 0
    if (filter === "missing") return row.listings.length === 0
    if (filter === "sections") return needsSections(row)
    if (filter === "pending") return row.listings.some((listing) => listing.masterlist_index_status === "pending")
    return true
  })
  const currentPage = Math.min(page, Math.max(0, Math.ceil(visible.length / PAGE_SIZE) - 1))
  const start = currentPage * PAGE_SIZE
  const missing = rows.filter((row) => row.listings.length === 0).length
  const incomplete = rows.filter(needsSections).length

  async function listingAction(listing: CompetitionListing, action: "current" | "index") {
    setPendingId(listing.id)
    try {
      const result = await competitionAction<{ current?: boolean; index_status?: string }>(action, {
        listing_id: listing.id, ...(action === "current" ? { current: !listing.current } : {}),
      })
      if (action === "index" && result.index_status === "pending") {
        toast.error("Pinecone sync is still pending.")
      } else {
        toast.success(action === "index" ? "Competition indexed in Pinecone."
          : result.current ? "Competition activated." : "Competition deactivated.")
      }
      await mutate()
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : "The listing could not be updated.")
    } finally {
      setPendingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-5 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Comps</h1>
          <p className="mt-1 text-sm text-muted-foreground">2026 masterlist and competitions created here</p>
        </div>
        {canManage && <Button onClick={() => setTarget({ createListing: true })}><Plus /> Add competition</Button>}
      </div>
      <Tabs defaultValue="masterlist">
        <TabsList>
          <TabsTrigger value="masterlist">Masterlist</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
        </TabsList>
        <TabsContent value="masterlist" className="space-y-5">
          {data && (
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { label: "Cosmic listing added", count: rows.length - missing, filter: "added" },
                { label: "Missing Cosmic listing", count: missing, filter: "missing" },
                { label: "Needs LMS sections", count: incomplete, filter: "sections" },
              ].map((stat) => (
                <button key={stat.label} type="button" className="rounded-lg border bg-card px-4 py-3 text-left hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
                  onClick={() => { setFilter(stat.filter as typeof filter); setPage(0) }}>
                  <span className="block text-xs text-muted-foreground">{stat.label}</span>
                  <span className="mt-0.5 block text-2xl font-semibold tabular-nums">{stat.count}</span>
                </button>
              ))}
            </div>
          )}
          <div className="overflow-hidden rounded-lg border bg-card">
            <div className="flex flex-wrap gap-3 border-b p-3">
              <label className="relative min-w-48 flex-1 sm:max-w-sm">
                <span className="sr-only">Search competitions</span>
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input type="search" value={query} placeholder="Search competitions" className="pl-8"
                  onChange={(event) => { setQuery(event.target.value); setPage(0) }} />
              </label>
              <select aria-label="Filter competitions" value={filter}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
                onChange={(event) => { setFilter(event.target.value as typeof filter); setPage(0) }}>
                {filters.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            {error && (
              <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <span>{error.message}</span>
                <Button variant="outline" size="sm" onClick={() => void mutate()}>Retry</Button>
              </div>
            )}
            {isLoading && <p role="status" className="p-4 text-sm text-muted-foreground">Loading Cosmic competitions…</p>}
            {data && (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[48%]">Competition</TableHead>
                      <TableHead>Cosmic listing</TableHead>
                      <TableHead>LMS sections</TableHead>
                      <TableHead><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.slice(start, start + PAGE_SIZE).map((row) => (
                      <Fragment key={row.key}>
                        <TableRow>
                          <TableCell className="min-w-48 whitespace-normal">
                            <p className="font-medium">{row.source.name}</p>
                            {row.source.cycle && <p className="mt-0.5 text-xs text-muted-foreground">{row.source.cycle}</p>}
                          </TableCell>
                          <TableCell><ListingStatus listings={row.listings} /></TableCell>
                          <TableCell><TemplateStatus row={row} /></TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="sm" aria-expanded={expanded === row.key}
                              aria-controls={`competition-details-${row.key}`}
                              aria-label={`${expanded === row.key ? "Close" : "View"} details for ${row.source.name}`}
                              onClick={() => setExpanded(expanded === row.key ? null : row.key)}>
                              Details {expanded === row.key ? <ChevronDown /> : <ChevronRight />}
                            </Button>
                          </TableCell>
                        </TableRow>
                        {expanded === row.key && (
                          <TableRow id={`competition-details-${row.key}`} className="bg-muted/25">
                            <TableCell colSpan={4} className="whitespace-normal p-0">
                              <CompetitionDetails row={row} canManage={canManage} pendingId={pendingId}
                                onSelect={setTarget} onViewTemplate={setTemplate}
                                onListingAction={(listing, action) => void listingAction(listing, action)} />
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    ))}
                    {visible.length === 0 && <TableRow><TableCell colSpan={4} className="p-5 text-muted-foreground">No competitions match this filter.</TableCell></TableRow>}
                  </TableBody>
                </Table>
                {visible.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-sm">
                    <span className="text-muted-foreground">{start + 1}–{Math.min(start + PAGE_SIZE, visible.length)} of {visible.length}</span>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
                      <Button variant="outline" size="sm" disabled={start + PAGE_SIZE >= visible.length} onClick={() => setPage(currentPage + 1)}>Next</Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </TabsContent>
        <TabsContent value="templates">
          <CompetitionTemplates onView={setTemplate} />
        </TabsContent>
      </Tabs>
      {template && <CompetitionTemplateDialog template={template} onClose={() => setTemplate(null)} />}
      {target && (
        <CompetitionDialog target={target} onClose={() => setTarget(null)} onSaved={(message, indexPending) => {
          setTarget(null)
          if (indexPending) toast.warning(`${message} Pinecone sync is pending. Retry from listing details.`)
          else toast.success(message)
          void mutate()
        }} />
      )}
    </div>
  )
}
