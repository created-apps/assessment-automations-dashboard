import type {
  CaseAction,
  CaseStudent,
  CaseSummary,
  GroupCase,
  IntakeStudent,
  Mentor,
  PocOwner,
  ProjectSetup,
  ManualStudentInput,
  ManualStudentPreview,
  ManualStudentRequestStatus,
  QueuedAction,
} from "./types"

/**
 * SERVER ONLY. Never import this from a Client Component.
 *
 * Talks to the assessment-automations backend, which holds the Supabase
 * service key and the Periskope credentials. The bearer token here is what
 * authorises this dashboard to that backend, so it must never be bundled into
 * anything the browser downloads — which is why the browser talks to our own
 * route handlers under /api instead, and they call this.
 */

const BASE = (process.env.BACKEND_API_URL ?? "").replace(/\/+$/, "")
const SECRET = process.env.BACKEND_API_SECRET ?? ""

export class BackendError extends Error {
  status: number
  details: Record<string, unknown>

  constructor(message: string, status: number, details: Record<string, unknown> = {}) {
    super(message)
    this.name = "BackendError"
    this.status = status
    this.details = details
  }
}

export function isConfigured(): boolean {
  return Boolean(BASE && SECRET)
}

async function call<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  if (!isConfigured()) {
    throw new BackendError(
      "BACKEND_API_URL and BACKEND_API_SECRET are not set",
      503,
    )
  }

  let res: Response
  const form = init.body instanceof FormData ? init.body : null
  try {
    res = await fetch(`${BASE}${path}`, {
      method: init.method ?? "GET",
      headers: {
        ...(form ? {} : { "Content-Type": "application/json" }),
        authorization: `Bearer ${SECRET}`,
      },
      body: form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
      // Always live: this data changes as the team works through it.
      cache: "no-store",
    })
  } catch (err) {
    throw new BackendError(
      `Cannot reach the automations backend: ${
        err instanceof Error ? err.message : String(err)
      }`,
      502,
    )
  }

  const text = await res.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { error: text.slice(0, 300) }
  }

  if (!res.ok) {
    const body = (data ?? {}) as Record<string, unknown>
    throw new BackendError(
      typeof body.error === "string" ? body.error : `Backend returned ${res.status}`,
      res.status,
      body,
    )
  }

  return data as T
}

// --- Reads -----------------------------------------------------------------

export function getCompetitionMasterlist(): Promise<unknown> {
  return call("/api/competition-masterlist")
}

export function getCompetitionListing(id: string): Promise<unknown> {
  return call(`/api/competition-masterlist/listings/${encodeURIComponent(id)}`)
}

export function updateCompetitionListing(id: string, body: unknown): Promise<unknown> {
  return call(`/api/competition-masterlist/listings/${encodeURIComponent(id)}`, { method: "PATCH", body })
}

export function getCompetitionTemplates(): Promise<unknown> {
  return call("/api/competition-masterlist/templates")
}

export function getCompetitionTemplate(id: string): Promise<unknown> {
  return call(`/api/competition-masterlist/templates/${encodeURIComponent(id)}`)
}

export function updateCompetitionTemplate(id: string, body: unknown): Promise<unknown> {
  return call(`/api/competition-masterlist/templates/${encodeURIComponent(id)}`, { method: "PATCH", body })
}

export function publishCompetitionOverview(id: string, body: unknown): Promise<unknown> {
  return call(`/api/competition-masterlist/templates/${encodeURIComponent(id)}/overview`, { method: "PUT", body })
}

export function runCompetitionAction(
  action: "extract" | "save" | "index",
  body: unknown,
): Promise<unknown> {
  return call(`/api/competition-masterlist/${action}`, { method: "POST", body })
}

export function listCaseSummaries(): Promise<CaseSummary[]> {
  return call<CaseSummary[]>("/api/cases/summaries")
}

export function getCase(id: string): Promise<GroupCase> {
  return call<GroupCase>(`/api/cases/${encodeURIComponent(id)}`)
}

export function getCaseActions(id: string): Promise<CaseAction[]> {
  return call<CaseAction[]>(`/api/cases/${encodeURIComponent(id)}/actions`)
}

export function getCaseStudents(id: string): Promise<CaseStudent[]> {
  return call<CaseStudent[]>(`/api/cases/${encodeURIComponent(id)}/students`)
}

