import type {
  CaseAction,
  CaseSummary,
  CaseStudent,
  GroupCase,
  IntakeStudent,
  MeetingHost,
  Srm,
  Mentor,
  PocOwner,
  ProjectSetup,
  QueuedAction,
  ManualStudentInput,
  ManualStudentPreview,
  ManualStudentRequestStatus,
} from "./types"

/**
 * The browser's data layer.
 *
 * Everything here calls this app's own routes under /api, which authenticate
 * the session and then talk to the automations backend. The backend's URL and
 * token stay on the server — nothing in this file knows them.
 *
 * Function signatures are unchanged from the mock implementation these
 * replaced, so the components calling them did not need to change.
 */

interface ErrorBody {
  error?: string
  suggestions?: string[]
  available?: string[]
}

/** An error carrying whatever the server offered to help the user recover. */
export class ApiError extends Error {
  status: number
  suggestions?: string[]

  constructor(message: string, status: number, suggestions?: string[]) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.suggestions = suggestions
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  })

  const text = await res.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }

  if (!res.ok) {
    const body = (data ?? {}) as ErrorBody
    const hints = body.suggestions ?? body.available
    throw new ApiError(
      body.error ?? `Request failed (${res.status})`,
      res.status,
      hints,
    )
  }

  return data as T
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export function listCaseSummaries(): Promise<CaseSummary[]> {
  return request<CaseSummary[]>("/api/cases")
}

/** Kept for parity with the previous data layer; the list view uses summaries. */
export function listCases(): Promise<GroupCase[]> {
  return request<GroupCase[]>("/api/cases")
}

