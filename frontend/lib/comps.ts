export interface CompetitionListingFields {
  name: string
  description?: string | null
  primary_domain?: string | null
  secondary_domains_raw?: string | null
  cycle?: string | null
  deadline_date?: string | null
  deadline_text?: string | null
  additional_round_text?: string | null
  eligibility_raw?: string | null
  geographic_eligibility_raw?: string | null
  application_restrictions?: string | null
  team_raw?: string | null
  minimum_project_stage?: string | null
  registration_status?: string | null
  registration_text?: string | null
  registration_opens_text?: string | null
  registration_opens_date?: string | null
  registration_deadline_text?: string | null
  registration_deadline_date?: string | null
  submission_type?: string | null
  submission_details?: string | null
  verification_confidence?: string | null
  prestige?: number | null
  selectivity?: number | null
  complexity?: number | null
  time_investment?: number | null
  difficulty?: "EASY" | "MEDIUM" | "HARD" | null
}

export interface ListingDraft extends CompetitionListingFields {
  official_url: string
  region_code?: string | null
}

export interface CompetitionListing {
  id: string
  slug: string
  name: string
  region: string
  region_code: string
  cycle: string | null
  current: boolean
  matched_by: string
  masterlist_index_status: "pending" | "indexed" | null
}

export interface CompetitionListingDetail extends CompetitionListingFields, Omit<CompetitionListing, "matched_by" | "cycle"> {
  official_urls: string[]
  updated_at: string
}

export interface CompetitionTemplate {
  id: string
  slug: string
  comp_ai_slug: string | null
  name: string
  active: boolean
  section_count: number
  default_count: number
}

export interface CompetitionRow {
  key: string
  source_row: number | null
  source: ListingDraft
  listings: CompetitionListing[]
  templates: CompetitionTemplate[]
}

export interface CompetitionTarget {
  createListing?: boolean
  source?: ListingDraft
  listing?: CompetitionListing
  template?: CompetitionTemplate
}

export const sectionTypes = {
  group: "Group",
  rich_text: "Text",
  file: "File",
  link: "Link",
  file_or_link: "File or link",
  select: "Single choice",
  multi_select: "Multiple choice",
} as const

export interface GuideSection {
  req_key: string
  title: string
  parent_key: string | null
  submission_type: keyof typeof sectionTypes
  instructions: string | null
  help_text: string | null
  required: boolean
  min_words: number | null
  max_words: number | null
  file_max_mb: number | null
  options: string[] | null
}

export interface TemplateRequirement extends Omit<GuideSection, "parent_key"> {
  id: string
  is_default: boolean
  example_response?: string | null
  children: TemplateRequirement[]
}

interface OverviewText {
  title: string | null
  text: string | null
}

export interface CompetitionOverview {
  name?: string | null
  tagline?: string | null
  focus?: string | null
  participation?: string | null
  eligibility?: string | null
  officialWebsite?: { label: string; url: string } | null
  stages?: {
    key: string
    name: string
    deadline?: { date: string | null }
    description?: string | null
    includes?: string[]
    deliverables?: { title: string; requirement: string | null; note: string | null }[]
  }[]
  rules?: { label: string; text: string | null }[]
  links?: { label: string; url: string }[]
  roadmap?: { now?: OverviewText | null; afterReview?: OverviewText | null; then?: OverviewText | null } | null
}

export interface CompetitionTemplateDetail {
  id: string
  name: string
  description: string | null
  final_deadline: string | null
  compliance_warning: string | null
  active: boolean
  comp_ai_slug: string | null
  downloads_enabled: boolean
  requirements: TemplateRequirement[]
  overview: CompetitionOverview | null
  overview_source_filename: string | null
  overview_inherited: boolean
}

export type TemplateDetailsFields = {
  name: string
  description: string
  final_deadline: string
  compliance_warning: string
  comp_ai_slug: string
  downloads_enabled: boolean
}

export function templateNeedsSections(template: CompetitionTemplate): boolean {
  return template.section_count === template.default_count
}

export function templateStatus(template: CompetitionTemplate): string {
  if (template.section_count === 0) return "No sections"
  if (templateNeedsSections(template)) return "Default sections"
  if (template.default_count) return "Custom and default sections"
  return "Custom sections"
}

export function isLinked(template: CompetitionTemplate, listing: CompetitionListing): boolean {
  return (template.comp_ai_slug || template.slug) === listing.slug
}

export function websiteHref(value: string): string | undefined {
  try {
    const url = new URL(value)
    if (url.protocol === "https:" || url.protocol === "http:") return url.href
  } catch { /* An empty or invalid URL should not render as a link. */ }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init)
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error ?? `Request failed (${response.status}).`)
  return data as T
}

export function fetchCompetitionMasterlist(): Promise<CompetitionRow[]> {
  return api("/api/comps")
}

export function fetchCompetitionListing(id: string): Promise<CompetitionListingDetail> {
  return api(`/api/comps?listing_id=${encodeURIComponent(id)}`)
}

export function saveCompetitionListing(id: string, updatedAt: string, fields: Partial<CompetitionListingFields> & { official_urls?: string[] }) {
  return api<CompetitionListingDetail>(`/api/comps?listing_id=${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, updated_at: updatedAt }),
  })
}

export function fetchCompetitionTemplates(): Promise<CompetitionTemplate[]> {
  return api("/api/comps?view=templates")
}

export function fetchCompetitionTemplate(id: string): Promise<CompetitionTemplateDetail> {
  return api(`/api/comps?template_id=${encodeURIComponent(id)}`)
}

export function changeCompetitionTemplate(id: string, fields: Partial<TemplateDetailsFields> & { active?: boolean }) {
  return api<{ id: string; active: boolean }>(`/api/comps?template_id=${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  })
}

export function savePublishedCompetitionDetails(id: string, overview: CompetitionOverview) {
  return api(`/api/comps?template_id=${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ overview }),
  })
}

export function competitionAction<T>(
  action: "extract" | "save" | "index",
  body: FormData | { listing_id: string },
): Promise<T> {
  const multipart = body instanceof FormData
  return api(`/api/comps?action=${action}`, {
    method: "POST",
    headers: multipart ? undefined : { "Content-Type": "application/json" },
    body: multipart ? body : JSON.stringify(body),
  })
}