export function listIntakeStudents(): Promise<IntakeStudent[]> {
  return call<IntakeStudent[]>("/api/intake-students")
}

export interface CreatedIntakeRoster {
  case_registered: boolean
  intake_row_ids: string[]
  primary_intake_row_id: string
  group_request_id: string
  chat_id: string
  group_name: string
  invite_link: string | null
  supabase_group_id: string | null
  warning?: string
}

export function createIntakeRoster(body: {
  intake_row_ids: string[]
  primary_intake_row_id: string
  program_code: "PPP" | "RBP" | "CMP" | "ENC"
  project_name?: string
}): Promise<CreatedIntakeRoster> {
  return call<CreatedIntakeRoster>("/api/intake-rosters", { method: "POST", body })
}

export function previewManualStudent(body: ManualStudentInput & { actor: string }): Promise<ManualStudentPreview> {
  return call<ManualStudentPreview>("/api/manual-students/preview", { method: "POST", body })
}

export function createManualStudent(body: ManualStudentInput & { actor: string }): Promise<ManualStudentRequestStatus> {
  return call<ManualStudentRequestStatus>("/api/manual-students", { method: "POST", body })
}

export function listManualStudents(): Promise<ManualStudentRequestStatus[]> {
  return call<ManualStudentRequestStatus[]>("/api/manual-students")
}

export function retryManualStudent(id: string): Promise<ManualStudentRequestStatus> {
  return call<ManualStudentRequestStatus>(`/api/manual-students/${encodeURIComponent(id)}/retry`, { method: "POST" })
}

export function listMentors(): Promise<Mentor[]> {
  return call<Mentor[]>("/api/mentors")
}

export function listPocOwners(): Promise<PocOwner[]> {
  return call<PocOwner[]>("/api/poc-owners")
}

export function setProgramme(
  caseId: string,
  programCode: "PPP" | "RBP" | "CMP" | "ENC",
): Promise<GroupCase> {
  return call<GroupCase>(`/api/cases/${encodeURIComponent(caseId)}/programme`, {
    method: "PUT",
    body: { program_code: programCode },
  })
}

export function assignPocOwner(
  caseId: string,
  pocOwnerId: string,
  actor: string,
): Promise<{ case: GroupCase; owner: PocOwner; assigned: boolean; invite_warning?: string; membership_warning?: string }> {
  return call(`/api/cases/${encodeURIComponent(caseId)}/poc-owner`, {
    method: "POST",
    body: { poc_owner_id: pocOwnerId, actor },
  })
}

export function assignResearchMentor(
  caseId: string,
  mentor: string,
  variant?: string,
): Promise<{ case: GroupCase; held: boolean; warnings: string[] }> {
  return call(`/api/cases/${encodeURIComponent(caseId)}/research-mentor`, {
    method: "POST",
    body: { mentor, ...(variant ? { variant } : {}) },
  })
}

export interface NewMentorBody {
  name: string
  intro: string
  email?: string
  /** Required: keys the mentor's SYNC account and receives their group invite. */
  phone: string
  /** Named alternative introductions: label -> wording. */
  variants?: Record<string, string>
  actor?: string
}

export function createMentor(body: NewMentorBody): Promise<Mentor> {
  return call<Mentor>("/api/mentors", { method: "POST", body })
}

export interface MentorEditBody {
  intro?: string
  /** null clears the address; omitted leaves it alone. */
  email?: string | null
  phone?: string | null
  /** The whole set, replaced. null removes them all; omitted leaves them. */
  variants?: Record<string, string> | null
  actor?: string
}

/**
 * Change a mentor's introduction, email, phone or named introductions. The
 * name identifies them and is not editable.
 *
 * The email is what the intake sheet matches a group's mentor on, exactly, so
 * this is the only way a mentor becomes nameable from the sheet.
 */
export function updateMentor(
  name: string,
  body: MentorEditBody,
): Promise<Mentor> {
  return call<Mentor>(`/api/mentors/${encodeURIComponent(name)}`, {
    method: "PATCH",
    body,
  })
}

export function getProjectSetup(id: string): Promise<ProjectSetup | null> {
  return call<ProjectSetup | null>(
    `/api/cases/${encodeURIComponent(id)}/project-setup`,
  )
}

export function listCurriculumSubjects(): Promise<{ subjects: string[] }> {
  return call<{ subjects: string[] }>("/api/curriculum-subjects")
}