export async function getCase(id: string): Promise<GroupCase | null> {
  try {
    return await request<GroupCase>(`/api/cases/${encodeURIComponent(id)}`)
  } catch (err) {
    // A missing group is an empty state, not an error the page should throw on.
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export function getCaseActions(caseId: string): Promise<CaseAction[]> {
  return request<CaseAction[]>(
    `/api/cases/${encodeURIComponent(caseId)}/actions`,
  )
}

export function getCaseStudents(caseId: string): Promise<CaseStudent[]> {
  return request<CaseStudent[]>(`/api/cases/${encodeURIComponent(caseId)}/students`)
}

export function listIntakeStudents(): Promise<IntakeStudent[]> {
  return request<IntakeStudent[]>("/api/intake-students")
}

export function createIntakeRoster(body: {
  intake_row_ids: string[]
  primary_intake_row_id: string
  program_code: "PPP" | "RBP" | "CMP" | "ENC"
  project_name?: string
}): Promise<{
  case_registered: boolean
  chat_id: string
  group_name: string
  warning?: string
}> {
  return request("/api/intake-rosters", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export function previewManualStudent(body: ManualStudentInput): Promise<ManualStudentPreview> {
  return request<ManualStudentPreview>("/api/manual-students/preview", { method: "POST", body: JSON.stringify(body) })
}

export function createManualStudent(body: ManualStudentInput): Promise<ManualStudentRequestStatus> {
  return request<ManualStudentRequestStatus>("/api/manual-students", { method: "POST", body: JSON.stringify(body) })
}

export function listManualStudents(): Promise<ManualStudentRequestStatus[]> {
  return request<ManualStudentRequestStatus[]>("/api/manual-students")
}

export function retryManualStudent(id: string): Promise<ManualStudentRequestStatus> {
  return request<ManualStudentRequestStatus>(`/api/manual-students/${encodeURIComponent(id)}/retry`, { method: "POST" })
}

export function listMentors(): Promise<Mentor[]> {
  return request<Mentor[]>("/api/mentors")
}

export function listPocOwners(): Promise<PocOwner[]> {
  return request<PocOwner[]>("/api/poc-owners")
}

export function setProgramme(
  caseId: string,
  programCode: "PPP" | "RBP" | "CMP" | "ENC",
): Promise<GroupCase> {
  return request<GroupCase>(`/api/cases/${encodeURIComponent(caseId)}/programme`, {
    method: "PUT",
    body: JSON.stringify({ program_code: programCode }),
  })
}

export function assignPocOwner(caseId: string, pocOwnerId: string): Promise<{
  case: GroupCase
  owner: PocOwner
  assigned: boolean
  invite_warning?: string
  membership_warning?: string
}> {
  return request(`/api/cases/${encodeURIComponent(caseId)}/poc-owner`, {
    method: "POST",
    body: JSON.stringify({ poc_owner_id: pocOwnerId }),
  })
}

export function assignResearchMentor(
  caseId: string,
  mentor: string,
  variant?: string,
): Promise<{ case: GroupCase; held: boolean; warnings: string[] }> {
  return request(`/api/cases/${encodeURIComponent(caseId)}/research-mentor`, {
    method: "POST",
    body: JSON.stringify({ mentor, ...(variant ? { variant } : {}) }),
  })
}

/** Add a mentor to the directory. Admin-only (enforced server-side). */
export function createMentor(body: {
  name: string
  intro: string
  email?: string
  phone?: string
  /** Named alternative introductions: label -> wording. */
  variants?: Record<string, string>
}): Promise<Mentor> {
  return request<Mentor>("/api/mentors", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export interface MentorEdit {
  intro?: string
  /** null clears the address; omitted leaves it alone. */
  email?: string | null
  phone?: string | null
  /**
   * The whole set of named introductions, replaced. null removes them all,
   * leaving the default `intro`; omitted leaves them alone.
   */
  variants?: Record<string, string> | null
}

/**
 * Change a mentor's introduction, email, phone or named introductions.
 * Admin-only (enforced server-side). Send only the fields being changed.
 */
export function updateMentor(name: string, body: MentorEdit): Promise<Mentor> {
  return request<Mentor>(`/api/mentors/${encodeURIComponent(name)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  })
}

export function getProjectSetup(caseId: string): Promise<ProjectSetup | null> {
  return request<ProjectSetup | null>(
    `/api/cases/${encodeURIComponent(caseId)}/project-setup`,
  )
}

export async function listCurriculumSubjects(): Promise<string[]> {
  const { subjects } = await request<{ subjects: string[] }>(
    "/api/curriculum-subjects",
  )
  return subjects
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

interface ActionResult {
  case: GroupCase
  action: CaseAction
  replayed: boolean
}

/**
 * A key identifying this instruction, so the same one can't be sent twice.
 *
 * Derived from what is being sent rather than generated fresh, because the
 * failure worth preventing is a person clicking Send again after a request
 * appeared to hang — a random key per click would let that through and a
 * family would get the message twice. The ten-minute bucket keeps it stable
 * across those retries while still allowing a deliberate re-send later.
 */
function idempotencyKey(caseId: string, parts: (string | undefined)[]): string {
  const bucket = Math.floor(Date.now() / (10 * 60 * 1000))
  return [caseId, ...parts.filter(Boolean), bucket].join("|")
}

function send(
  caseId: string,
  body: Record<string, unknown>,
): Promise<ActionResult> {
  return request<ActionResult>(
    `/api/cases/${encodeURIComponent(caseId)}/actions`,
    { method: "POST", body: JSON.stringify(body) },
  )
}

/**
 * `actor` is accepted so existing callers keep working, but it is ignored:
 * the server takes the actor from the session, so a client cannot send a
 * message under another person's name.
 */
export function sendCsAssessment(
  caseId: string,
  deadlineIso: string,
  _actor?: string,
): Promise<ActionResult> {
  return send(caseId, {
    kind: "CS_ASSESSMENT",
    deadline: deadlineIso,
    idempotency_key: idempotencyKey(caseId, ["CS_ASSESSMENT", deadlineIso]),
  })
}

export function sendPrototypingAssessment(
  caseId: string,
  deadlineIso: string,
  _actor?: string,
): Promise<ActionResult> {
  return send(caseId, {
    kind: "PROTOTYPING_ASSESSMENT",
    deadline: deadlineIso,
    idempotency_key: idempotencyKey(caseId, [
      "PROTOTYPING_ASSESSMENT",
      deadlineIso,
    ]),
  })
}

export function scheduleMeeting(
  caseId: string,
  host: MeetingHost,
  _actor?: string,
): Promise<ActionResult> {
  return send(caseId, {
    kind: "SCHEDULE_MEETING",
    host,
    idempotency_key: idempotencyKey(caseId, ["SCHEDULE_MEETING", host]),
  })
}

export function introduceSrm(
  caseId: string,
  srm: Srm,
  _actor?: string,
): Promise<ActionResult> {
  return send(caseId, {
    kind: "INTRODUCE_SRM",
    srm,
    idempotency_key: idempotencyKey(caseId, ["INTRODUCE_SRM", srm]),
  })
}

export function addMentor(
  caseId: string,
  mentorName: string,
  variant?: string,
  _actor?: string,
): Promise<ActionResult> {
  return send(caseId, {
    kind: "ADD_MENTOR",
    mentor: mentorName,
    ...(variant ? { variant } : {}),
    idempotency_key: idempotencyKey(caseId, ["ADD_MENTOR", mentorName, variant]),
  })
}

/**
 * Save the Stage 5 project details and mark the case ready for the
 * project-setup service. Unlike the sends above, this records intent only --
 * the setup cron does the WhatsApp/Drive/SYNC work. Actor comes from the
 * session server-side, so none is passed here.
 */
export function saveProjectSetup(
  caseId: string,
  body: {
    project_title: string
    project_description?: string
    curriculum_subject?: string
  },
): Promise<ProjectSetup> {
  return request<ProjectSetup>(
    `/api/cases/${encodeURIComponent(caseId)}/project-setup`,
    { method: "POST", body: JSON.stringify(body) },
  )
}

export interface PhoneChangeResult {
  case: GroupCase
  role: "student" | "parent"
  previous_phone: string | null
  phone: string
  unchanged: boolean
  /**
   * What became of the row the group-creation service is waiting on:
   * `updated` moved it, `already_joined` / `target_exists` / `not_tracked` /
   * `no_group_request` / `no_previous_number` all left it alone, each for a
   * reason worth telling the person who asked.
   */
  participant: { status: string; mode?: string; joined?: boolean }
  sync: { status: string; reason?: string; name?: string }
}

/**
 * Correct the student's or parent's phone number. Admin-only (enforced
 * server-side). Nothing is sent and the WhatsApp group is not touched — see
 * the backend route for what this does and does not change.
 */
export function changePhone(
  caseId: string,
  role: "student" | "parent",
  phone: string,
): Promise<PhoneChangeResult> {
  return request<PhoneChangeResult>(
    `/api/cases/${encodeURIComponent(caseId)}/phone`,
    { method: "PATCH", body: JSON.stringify({ role, phone }) },
  )
}

export interface StopResult {
  case: GroupCase
  cancelled: number
  already_stopped: boolean
}

/**
 * Stop every automation for one project, permanently.
 *
 * No idempotency key: the server keys on the case already being stopped, so a
 * double-click reports the first stop rather than overwriting it.
 */
export function stopOperations(
  caseId: string,
  reason?: string,
): Promise<StopResult> {
  return request<StopResult>(`/api/cases/${encodeURIComponent(caseId)}/stop`, {
    method: "POST",
    body: JSON.stringify(reason ? { reason } : {}),
  })
}

// ---------------------------------------------------------------------------
// Queued actions
//
// A case that nobody has joined yet can have its follow-up lined up in
// advance. The dashboard uses these instead of the send-now calls while the
// case is AWAITING_JOIN; the runner sends them, in order, once the welcome has
// fired. Assessments carry a number of DAYS rather than a date, so a queue
// that waits on a family still sends a deadline that is that far away.
// ---------------------------------------------------------------------------

export type QueueBody =
  | { kind: "ADD_MENTOR"; mentor: string; variant?: string }
  | { kind: "CS_ASSESSMENT"; deadline_days: number }
  | { kind: "PROTOTYPING_ASSESSMENT"; deadline_days: number }
  | { kind: "SCHEDULE_MEETING"; host: string }
  | { kind: "INTRODUCE_SRM"; srm: string }

export function getQueue(caseId: string): Promise<QueuedAction[]> {
  return request<QueuedAction[]>(`/api/cases/${encodeURIComponent(caseId)}/queue`)
}

export function queueAction(
  caseId: string,
  body: QueueBody,
): Promise<QueuedAction> {
  return request<QueuedAction>(`/api/cases/${encodeURIComponent(caseId)}/queue`, {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export function cancelQueuedAction(
  caseId: string,
  queuedId: string,
): Promise<void> {
  return request<void>(
    `/api/cases/${encodeURIComponent(caseId)}/queue/${encodeURIComponent(queuedId)}`,
    { method: "DELETE" },
  )
}