// --- Actions ---------------------------------------------------------------

export type ActionBody =
  | { kind: "ADD_MENTOR"; mentor: string; variant?: string }
  | { kind: "CS_ASSESSMENT"; deadline: string }
  | { kind: "PROTOTYPING_ASSESSMENT"; deadline: string }
  | { kind: "SCHEDULE_MEETING"; host: string }
  | { kind: "INTRODUCE_SRM"; srm: string }

export interface ActionResult {
  case: GroupCase
  action: CaseAction
  /** True when this key had already run and nothing was sent again. */
  replayed: boolean
}

/** The exact message an action would send, rendered by the same templates. */
export function previewMessage(
  caseId: string,
  body: ActionBody,
): Promise<{ message: string }> {
  return call<{ message: string }>(
    `/api/cases/${encodeURIComponent(caseId)}/preview`,
    { method: "POST", body },
  )
}

export function performAction(
  caseId: string,
  body: ActionBody & { actor?: string; idempotency_key?: string },
): Promise<ActionResult> {
  return call<ActionResult>(
    `/api/cases/${encodeURIComponent(caseId)}/actions`,
    { method: "POST", body },
  )
}

export interface ProjectSetupBody {
  project_title: string
  project_description?: string
  curriculum_subject?: string
  actor?: string
}

/**
 * Save the Stage 5 details and mark the case ready for the project-setup
 * service. Records intent only -- nothing is sent from here.
 */
export function saveProjectSetup(
  caseId: string,
  body: ProjectSetupBody,
): Promise<ProjectSetup> {
  return call<ProjectSetup>(
    `/api/cases/${encodeURIComponent(caseId)}/project-setup`,
    { method: "POST", body },
  )
}

export interface PhoneChangeResult {
  case: GroupCase
  role: "student" | "parent"
  previous_phone: string | null
  phone: string
  /** True when it was already this number, so nothing was written. */
  unchanged: boolean
  /** What became of the group-creation service's `participants` row. */
  participant: { status: string; mode?: string; joined?: boolean }
  /** SYNC is optional and a separate project, so this can fail on its own. */
  sync: { status: string; reason?: string; name?: string }
}

/**
 * Correct the student's or parent's number. The backend's
 * PATCH /api/cases/:id/phone writes `participants` before `group_cases`; see
 * the comment there for why that order matters.
 */
export function changeCasePhone(
  caseId: string,
  body: { role: "student" | "parent"; phone: string; actor?: string },
): Promise<PhoneChangeResult> {
  return call<PhoneChangeResult>(
    `/api/cases/${encodeURIComponent(caseId)}/phone`,
    { method: "PATCH", body },
  )
}

export interface StopResult {
  case: GroupCase
  /** Queued actions cancelled as part of stopping. */
  cancelled: number
  /** True when it was already stopped, so nothing changed. */
  already_stopped: boolean
}

/**
 * Stop every automation for one group, permanently. See the backend's
 * POST /api/cases/:id/stop for exactly what that covers.
 */
export function stopOperations(
  caseId: string,
  body: { actor?: string; reason?: string },
): Promise<StopResult> {
  return call<StopResult>(`/api/cases/${encodeURIComponent(caseId)}/stop`, {
    method: "POST",
    body,
  })
}

export type QueueBody =
  | { kind: "ADD_MENTOR"; mentor: string; variant?: string; actor?: string }
  | { kind: "CS_ASSESSMENT"; deadline_days: number; actor?: string }
  | { kind: "PROTOTYPING_ASSESSMENT"; deadline_days: number; actor?: string }
  | { kind: "SCHEDULE_MEETING"; host: string; actor?: string }
  | { kind: "INTRODUCE_SRM"; srm: string; actor?: string }

export function listQueue(caseId: string): Promise<QueuedAction[]> {
  return call<QueuedAction[]>(`/api/cases/${encodeURIComponent(caseId)}/queue`)
}

export function queueAction(
  caseId: string,
  body: QueueBody,
): Promise<QueuedAction> {
  return call<QueuedAction>(`/api/cases/${encodeURIComponent(caseId)}/queue`, {
    method: "POST",
    body,
  })
}

export function cancelQueued(caseId: string, queuedId: string): Promise<void> {
  return call<void>(
    `/api/cases/${encodeURIComponent(caseId)}/queue/${encodeURIComponent(queuedId)}`,
    { method: "DELETE" },
  )
}
