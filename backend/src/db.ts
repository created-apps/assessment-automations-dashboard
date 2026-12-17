import { config } from './config';

/**
 * Storage for this service, over the Supabase REST API.
 *
 * The tables live in the group-creation service's database (see
 * sql/001_init.sql) and are reached with the service key, which bypasses row
 * level security. Rows come back in snake_case; everything above this module
 * works in camelCase with real Date objects, so the mapping happens here and
 * nowhere else.
 */

export class DbError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details: unknown) {
    super(message);
    this.name = 'DbError';
    this.status = status;
    this.details = details;
  }
}

async function call<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  pathname: string,
  init: { body?: unknown; prefer?: string } = {}
): Promise<T> {
  const res = await fetch(`${config.supabase.url}/rest/v1${pathname}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      apikey: config.supabase.serviceKey,
      authorization: `Bearer ${config.supabase.serviceKey}`,
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    throw new DbError(
      `Supabase ${method} ${pathname.split('?')[0]} returned ${res.status}: ${text.slice(0, 500)}`,
      res.status,
      data
    );
  }

  return data as T;
}

/**
 * AWAITING_JOIN is where a case starts now: the WhatsApp group exists and the
 * dashboard shows the project, but the family hasn't joined, so there is no
 * Slack thread yet. Handover moves it to NEW.
 */
export type CaseStage =
  | 'AWAITING_JOIN'
  | 'NEW'
  | 'IN_PROGRESS'
  /** Mentor picked and invited, but not in the group yet -- intro is held. */
  | 'AWAITING_MENTOR_JOIN'
  | 'MENTOR_ASSIGNED'
  | 'ABANDONED';

export type ActionKind =
  | 'ADD_MENTOR'
  | 'CS_ASSESSMENT'
  | 'PROTOTYPING_ASSESSMENT'
  | 'SCHEDULE_MEETING'
  | 'INTRODUCE_SRM';

export type ActionStatus = 'PENDING' | 'OK' | 'FAILED';
export type ProgramCode = 'PPP' | 'RBP' | 'CMP' | 'ENC';

export interface GroupCase {
  id: string;
  chatId: string;
  groupName: string;
  studentName: string;
  studentPhone: string | null;
  studentEmail: string | null;
  parentName: string | null;
  parentPhone: string | null;
  parentEmail: string | null;
  projectName: string | null;
  programCode: ProgramCode | null;
  /** Specific ENC label retained in the intake payload; code remains ENC. */
  programLabel: string | null;
  /** Cosmic poc_owners.id. First assignment wins and is immutable. */
  pocOwnerId: string | null;
  source: string | null;
  sheetRow: number | null;
  groupRequestId: string | null;
  supabaseGroupId: string | null;
  inviteLink: string | null;
  payload: unknown;
  stage: CaseStage;
  mentorName: string | null;
  mentorRequestedName: string | null;
  mentorIntroSentAt: Date | null;
  /** The mentor's SYNC users.id, stamped at introduction. */
  mentorSyncUserId: string | null;
  researchMentorName: string | null;
  researchMentorSyncUserId: string | null;
  researchMentorIntroSentAt: Date | null;
  pendingResearchMentorName: string | null;
  pendingResearchMentorVariant: string | null;
  pendingResearchMentorSince: Date | null;
  researchMentorJoinedAt: Date | null;
  previousResearchMentorSyncUserId: string | null;
  /** The assignment being held until the mentor joins; null once delivered. */
  pendingMentorName: string | null;
  pendingMentorVariant: string | null;
  pendingMentorSince: Date | null;
  /** First time the mentor was seen in the group's member list. */
  mentorJoinedAt: Date | null;
  /** Set when SYNC has a meeting for this group -- ends the first-class chase. */
  firstClassConfirmedAt: Date | null;
  firstClassConfirmedReason: string | null;
  firstClassFirstPromptedAt: Date | null;
  firstClassPromptedAt: Date | null;
  firstClassPromptCount: number;
  firstClassEscalatedAt: Date | null;
  /**
   * What the sheet's mentor columns last said that could not be resolved, and
   * when that was reported in Slack. Null once a row resolves. See
   * sql/011_mentor_alert.sql.
   */
  mentorAlertKey: string | null;
  mentorAlertAt: Date | null;
  /**
   * Set when someone stopped this case from the dashboard. While it is set,
   * every automation leaves the case alone and no action can be sent.
   */
  operationsStoppedAt: Date | null;
  operationsStoppedBy: string | null;
  operationsStoppedReason: string | null;
  /** Null until handover opens the thread (see AWAITING_JOIN). */
  slackChannel: string | null;
  slackThreadTs: string | null;
  lastNudgedAt: Date | null;
  nudgeCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CaseAction {
  id: string;
  caseId: string;
  kind: ActionKind;
  command: string;
  slackUser: string | null;
  slackTs: string | null;
  /** Which signed-in dashboard user triggered this. */
  actor: string | null;
  idempotencyKey: string | null;
  detail: unknown;
  status: ActionStatus;
  error: string | null;
  createdAt: Date;
}

export interface CaseStudent {
  id: string;
  caseId: string;
  intakeRowId: string | null;
  studentName: string;
  studentPhone: string | null;
  studentEmail: string | null;
  parentName: string | null;
  parentPhone: string | null;
  parentEmail: string | null;
  isPrimary: boolean;
  status: 'ACTIVE' | 'REMOVED';
  addedAt: Date;
}

interface CaseStudentRow {
  id: string;
  case_id: string;
  intake_row_id: string | null;
  student_name: string;
  student_phone: string | null;
  student_email: string | null;
  parent_name: string | null;
  parent_phone: string | null;
  parent_email: string | null;
  is_primary: boolean;
  status: 'ACTIVE' | 'REMOVED';
  added_at: string;
}

export interface IntakeStudent {
  id: string;
  sheetId: string;
  sheetTab: string;
  rowNumber: number;
  studentName: string;
  studentEmail: string | null;
  studentPhone: string;
  parentName: string | null;
  parentEmail: string | null;
  parentPhone: string | null;
  projectName: string | null;
  programCode: ProgramCode | null;
  programLabel: string | null;
  createdAt: Date;
}

interface IntakeStudentRow {
  id: string;
  sheet_id: string;
  sheet_tab: string;
  row_number: number;
  student_name: string;
  student_email: string | null;
  student_phone: string;
  parent_name: string | null;
  parent_email: string | null;
  parent_phone: string | null;
  project_name: string | null;
  program_code: ProgramCode | null;
  raw: unknown;
  created_at: string;
}

function toCaseStudent(row: CaseStudentRow): CaseStudent {
  return {
    id: row.id,
    caseId: row.case_id,
    intakeRowId: row.intake_row_id,
    studentName: row.student_name,
    studentPhone: row.student_phone,
    studentEmail: row.student_email,
    parentName: row.parent_name,
    parentPhone: row.parent_phone,
    parentEmail: row.parent_email,
    isPrimary: row.is_primary,
    status: row.status,
    addedAt: new Date(row.added_at),
  };
}

interface GroupCaseRow {
  id: string;
  chat_id: string;
  group_name: string;
  student_name: string;
  student_phone: string | null;
  student_email: string | null;
  parent_name: string | null;
  parent_phone: string | null;
  parent_email: string | null;
  project_name: string | null;
  program_code: ProgramCode | null;
  poc_owner_id: string | null;
  source: string | null;
  sheet_row: number | null;
  group_request_id: string | null;
  supabase_group_id: string | null;
  invite_link: string | null;
  payload: unknown;
  stage: CaseStage;
  mentor_name: string | null;
  mentor_requested_name: string | null;
  mentor_intro_sent_at: string | null;
  mentor_sync_user_id: string | null;
  research_mentor_name: string | null;
  research_mentor_sync_user_id: string | null;
  research_mentor_intro_sent_at: string | null;
  pending_research_mentor_name: string | null;
  pending_research_mentor_variant: string | null;
  pending_research_mentor_since: string | null;
  research_mentor_joined_at: string | null;
  previous_research_mentor_sync_user_id: string | null;
  pending_mentor_name: string | null;
  pending_mentor_variant: string | null;
  pending_mentor_since: string | null;
  mentor_joined_at: string | null;
  first_class_confirmed_at: string | null;
  first_class_confirmed_reason: string | null;
  first_class_first_prompted_at: string | null;
  first_class_prompted_at: string | null;
  first_class_prompt_count: number;
  first_class_escalated_at: string | null;
  mentor_alert_key: string | null;
  mentor_alert_at: string | null;
  operations_stopped_at: string | null;
  operations_stopped_by: string | null;
  operations_stopped_reason: string | null;
  slack_channel: string | null;
  slack_thread_ts: string | null;
  last_nudged_at: string | null;
  nudge_count: number;
  created_at: string;
  updated_at: string;
}

interface CaseActionRow {
  id: string;
  case_id: string;
  kind: ActionKind;
  command: string;
  slack_user: string | null;
  slack_ts: string | null;
  actor: string | null;
  idempotency_key: string | null;
  detail: unknown;
  status: ActionStatus;
  error: string | null;
  created_at: string;
}

/**
 * A timestamp column into a Date.
 *
 * Undefined is treated as null, not as `new Date(undefined)`: a column added by
 * a migration that hasn't been run yet comes back absent rather than null, and
 * an Invalid Date would propagate silently into comparisons.
 */
const date = (value: string | null | undefined): Date | null =>
  value === null || value === undefined ? null : new Date(value);

function toCase(row: GroupCaseRow): GroupCase {
  const payload = row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload)
    ? row.payload as Record<string, unknown>
    : {};
  return {
    id: row.id,
    chatId: row.chat_id,
    groupName: row.group_name,
    studentName: row.student_name,
    studentPhone: row.student_phone,
    studentEmail: row.student_email,
    parentName: row.parent_name,
    parentPhone: row.parent_phone,
    parentEmail: row.parent_email,
    projectName: row.project_name,
    programCode: row.program_code ?? null,
    programLabel:
      typeof payload.program_label === 'string' && payload.program_label.trim()
        ? payload.program_label.trim()
        : row.program_code ?? null,
    pocOwnerId: row.poc_owner_id ?? null,
    source: row.source,
    sheetRow: row.sheet_row,
    groupRequestId: row.group_request_id,
    supabaseGroupId: row.supabase_group_id,
    inviteLink: row.invite_link,
    payload: row.payload,
    stage: row.stage,
    mentorName: row.mentor_name,
    mentorRequestedName: row.mentor_requested_name,
    mentorIntroSentAt: date(row.mentor_intro_sent_at),
    mentorSyncUserId: row.mentor_sync_user_id,
    researchMentorName: row.research_mentor_name ?? null,
    researchMentorSyncUserId: row.research_mentor_sync_user_id ?? null,
    researchMentorIntroSentAt: date(row.research_mentor_intro_sent_at),
    pendingResearchMentorName: row.pending_research_mentor_name ?? null,
    pendingResearchMentorVariant: row.pending_research_mentor_variant ?? null,
    pendingResearchMentorSince: date(row.pending_research_mentor_since),
    researchMentorJoinedAt: date(row.research_mentor_joined_at),
    previousResearchMentorSyncUserId: row.previous_research_mentor_sync_user_id ?? null,
    pendingMentorName: row.pending_mentor_name,
    pendingMentorVariant: row.pending_mentor_variant,
    pendingMentorSince: date(row.pending_mentor_since),
    mentorJoinedAt: date(row.mentor_joined_at),
    firstClassConfirmedAt: date(row.first_class_confirmed_at),
    firstClassConfirmedReason: row.first_class_confirmed_reason,
    firstClassFirstPromptedAt: date(row.first_class_first_prompted_at),
    firstClassPromptedAt: date(row.first_class_prompted_at),
    firstClassPromptCount: row.first_class_prompt_count ?? 0,
    firstClassEscalatedAt: date(row.first_class_escalated_at),
    mentorAlertKey: row.mentor_alert_key ?? null,
    mentorAlertAt: date(row.mentor_alert_at),
    operationsStoppedAt: date(row.operations_stopped_at),
    operationsStoppedBy: row.operations_stopped_by ?? null,
    operationsStoppedReason: row.operations_stopped_reason ?? null,
    slackChannel: row.slack_channel,
    slackThreadTs: row.slack_thread_ts,
    lastNudgedAt: date(row.last_nudged_at),
    nudgeCount: row.nudge_count,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

function toAction(row: CaseActionRow): CaseAction {
  return {
    id: row.id,
    caseId: row.case_id,
    kind: row.kind,
    command: row.command,
    slackUser: row.slack_user,
    slackTs: row.slack_ts,
    actor: row.actor,
    idempotencyKey: row.idempotency_key,
    detail: row.detail,
    status: row.status,
    error: row.error,
    createdAt: new Date(row.created_at),
  };
}

const CASE_COLUMNS = '*';

/**
 * The kill switch, as a PostgREST filter.
 *
 * Every query that feeds an automation its working set carries this, so a
 * stopped case is never even fetched. It is deliberately not applied to the
 * single-case reads (findCaseById and friends) or to listCases: the dashboard
 * still has to show a stopped case, and a job that has already been handed one
 * checks `operationsStoppedAt` itself.
 */
const LIVE_ONLY = ['operations_stopped_at', 'is.null'] as const;

export async function findCaseByChatId(
  chatId: string
): Promise<GroupCase | null> {
  const params = new URLSearchParams({
    select: CASE_COLUMNS,
    chat_id: `eq.${chatId}`,
    limit: '1',
  });
  const rows = await call<GroupCaseRow[]>('GET', `/group_cases?${params}`);
  return rows[0] ? toCase(rows[0]) : null;
}

export async function findCaseByThreadTs(
  threadTs: string
): Promise<GroupCase | null> {
  const params = new URLSearchParams({
    select: CASE_COLUMNS,
    slack_thread_ts: `eq.${threadTs}`,
    limit: '1',
  });
  const rows = await call<GroupCaseRow[]>('GET', `/group_cases?${params}`);
  return rows[0] ? toCase(rows[0]) : null;
}

export async function listCasesByStage(stage: CaseStage): Promise<GroupCase[]> {
  const params = new URLSearchParams({
    select: CASE_COLUMNS,
    stage: `eq.${stage}`,
    [LIVE_ONLY[0]]: LIVE_ONLY[1],
    order: 'created_at.asc',
  });
  const rows = await call<GroupCaseRow[]>('GET', `/group_cases?${params}`);
  return rows.map(toCase);
}

/**
 * Cases whose mentor introduction is written but not yet sent, oldest first.
 *
 * The five-minute job's working set. Filtered on the parked assignment rather
 * than on the stage, so an introduction can never be stranded by a case that
 * moved stage some other way.
 */
export async function listCasesAwaitingMentorJoin(): Promise<GroupCase[]> {
  const params = new URLSearchParams({
    select: CASE_COLUMNS,
    pending_mentor_name: 'not.is.null',
    [LIVE_ONLY[0]]: LIVE_ONLY[1],
    order: 'pending_mentor_since.asc',
  });
  const rows = await call<GroupCaseRow[]>('GET', `/group_cases?${params}`);
  return rows.map(toCase);
}

export async function listCasesAwaitingResearchMentorJoin(): Promise<GroupCase[]> {
  const params = new URLSearchParams({
    select: CASE_COLUMNS,
    pending_research_mentor_name: 'not.is.null',
    [LIVE_ONLY[0]]: LIVE_ONLY[1],
    order: 'pending_research_mentor_since.asc',
  });
  const rows = await call<GroupCaseRow[]>('GET', `/group_cases?${params}`);
  return rows.map(toCase);
}

/**
 * Cases whose family should be asked when they want their first class: the
 * introduction has landed and no meeting has been found on SYNC yet.
 *
 * A case with no supabase_group_id cannot be looked up on SYNC at all, so it
 * is excluded here rather than fetched and discarded every morning.
 */
export async function listCasesAwaitingFirstClass(): Promise<GroupCase[]> {
  const params = new URLSearchParams({
    select: CASE_COLUMNS,
    stage: 'eq.MENTOR_ASSIGNED',
    first_class_confirmed_at: 'is.null',
    supabase_group_id: 'not.is.null',
    [LIVE_ONLY[0]]: LIVE_ONLY[1],
    order: 'created_at.asc',
  });
  const rows = await call<GroupCaseRow[]>('GET', `/group_cases?${params}`);
  return rows.map(toCase);
}

/** Every case, newest first -- the dashboard's list view. */
export async function listCases(): Promise<GroupCase[]> {
  const params = new URLSearchParams({
    select: CASE_COLUMNS,
    order: 'created_at.desc',
  });
  const rows = await call<GroupCaseRow[]>('GET', `/group_cases?${params}`);
  return rows.map(toCase);
}

export async function findCaseById(id: string): Promise<GroupCase | null> {
  const params = new URLSearchParams({
    select: CASE_COLUMNS,
    id: `eq.${id}`,
    limit: '1',
  });
  const rows = await call<GroupCaseRow[]>('GET', `/group_cases?${params}`);
  return rows[0] ? toCase(rows[0]) : null;
}

/** Active roster for a case, primary first. */
export async function listCaseStudents(caseId: string): Promise<CaseStudent[]> {
  const params = new URLSearchParams({
    select: '*',
    case_id: `eq.${caseId}`,
    status: 'eq.ACTIVE',
    order: 'is_primary.desc,added_at.asc',
  });
  const rows = await call<CaseStudentRow[]>('GET', `/case_students?${params}`);
  return rows.map(toCaseStudent);
}

export async function listSrmIntroductionCandidates(): Promise<CaseStudent[]> {
  const params = new URLSearchParams({
    select: '*,group_cases!inner(stage,operations_stopped_at)',
    status: 'eq.ACTIVE',
    auto_srm_pending: 'eq.true',
    'group_cases.stage': 'neq.AWAITING_JOIN',
    'group_cases.operations_stopped_at': 'is.null',
    or: `(auto_srm_retry_at.is.null,auto_srm_retry_at.lte.${new Date().toISOString()})`,
    order: 'auto_srm_retry_at.asc.nullsfirst,added_at.asc,id.asc',
    limit: '50',
  });
  return (await call<CaseStudentRow[]>('GET', `/case_students?${params}`)).map(toCaseStudent);
}

export async function rescheduleSrmIntroduction(studentId: string, retryAt: Date | null): Promise<void> {
  await call('PATCH', `/case_students?id=eq.${encodeURIComponent(studentId)}&auto_srm_pending=eq.true`, {
    body: retryAt ? { auto_srm_retry_at: retryAt.toISOString() } : { auto_srm_pending: false },
    prefer: 'return=minimal',
  });
}

export async function welcomePending(chatId: string): Promise<boolean> {
  const params = new URLSearchParams({ select: 'welcome_sent_at', chat_id: `eq.${chatId}`, limit: '1' });
  const rows = await call<{ welcome_sent_at: string | null }[]>('GET', `/group_requests?${params}`);
  return Boolean(rows[0] && !rows[0].welcome_sent_at);
}

export async function findGroupInviteLink(chatId: string): Promise<string | null> {
  const params = new URLSearchParams({ select: 'invite_link', chat_id: `eq.${chatId}`, limit: '1' });
  const rows = await call<{ invite_link: string | null }[]>('GET', `/group_requests?${params}`);
  return rows[0]?.invite_link ?? null;
}

export async function findCaseStudentsByIdentity(
  role: 'student' | 'parent',
  email: string,
  phone: string,
): Promise<CaseStudent[]> {
  const digits = phone.replace(/\D/g, '');
  const emailColumn = role === 'student' ? 'student_email' : 'parent_email';
  const phoneColumn = role === 'student' ? 'student_phone' : 'parent_phone';
  const params = new URLSearchParams({
    select: '*',
    status: 'eq.ACTIVE',
    or: `(${emailColumn}.ilike.${email.trim()},${phoneColumn}.eq.${digits},${phoneColumn}.eq.+${digits})`,
  });
  const rows = await call<CaseStudentRow[]>('GET', `/case_students?${params}`);
  return rows.map(toCaseStudent);
}

export interface CaseStudentInput {
  intakeRowId?: string | null;
  studentName: string;
  studentPhone?: string | null;
  studentEmail?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
  parentEmail?: string | null;
  isPrimary: boolean;
}

/**
 * Merge the roster carried by the intake registration. intake_row_id is the
 * stable idempotency key, so a handoff replay updates rather than duplicates.
 */
export async function upsertCaseStudents(
  caseId: string,
  students: CaseStudentInput[],
  actor = 'intake'
): Promise<CaseStudent[]> {
  if (students.length === 0) return listCaseStudents(caseId);

  // A replay may carry a different row first; clear before applying the one
  // authoritative primary flag so the partial unique index cannot be hit.
  await call<CaseStudentRow[]>(
    'PATCH',
    `/case_students?case_id=eq.${encodeURIComponent(caseId)}&is_primary=eq.true&status=eq.ACTIVE`,
    { body: { is_primary: false, updated_at: new Date().toISOString() }, prefer: 'return=representation' }
  );

  for (const student of students) {
    const body = {
      case_id: caseId,
      intake_row_id: student.intakeRowId ?? null,
      student_name: student.studentName,
      student_phone: student.studentPhone ?? null,
      student_email: student.studentEmail ?? null,
      parent_name: student.parentName ?? null,
      parent_phone: student.parentPhone ?? null,
      parent_email: student.parentEmail ?? null,
      is_primary: student.isPrimary,
      status: 'ACTIVE',
      added_by: actor,
      updated_at: new Date().toISOString(),
    };
    if (student.intakeRowId) {
      await call<CaseStudentRow[]>(
        'POST',
        '/case_students?on_conflict=case_id,intake_row_id',
        { body, prefer: 'resolution=merge-duplicates,return=representation' }
      );
    } else {
      const existing = await listCaseStudents(caseId);
      if (existing.length === 0) {
        await call<CaseStudentRow[]>('POST', '/case_students', {
          body,
          prefer: 'return=representation',
        });
      }
    }
  }
  return listCaseStudents(caseId);
}

/** Append one manual roster student without clearing or replacing the primary. */
export async function addCaseStudent(
  caseId: string,
  student: CaseStudentInput,
  actor = 'assessment-manual'
): Promise<CaseStudent[]> {
  const body = {
    case_id: caseId,
    intake_row_id: student.intakeRowId ?? null,
    student_name: student.studentName,
    student_phone: student.studentPhone ?? null,
    student_email: student.studentEmail ?? null,
    parent_name: student.parentName ?? null,
    parent_phone: student.parentPhone ?? null,
    parent_email: student.parentEmail ?? null,
    is_primary: false,
    status: 'ACTIVE',
    added_by: actor,
    updated_at: new Date().toISOString(),
  };
  if (student.intakeRowId) {
    await call<CaseStudentRow[]>('POST', '/case_students?on_conflict=case_id,intake_row_id', {
      body,
      prefer: 'resolution=merge-duplicates,return=representation',
    });
  } else {
    await call<CaseStudentRow[]>('POST', '/case_students', { body, prefer: 'return=representation' });
  }
  return listCaseStudents(caseId);
}

export async function updatePrimaryCaseStudentPhone(
  caseId: string,
  role: 'student' | 'parent',
  phone: string
): Promise<void> {
  await call<CaseStudentRow[]>(
    'PATCH',
    `/case_students?case_id=eq.${encodeURIComponent(caseId)}&is_primary=eq.true&status=eq.ACTIVE`,
    {
      body: {
        [role === 'student' ? 'student_phone' : 'parent_phone']: phone,
        updated_at: new Date().toISOString(),
      },
      prefer: 'return=representation',
    }
  );
}

/** Staged sheet students that have not been claimed by another project flow. */
export async function listAvailableIntakeStudents(): Promise<IntakeStudent[]> {
  const params = new URLSearchParams({
    select:
      'id,sheet_id,sheet_tab,row_number,student_name,student_email,student_phone,' +
      'parent_name,parent_email,parent_phone,project_name,program_code,raw,created_at',
    association_status: 'eq.AVAILABLE',
    outcome: 'eq.STAGED',
    order: 'created_at.asc',
  });
  const rows = await call<IntakeStudentRow[]>('GET', `/intake_rows?${params}`);
  return rows.map((row) => {
    const raw = row.raw && typeof row.raw === 'object' && !Array.isArray(row.raw)
      ? row.raw as Record<string, unknown>
      : {};
    const rawProgramme = String(raw['Program Type(s)'] ?? '').replace(/\s/g, '').toUpperCase();
    const encLabels: Record<string, string> = {
      ENCMC: 'MagniClean – ENCMC',
      ENCFS: 'FarmSoap – ENCFS',
      ENCSM: 'SpellMotion – ENCSM',
      ENCSC: 'SoundCipher – ENCSC',
      ENCRIQ: 'ReflectIQ – ENCRIQ',
      ENCMM: 'MindMusic – ENCMM',
      ENCMT: 'MandiMitra – ENCMT',
      ENCTW: 'TradeWars – ENCTW',
    };
    const programLabel = row.program_code === 'ENC'
      ? Object.entries(encLabels).find(([code]) => rawProgramme.includes(code))?.[1] ?? 'ENC'
      : row.program_code;
    return {
    id: row.id,
    sheetId: row.sheet_id,
    sheetTab: row.sheet_tab,
    rowNumber: row.row_number,
    studentName: row.student_name,
    studentEmail: row.student_email,
    studentPhone: row.student_phone,
    parentName: row.parent_name,
    parentEmail: row.parent_email,
    parentPhone: row.parent_phone,
    projectName: row.project_name,
    programCode: row.program_code,
    programLabel,
    createdAt: new Date(row.created_at),
    };
  });
}

/** Actions for one case, newest first. */
export async function listActionsForCase(
  caseId: string
): Promise<CaseAction[]> {
  const params = new URLSearchParams({
    select: '*',
    case_id: `eq.${caseId}`,
    order: 'created_at.desc',
  });
  const rows = await call<CaseActionRow[]>('GET', `/case_actions?${params}`);
  return rows.map(toAction);
}

/**
 * The newest action for every case, in one request.
 *
 * The list view shows "last action" per row; fetching that per case would be
 * one round trip per row. Ordered newest-first so the caller can keep the
 * first occurrence of each case_id and discard the rest.
 */
export async function listLatestActions(): Promise<CaseAction[]> {
  const params = new URLSearchParams({
    select: '*',
    order: 'created_at.desc',
  });
  const rows = await call<CaseActionRow[]>('GET', `/case_actions?${params}`);
  return rows.map(toAction);
}

export interface NewCase {
  chatId: string;
  groupName: string;
  studentName: string;
  studentPhone?: string | null;
  studentEmail?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
  parentEmail?: string | null;
  projectName?: string | null;
  programCode?: ProgramCode | null;
  source?: string | null;
  sheetRow?: number | null;
  groupRequestId?: string | null;
  supabaseGroupId?: string | null;
  inviteLink?: string | null;
  payload: unknown;
  stage?: CaseStage;
  /** Both null for a pre-join case; handover fills them in. */
  slackChannel?: string | null;
  slackThreadTs?: string | null;
}

export async function insertCase(input: NewCase): Promise<GroupCase> {
  const rows = await call<GroupCaseRow[]>('POST', '/group_cases', {
    body: {
      chat_id: input.chatId,
      group_name: input.groupName,
      student_name: input.studentName,
      student_phone: input.studentPhone ?? null,
      student_email: input.studentEmail ?? null,
      parent_name: input.parentName ?? null,
      parent_phone: input.parentPhone ?? null,
      parent_email: input.parentEmail ?? null,
      project_name: input.projectName ?? null,
      program_code: input.programCode ?? null,
      source: input.source ?? null,
      sheet_row: input.sheetRow ?? null,
      group_request_id: input.groupRequestId ?? null,
      supabase_group_id: input.supabaseGroupId ?? null,
      invite_link: input.inviteLink ?? null,
      payload: input.payload ?? {},
      ...(input.stage ? { stage: input.stage } : {}),
      slack_channel: input.slackChannel ?? null,
      slack_thread_ts: input.slackThreadTs ?? null,
    },
    prefer: 'return=representation',
  });

  const row = rows[0];
  if (!row) throw new DbError('group_cases insert returned no row', 500, rows);
  return toCase(row);
}

export interface CasePatch {
  groupName?: string;
  studentName?: string;
  studentPhone?: string | null;
  studentEmail?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
  parentEmail?: string | null;
  projectName?: string | null;
  programCode?: ProgramCode | null;
  pocOwnerId?: string | null;
  /** Corrected when a sheet read finds the student's email on another row. */
  sheetRow?: number | null;
  supabaseGroupId?: string | null;
  inviteLink?: string | null;
  payload?: unknown;
  stage?: CaseStage;
  mentorName?: string | null;
  mentorRequestedName?: string | null;
  mentorIntroSentAt?: Date | null;
  mentorSyncUserId?: string | null;
  researchMentorName?: string | null;
  researchMentorSyncUserId?: string | null;
  researchMentorIntroSentAt?: Date | null;
  pendingResearchMentorName?: string | null;
  pendingResearchMentorVariant?: string | null;
  pendingResearchMentorSince?: Date | null;
  researchMentorJoinedAt?: Date | null;
  previousResearchMentorSyncUserId?: string | null;
  pendingMentorName?: string | null;
  pendingMentorVariant?: string | null;
  pendingMentorSince?: Date | null;
  mentorJoinedAt?: Date | null;
  firstClassConfirmedAt?: Date | null;
  firstClassConfirmedReason?: string | null;
  firstClassFirstPromptedAt?: Date | null;
  firstClassPromptedAt?: Date | null;
  firstClassPromptCount?: number;
  firstClassEscalatedAt?: Date | null;
  mentorAlertKey?: string | null;
  mentorAlertAt?: Date | null;
  operationsStoppedAt?: Date | null;
  operationsStoppedBy?: string | null;
  operationsStoppedReason?: string | null;
  /** Written once, when handover opens the thread for a pre-join case. */
  slackChannel?: string | null;
  slackThreadTs?: string | null;
  lastNudgedAt?: Date | null;
  nudgeCount?: number;
}

/**
 * PostgREST has no equivalent of Prisma's `@updatedAt`, and a trigger would be
 * invisible from here, so updated_at is written on every patch instead.
 */
export async function updateCase(
  id: string,
  patch: CasePatch
): Promise<GroupCase> {
  const body: Record<string, unknown> = { updated_at: new Date().toISOString() };

  const set = (column: string, value: unknown) => {
    if (value !== undefined) {
      body[column] = value instanceof Date ? value.toISOString() : value;
    }
  };

  set('group_name', patch.groupName);
  set('student_name', patch.studentName);
  set('student_phone', patch.studentPhone);
  set('student_email', patch.studentEmail);
  set('parent_name', patch.parentName);
  set('parent_phone', patch.parentPhone);
  set('parent_email', patch.parentEmail);
  set('project_name', patch.projectName);
  set('program_code', patch.programCode);
  set('poc_owner_id', patch.pocOwnerId);
  set('sheet_row', patch.sheetRow);
  set('supabase_group_id', patch.supabaseGroupId);
  set('invite_link', patch.inviteLink);
  set('payload', patch.payload);
  set('stage', patch.stage);
  set('mentor_name', patch.mentorName);
  set('mentor_requested_name', patch.mentorRequestedName);
  set('mentor_intro_sent_at', patch.mentorIntroSentAt);
  set('mentor_sync_user_id', patch.mentorSyncUserId);
  set('research_mentor_name', patch.researchMentorName);
  set('research_mentor_sync_user_id', patch.researchMentorSyncUserId);
  set('research_mentor_intro_sent_at', patch.researchMentorIntroSentAt);
  set('pending_research_mentor_name', patch.pendingResearchMentorName);
  set('pending_research_mentor_variant', patch.pendingResearchMentorVariant);
  set('pending_research_mentor_since', patch.pendingResearchMentorSince);
  set('research_mentor_joined_at', patch.researchMentorJoinedAt);
  set('previous_research_mentor_sync_user_id', patch.previousResearchMentorSyncUserId);
  set('pending_mentor_name', patch.pendingMentorName);
  set('pending_mentor_variant', patch.pendingMentorVariant);
  set('pending_mentor_since', patch.pendingMentorSince);
  set('mentor_joined_at', patch.mentorJoinedAt);
  set('first_class_confirmed_at', patch.firstClassConfirmedAt);
  set('first_class_confirmed_reason', patch.firstClassConfirmedReason);
  set('first_class_first_prompted_at', patch.firstClassFirstPromptedAt);
  set('first_class_prompted_at', patch.firstClassPromptedAt);
  set('first_class_prompt_count', patch.firstClassPromptCount);
  set('first_class_escalated_at', patch.firstClassEscalatedAt);
  set('mentor_alert_key', patch.mentorAlertKey);
  set('mentor_alert_at', patch.mentorAlertAt);
  set('operations_stopped_at', patch.operationsStoppedAt);
  set('operations_stopped_by', patch.operationsStoppedBy);
  set('operations_stopped_reason', patch.operationsStoppedReason);
  set('slack_channel', patch.slackChannel);
  set('slack_thread_ts', patch.slackThreadTs);
  set('last_nudged_at', patch.lastNudgedAt);
  set('nudge_count', patch.nudgeCount);

  const rows = await call<GroupCaseRow[]>(
    'PATCH',
    `/group_cases?id=eq.${encodeURIComponent(id)}`,
    { body, prefer: 'return=representation' }
  );

  const row = rows[0];
  if (!row) throw new DbError(`group_cases ${id} not found`, 404, rows);
  return toCase(row);
}

/**
 * First-writer-wins POC assignment shared by the dashboard and emailed links.
 * The conditional filter is the lock: simultaneous choices cannot overwrite
 * each other, and an assigned owner is intentionally immutable.
 */
export async function claimPocOwner(
  caseId: string,
  pocOwnerId: string
): Promise<GroupCase | null> {
  const rows = await call<GroupCaseRow[]>(
    'PATCH',
    `/group_cases?id=eq.${encodeURIComponent(caseId)}&poc_owner_id=is.null`,
    {
      body: {
        poc_owner_id: pocOwnerId,
        updated_at: new Date().toISOString(),
      },
      prefer: 'return=representation',
    }
  );
  return rows[0] ? toCase(rows[0]) : null;
}

export interface PocAssignmentRequest {
  id: string;
  caseId: string;
  token: string;
  status: 'PENDING' | 'ANSWERED';
  sentTo: string;
  chosenPocOwnerId: string | null;
  chosenPocOwnerName: string | null;
}

interface PocAssignmentRequestRow {
  id: string;
  case_id: string;
  token: string;
  status: 'PENDING' | 'ANSWERED';
  sent_to: string;
  chosen_poc_owner_id: string | null;
  chosen_poc_owner_name: string | null;
}

const toPocRequest = (row: PocAssignmentRequestRow): PocAssignmentRequest => ({
  id: row.id,
  caseId: row.case_id,
  token: row.token,
  status: row.status,
  sentTo: row.sent_to,
  chosenPocOwnerId: row.chosen_poc_owner_id,
  chosenPocOwnerName: row.chosen_poc_owner_name,
});

export async function findPocRequestByCase(
  caseId: string
): Promise<PocAssignmentRequest | null> {
  const params = new URLSearchParams({
    select: '*',
    case_id: `eq.${caseId}`,
    limit: '1',
  });
  const rows = await call<PocAssignmentRequestRow[]>(
    'GET',
    `/poc_assignment_requests?${params}`
  );
  return rows[0] ? toPocRequest(rows[0]) : null;
}

export async function findPocRequestByToken(
  token: string
): Promise<PocAssignmentRequest | null> {
  const params = new URLSearchParams({
    select: '*',
    token: `eq.${token}`,
    limit: '1',
  });
  const rows = await call<PocAssignmentRequestRow[]>(
    'GET',
    `/poc_assignment_requests?${params}`
  );
  return rows[0] ? toPocRequest(rows[0]) : null;
}

export async function createPocRequest(input: {
  caseId: string;
  token: string;
  sentTo: string;
}): Promise<PocAssignmentRequest | null> {
  try {
    const rows = await call<PocAssignmentRequestRow[]>(
      'POST',
      '/poc_assignment_requests',
      {
        body: {
          case_id: input.caseId,
          token: input.token,
          sent_to: input.sentTo,
        },
        prefer: 'return=representation',
      }
    );
    return rows[0] ? toPocRequest(rows[0]) : null;
  } catch (err) {
    // Losing the UNIQUE(case_id) race means another tick already asked.
    if (err instanceof DbError && err.status === 409) return null;
    throw err;
  }
}

export async function deletePocRequest(id: string): Promise<void> {
  await call('DELETE', `/poc_assignment_requests?id=eq.${encodeURIComponent(id)}`);
}

export async function answerPocRequest(input: {
  token: string;
  pocOwnerId: string;
  pocOwnerName: string;
  answeredBy: string;
}): Promise<boolean> {
  const rows = await call<PocAssignmentRequestRow[]>(
    'PATCH',
    `/poc_assignment_requests?token=eq.${encodeURIComponent(input.token)}&status=eq.PENDING`,
    {
      body: {
        status: 'ANSWERED',
        chosen_poc_owner_id: input.pocOwnerId,
        chosen_poc_owner_name: input.pocOwnerName,
        answered_by: input.answeredBy,
        answered_at: new Date().toISOString(),
      },
      prefer: 'return=representation',
    }
  );
  return Boolean(rows[0]);
}

export interface NewAction {
  caseId: string;
  kind: ActionKind;
  /** Human-readable description of what was asked for, for the audit trail. */
  command: string;
  actor?: string | null;
  /**
   * Supplied by the dashboard, one per confirmed dialog. Omit and the action
   * is always inserted -- only pass it when a repeat must be suppressed.
   */
  idempotencyKey?: string | null;
}

/**
 * Claim an action, or find that the same one was already claimed.
 *
 * Returns null when the idempotency key is already on file. ON CONFLICT DO
 * NOTHING makes the check and the insert a single statement, so a double-click
 * or a retried request can't get two sends through -- which a read-then-insert
 * would allow. Without a key there is nothing to collide on and the insert
 * always succeeds.
 */
export async function claimAction(input: NewAction): Promise<CaseAction | null> {
  const body = {
    case_id: input.caseId,
    kind: input.kind,
    command: input.command,
    actor: input.actor ?? null,
    idempotency_key: input.idempotencyKey ?? null,
    status: 'PENDING' satisfies ActionStatus,
  };

  const rows = await call<CaseActionRow[]>(
    'POST',
    input.idempotencyKey
      ? '/case_actions?on_conflict=idempotency_key'
      : '/case_actions',
    {
      body,
      prefer: input.idempotencyKey
        ? 'return=representation,resolution=ignore-duplicates'
        : 'return=representation',
    }
  );

  return rows[0] ? toAction(rows[0]) : null;
}

/** The already-recorded action for an idempotency key, for replaying a result. */
export async function findActionByKey(key: string): Promise<CaseAction | null> {
  const params = new URLSearchParams({
    select: '*',
    idempotency_key: `eq.${key}`,
    limit: '1',
  });
  const rows = await call<CaseActionRow[]>('GET', `/case_actions?${params}`);
  return rows[0] ? toAction(rows[0]) : null;
}

export async function reclaimFailedSrmIntroduction(key: string): Promise<CaseAction | null> {
  const params = new URLSearchParams({ idempotency_key: `eq.${key}`, status: 'eq.FAILED' });
  const rows = await call<CaseActionRow[]>('PATCH', `/case_actions?${params}`, {
    body: { status: 'PENDING', error: null },
    prefer: 'return=representation',
  });
  return rows[0] ? toAction(rows[0]) : null;
}

export async function updateAction(
  id: string,
  patch: { status?: ActionStatus; detail?: unknown; error?: string | null }
): Promise<void> {
  const body: Record<string, unknown> = {};
  if (patch.status !== undefined) body.status = patch.status;
  if (patch.detail !== undefined) body.detail = patch.detail;
  if (patch.error !== undefined) body.error = patch.error;
  if (Object.keys(body).length === 0) return;

  await call('PATCH', `/case_actions?id=eq.${encodeURIComponent(id)}`, {
    body,
    prefer: 'return=minimal',
  });
}

// ---------------------------------------------------------------------------
// participants -- the numbers a group is still waiting on.
//
// This table is owned by the group-creation service (its Prisma schema,
// `model Participant`), and lives in the same database as group_cases, so it
// is reached the same way as everything else here. One row per number that
// service put in a group, keyed (group_request_id, phone) -- our cases carry
// the group_request_id.
//
// It matters for one thing only: a correction. While the group request is
// PENDING, that service's join check polls the WhatsApp member list for the
// numbers whose row says joined=false, and the welcome -- and with it the
// handover that opens this case's Slack thread -- is held until every one of
// them is in. A wrong number there is a group that waits forever, so a phone
// number corrected in the dashboard has to be corrected here FIRST; fixing
// only group_cases would leave the family looking right on screen while the
// automation still chases a number nobody holds.

export type JoinMode = 'FORCE_ADD' | 'INVITE';

export interface Participant {
  id: string;
  groupRequestId: string;
  phone: string;
  mode: JoinMode;
  /** False while the join check is still waiting on this number. */
  joined: boolean;
  joinedAt: Date | null;
}

interface ParticipantRow {
  id: string;
  group_request_id: string;
  phone: string;
  mode: JoinMode;
  joined: boolean;
  joined_at: string | null;
}

const toParticipant = (row: ParticipantRow): Participant => ({
  id: row.id,
  groupRequestId: row.group_request_id,
  phone: row.phone,
  mode: row.mode,
  joined: row.joined,
  joinedAt: date(row.joined_at),
});

/**
 * The rows for one number in one group request.
 *
 * A list rather than a single row: (group_request_id, phone) is unique, so
 * there is at most one, but a caller asking about the number it is replacing
 * wants "none" to be an ordinary answer rather than a 404.
 */
export async function findParticipants(
  groupRequestId: string,
  phone: string
): Promise<Participant[]> {
  if (!groupRequestId || !phone) return [];
  const params = new URLSearchParams({
    select: 'id,group_request_id,phone,mode,joined,joined_at',
    group_request_id: `eq.${groupRequestId}`,
    phone: `eq.${phone}`,
  });
  const rows = await call<ParticipantRow[]>('GET', `/participants?${params}`);
  return rows.map(toParticipant);
}

/**
 * Point a participant row at a different number.
 *
 * Only the phone is touched: `joined` stays false and `joined_at` stays null,
 * so the next join check treats the new number as what it has been waiting on
 * all along. The unique index on (group_request_id, phone) is the guard
 * against two rows for the same number -- callers check for an existing row
 * first and this is the backstop, which surfaces as a 409 DbError.
 */
export async function updateParticipantPhone(
  id: string,
  phone: string
): Promise<Participant> {
  const rows = await call<ParticipantRow[]>(
    'PATCH',
    `/participants?id=eq.${encodeURIComponent(id)}`,
    { body: { phone }, prefer: 'return=representation' }
  );
  const row = rows[0];
  if (!row) throw new DbError(`participants ${id} not found`, 404, rows);
  return toParticipant(row);
}

// ---------------------------------------------------------------------------
// project_setups -- Stage 5 details entered from the dashboard.
//
// This table is owned by the project-setup service (its
// sql/001_project_setup.sql). The dashboard writes only the top half here --
// the title, description, curriculum subject and the submitted_at gate -- and
// reads the rest back to show progress. The step statuses and the Drive folder
// are owned by that service's cron and are never written from here.

export interface ProjectSetup {
  caseId: string;
  projectTitle: string | null;
  projectDescription: string | null;
  curriculumSubject: string | null;
  submittedAt: Date | null;
  submittedBy: string | null;
  status: string;
  stepWhatsapp: string;
  stepWhatsappDriveLink: string;
  stepSync: string;
  stepDrive: string;
  stepMentorAccess: string;
  stepCurriculum: string;
  stepCosmicStudent: string;
  stepCosmicProject: string;
  stepCosmicSyncGroup: string;
  driveFolderId: string | null;
  driveFolderUrl: string | null;
  cosmicStudentId: string | null;
  cosmicProjectId: string | null;
  pocStatus: string;
  stepPocDrive: string;
  stepPocDriveAccess: string;
  stepCosmicPocProject: string;
  cosmicPocProjectId: string | null;
  researchStatus: string;
  stepResearchDriveAccess: string;
  stepCosmicResearchMentor: string;
  lastError: string | null;
  /** What the intake sheet last held, so an edit there can be spotted. */
  sheetDetailsSeen: SheetDetails | null;
  detailsRevision: number;
  appliedRevision: number;
}

/** The pair of fields either writer can change. */
export interface SheetDetails {
  title: string;
  description: string;
}

interface ProjectSetupRow {
  case_id: string;
  project_title: string | null;
  project_description: string | null;
  curriculum_subject: string | null;
  submitted_at: string | null;
  submitted_by: string | null;
  status: string;
  step_whatsapp: string;
  step_whatsapp_drive_link: string;
  step_sync: string;
  step_drive: string;
  step_mentor_access: string;
  step_curriculum: string;
  step_cosmic_student: string;
  step_cosmic_project: string;
  step_cosmic_sync_group: string;
  drive_folder_id: string | null;
  drive_folder_url: string | null;
  cosmic_student_id: string | null;
  cosmic_project_id: string | null;
  poc_status: string;
  step_poc_drive: string;
  step_poc_drive_access: string;
  step_cosmic_poc_project: string;
  cosmic_poc_project_id: string | null;
  research_status: string;
  step_research_drive_access: string;
  step_cosmic_research_mentor: string;
  last_error: string | null;
  sheet_details_seen: SheetDetails | null;
  details_revision: number;
  applied_revision: number;
}

function toProjectSetup(row: ProjectSetupRow): ProjectSetup {
  return {
    caseId: row.case_id,
    projectTitle: row.project_title,
    projectDescription: row.project_description,
    curriculumSubject: row.curriculum_subject,
    submittedAt: date(row.submitted_at),
    submittedBy: row.submitted_by,
    status: row.status,
    stepWhatsapp: row.step_whatsapp,
    stepWhatsappDriveLink: row.step_whatsapp_drive_link,
    stepSync: row.step_sync,
    stepDrive: row.step_drive,
    stepMentorAccess: row.step_mentor_access,
    stepCurriculum: row.step_curriculum,
    stepCosmicStudent: row.step_cosmic_student,
    stepCosmicProject: row.step_cosmic_project,
    stepCosmicSyncGroup: row.step_cosmic_sync_group,
    driveFolderId: row.drive_folder_id,
    driveFolderUrl: row.drive_folder_url,
    cosmicStudentId: row.cosmic_student_id,
    cosmicProjectId: row.cosmic_project_id,
    pocStatus: row.poc_status,
    stepPocDrive: row.step_poc_drive,
    stepPocDriveAccess: row.step_poc_drive_access,
    stepCosmicPocProject: row.step_cosmic_poc_project,
    cosmicPocProjectId: row.cosmic_poc_project_id,
    researchStatus: row.research_status,
    stepResearchDriveAccess: row.step_research_drive_access,
    stepCosmicResearchMentor: row.step_cosmic_research_mentor,
    lastError: row.last_error,
    sheetDetailsSeen: row.sheet_details_seen,
    detailsRevision: row.details_revision,
    appliedRevision: row.applied_revision,
  };
}

export async function findProjectSetup(
  caseId: string
): Promise<ProjectSetup | null> {
  const params = new URLSearchParams({
    select: '*',
    case_id: `eq.${caseId}`,
    limit: '1',
  });
  const rows = await call<ProjectSetupRow[]>('GET', `/project_setups?${params}`);
  return rows[0] ? toProjectSetup(rows[0]) : null;
}

export interface ProjectSetupInput {
  projectTitle: string;
  projectDescription: string | null;
  curriculumSubject: string | null;
  submittedBy: string | null;
}

/** Compare the two fields the sheet and the dashboard both write. */
function detailsDiffer(
  a: { title: string | null; description: string | null },
  b: { title: string | null; description: string | null }
): boolean {
  return (a.title ?? '') !== (b.title ?? '') ||
    (a.description ?? '') !== (b.description ?? '');
}

/**
 * Upsert the dashboard-owned fields and (re)set the submitted_at gate that
 * makes the case eligible for the setup cron.
 *
 * merge-duplicates updates only the columns sent here, so a re-submit leaves
 * the cron's own columns (status, per-step outcomes, the created Drive folder)
 * untouched -- editing details never silently re-copies a curriculum. A row
 * that already FAILED stays FAILED and is picked up again on the next tick,
 * now with the corrected details.
 */
export async function upsertProjectSetup(
  caseId: string,
  input: ProjectSetupInput
): Promise<ProjectSetup> {
  const now = new Date().toISOString();

  // A changed title or description re-opens the WhatsApp step on a case that
  // has already run, so the group name and description follow the correction
  // instead of being stranded at whatever the first submission said. Read
  // first: PostgREST has no atomic increment, and both writers of this column
  // (here and the sheet cron) move at human pace on a single replica.
  const existing = await findProjectSetup(caseId);
  const changed =
    !existing ||
    detailsDiffer(
      { title: existing.projectTitle, description: existing.projectDescription },
      { title: input.projectTitle, description: input.projectDescription }
    );
  const revision = (existing?.detailsRevision ?? 0) + (changed ? 1 : 0);

  // A case that already finished is not in the setup cron's working set, so an
  // edit to a completed project would otherwise never reach the WhatsApp
  // group. Re-opening it puts it back in the queue, where the revision it has
  // already applied tells it to redo the group name and description and
  // nothing else. RUNNING is left alone -- a pass is mid-flight, and the next
  // one picks the change up.
  const reopen = changed && existing?.status === 'DONE';

  const rows = await call<ProjectSetupRow[]>(
    'POST',
    '/project_setups?on_conflict=case_id',
    {
      body: {
        case_id: caseId,
        project_title: input.projectTitle,
        project_description: input.projectDescription,
        curriculum_subject: input.curriculumSubject,
        submitted_by: input.submittedBy,
        submitted_at: now,
        details_revision: revision,
        ...(reopen ? { status: 'PENDING', completed_at: null, attempts: 0 } : {}),
        updated_at: now,
      },
      prefer: 'return=representation,resolution=merge-duplicates',
    }
  );
  const row = rows[0];
  if (!row) throw new DbError('project_setups upsert returned no row', 500, rows);
  return toProjectSetup(row);
}

/**
 * Record what the intake sheet now holds for a case.
 *
 * Only ever called once a write to the sheet has actually landed. If the
 * mirror-write fails, this is deliberately skipped: the sheet still holds the
 * old text, so leaving the stored copy alone keeps the two agreeing and stops
 * the next sync pass reading that stale text back over the new details.
 */
export async function markSheetDetailsSeen(
  caseId: string,
  seen: SheetDetails
): Promise<void> {
  await call('PATCH', `/project_setups?case_id=eq.${encodeURIComponent(caseId)}`, {
    body: { sheet_details_seen: seen, updated_at: new Date().toISOString() },
    prefer: 'return=minimal',
  });
}

/**
 * Record the Drive folder made at intake against a case.
 *
 * Creates the project_setups row if the case doesn't have one yet -- at
 * registration it never does -- but deliberately does NOT set submitted_at:
 * having a folder is not the same as having project details, and the setup
 * cron must still wait for those. merge-duplicates means an existing row keeps
 * everything else it holds, and a folder already on record is not overwritten
 * by a later replay.
 */
export async function recordDriveFolder(
  caseId: string,
  folder: { driveFolderId: string; driveFolderUrl: string | null }
): Promise<void> {
  const existing = await findProjectSetup(caseId);
  if (existing?.driveFolderUrl) return; // already knows a folder -- leave it

  const now = new Date().toISOString();
  await call('POST', '/project_setups?on_conflict=case_id', {
    body: {
      case_id: caseId,
      drive_folder_id: folder.driveFolderId,
      drive_folder_url: folder.driveFolderUrl,
      updated_at: now,
    },
    prefer: 'return=minimal,resolution=merge-duplicates',
  });
}

/** Ensure the early POC bootstrap has a state row even when intake made no folder. */
export async function ensureProjectSetup(caseId: string): Promise<void> {
  await call('POST', '/project_setups?on_conflict=case_id', {
    body: { case_id: caseId, updated_at: new Date().toISOString() },
    prefer: 'return=minimal,resolution=merge-duplicates',
  });
}

/** Re-open only the RBP research-mentor side of project setup. */
export async function queueResearchSetup(caseId: string): Promise<void> {
  await ensureProjectSetup(caseId);
  await call('PATCH', `/project_setups?case_id=eq.${encodeURIComponent(caseId)}`, {
    body: {
      research_status: 'PENDING',
      research_attempts: 0,
      step_research_drive_access: 'PENDING',
      step_cosmic_research_mentor: 'PENDING',
      updated_at: new Date().toISOString(),
    },
    prefer: 'return=minimal',
  });
}

export interface SheetSyncCase {
  caseId: string;
  sheetRow: number;
  groupName: string;
  studentName: string;
  programCode: ProgramCode | null;
  /** What the row is checked against before its values are believed. */
  studentEmail: string | null;
  /** The three things that say whether a mentor has already been dealt with. */
  stage: CaseStage;
  mentorName: string | null;
  mentorIntroSentAt: Date | null;
  /** Where to report an unresolvable mentor. Null before the family joins. */
  slackChannel: string | null;
  slackThreadTs: string | null;
  /** What we last complained about for this row, so we complain only once. */
  mentorAlertKey: string | null;
  /** Null when the case has no project_setups row yet. */
  setup: ProjectSetup | null;
}

/**
 * Every case that came from a sheet row, with its setup row if it has one.
 *
 * One request with a left embed, so a case whose details have never been
 * entered still comes back (with setup null) and can be created from the sheet.
 */
export async function listCasesForSheetSync(): Promise<SheetSyncCase[]> {
  const params = new URLSearchParams({
    select:
      'id,sheet_row,group_name,student_name,student_email,program_code,stage,mentor_name,mentor_intro_sent_at,' +
      'slack_channel,slack_thread_ts,mentor_alert_key,project_setups(*)',
    sheet_row: 'not.is.null',
    [LIVE_ONLY[0]]: LIVE_ONLY[1],
  });
  const rows = await call<
    {
      id: string;
      sheet_row: number;
      group_name: string;
      student_name: string;
      student_email: string | null;
      program_code: ProgramCode | null;
      stage: CaseStage;
      mentor_name: string | null;
      mentor_intro_sent_at: string | null;
      slack_channel: string | null;
      slack_thread_ts: string | null;
      mentor_alert_key: string | null;
      project_setups: ProjectSetupRow | ProjectSetupRow[] | null;
    }[]
  >('GET', `/group_cases?${params}`);

  return rows.map((row) => {
    // A one-to-one embed comes back as an object, but PostgREST returns an
    // array when it reads the relationship the other way round -- accept both.
    const embedded = Array.isArray(row.project_setups)
      ? row.project_setups[0] ?? null
      : row.project_setups;
    return {
      caseId: row.id,
      sheetRow: row.sheet_row,
      groupName: row.group_name,
      studentName: row.student_name,
      studentEmail: row.student_email,
      programCode: row.program_code ?? null,
      stage: row.stage,
      mentorName: row.mentor_name,
      mentorIntroSentAt: date(row.mentor_intro_sent_at),
      slackChannel: row.slack_channel,
      slackThreadTs: row.slack_thread_ts,
      mentorAlertKey: row.mentor_alert_key ?? null,
      setup: embedded ? toProjectSetup(embedded) : null,
    };
  });
}

export interface SheetDetailsPatch {
  projectTitle: string;
  projectDescription: string | null;
  /** Set only when the sheet row is complete enough to make the case eligible. */
  submit: boolean;
  seen: SheetDetails;
  revision: number;
  /** True when the case had already finished -- see upsertProjectSetup. */
  reopen?: boolean;
}

/**
 * Apply an edit made in the sheet, and record the sheet values that produced
 * it in the same write -- the two must not be able to drift apart.
 *
 * curriculum_subject is never touched here: it is only ever chosen in the
 * dashboard, and a sheet edit must not clear it.
 */
export async function applySheetDetails(
  caseId: string,
  patch: SheetDetailsPatch
): Promise<ProjectSetup> {
  const now = new Date().toISOString();
  const rows = await call<ProjectSetupRow[]>(
    'POST',
    '/project_setups?on_conflict=case_id',
    {
      body: {
        case_id: caseId,
        project_title: patch.projectTitle,
        project_description: patch.projectDescription,
        sheet_details_seen: patch.seen,
        details_revision: patch.revision,
        ...(patch.submit ? { submitted_at: now, submitted_by: 'intake sheet' } : {}),
        ...(patch.reopen ? { status: 'PENDING', completed_at: null, attempts: 0 } : {}),
        updated_at: now,
      },
      prefer: 'return=representation,resolution=merge-duplicates',
    }
  );
  const row = rows[0];
  if (!row) throw new DbError('project_setups sheet sync returned no row', 500, rows);
  return toProjectSetup(row);
}

// ---------------------------------------------------------------------------
// mentors -- dashboard-added entries, merged with the JSON seed in mentors.ts.

export interface DbMentor {
  id: string;
  name: string;
  intro: string;
  variants: Record<string, string> | null;
  email: string | null;
  phone: string | null;
  /** Their SYNC users.id; null until the SYNC account has been made. */
  syncUserId: string | null;
  /** Why the last attempt to make it failed, for the backfill and the UI. */
  syncError: string | null;
  createdAt: Date;
}

interface DbMentorRow {
  id: string;
  name: string;
  intro: string;
  variants: Record<string, string> | null;
  email: string | null;
  phone: string | null;
  sync_user_id: string | null;
  sync_error: string | null;
  created_at: string;
}

function toMentor(row: DbMentorRow): DbMentor {
  return {
    id: row.id,
    name: row.name,
    intro: row.intro,
    variants: row.variants,
    email: row.email,
    phone: row.phone,
    syncUserId: row.sync_user_id,
    syncError: row.sync_error,
    createdAt: new Date(row.created_at),
  };
}

export async function listDbMentors(): Promise<DbMentor[]> {
  const params = new URLSearchParams({ select: '*', order: 'created_at.desc' });
  const rows = await call<DbMentorRow[]>('GET', `/mentors?${params}`);
  return rows.map(toMentor);
}

export interface NewMentor {
  name: string;
  intro: string;
  variants?: Record<string, string> | null;
  email?: string | null;
  phone?: string | null;
  createdBy?: string | null;
}

/**
 * Insert a mentor. A duplicate name violates the case-insensitive unique index
 * and comes back as a 409 from PostgREST, which surfaces as a DbError the API
 * layer turns into a friendly "already exists".
 */
export async function insertMentor(input: NewMentor): Promise<DbMentor> {
  const rows = await call<DbMentorRow[]>('POST', '/mentors', {
    body: {
      name: input.name,
      intro: input.intro,
      variants: input.variants ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      created_by: input.createdBy ?? null,
    },
    prefer: 'return=representation',
  });
  const row = rows[0];
  if (!row) throw new DbError('mentors insert returned no row', 500, rows);
  return toMentor(row);
}

/**
 * The dashboard-added row for this name, or null when the name only exists in
 * the JSON seed. Matched in memory rather than with a PostgREST filter: the
 * table is small, and a name is free text that would otherwise have to be
 * escaped against `ilike`'s wildcards.
 */
export async function findDbMentorByName(name: string): Promise<DbMentor | null> {
  const wanted = name.trim().toLowerCase();
  const rows = await listDbMentors();
  return rows.find((m) => m.name.trim().toLowerCase() === wanted) ?? null;
}

/** Change a mentor's introduction, leaving the rest of the row alone. */
export async function updateMentorIntro(id: string, intro: string): Promise<DbMentor> {
  const rows = await call<DbMentorRow[]>('PATCH', `/mentors?id=eq.${encodeURIComponent(id)}`, {
    body: { intro, updated_at: new Date().toISOString() },
    prefer: 'return=representation',
  });
  const row = rows[0];
  if (!row) throw new DbError('mentors update returned no row', 500, rows);
  return toMentor(row);
}

/**
 * Replace a mentor's named introductions.
 *
 * Whole-map replacement, not a merge: the dashboard edits them as one list, so
 * a removed name has to disappear, and a merge would make removal impossible.
 * Null clears them, leaving only the default `intro`.
 */
export async function updateMentorVariants(
  id: string,
  variants: Record<string, string> | null
): Promise<DbMentor> {
  const rows = await call<DbMentorRow[]>('PATCH', `/mentors?id=eq.${encodeURIComponent(id)}`, {
    body: { variants, updated_at: new Date().toISOString() },
    prefer: 'return=representation',
  });
  const row = rows[0];
  if (!row) throw new DbError('mentors variants update returned no row', 500, rows);
  return toMentor(row);
}

/**
 * Fill in a mentor's contact details from SYNC.
 *
 * Only the fields given are written, and each is left alone when it is already
 * set here: our copy is the one the dashboard edits, so a backfill pulling from
 * SYNC must not overwrite it. Used by the phone backfill (mentor-phone-backfill).
 */
export async function updateMentorContact(
  id: string,
  patch: { phone?: string | null; email?: string | null; syncUserId?: string | null }
): Promise<DbMentor> {
  const body: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.phone !== undefined) body.phone = patch.phone;
  if (patch.email !== undefined) body.email = patch.email;
  if (patch.syncUserId !== undefined) {
    body.sync_user_id = patch.syncUserId;
    body.sync_error = null;
  }
  const rows = await call<DbMentorRow[]>('PATCH', `/mentors?id=eq.${encodeURIComponent(id)}`, {
    body,
    prefer: 'return=representation',
  });
  const row = rows[0];
  if (!row) throw new DbError('mentors contact update returned no row', 500, rows);
  return toMentor(row);
}

/**
 * Mentors whose SYNC account still hasn't been made -- the backfill's working
 * set. SYNC being down when a mentor is added must not block adding them, so
 * the account is retried here instead.
 */
export async function listMentorsAwaitingSync(): Promise<DbMentor[]> {
  const params = new URLSearchParams({
    select: '*',
    sync_user_id: 'is.null',
    // A row with no phone number can never get a SYNC account (it is what the
    // account is keyed on), so it is not work -- editing a seed mentor's intro
    // writes such a row, and it would otherwise be retried on every pass.
    phone: 'not.is.null',
    order: 'created_at.asc',
  });
  const rows = await call<DbMentorRow[]>('GET', `/mentors?${params}`);
  return rows.map(toMentor);
}

/** Record the outcome of making a mentor's SYNC account. */
export async function updateMentorSync(
  id: string,
  patch: { syncUserId?: string | null; syncError?: string | null }
): Promise<void> {
  const body: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.syncUserId !== undefined) body.sync_user_id = patch.syncUserId;
  if (patch.syncError !== undefined) body.sync_error = patch.syncError;
  await call('PATCH', `/mentors?id=eq.${encodeURIComponent(id)}`, {
    body,
    prefer: 'return=minimal',
  });
}

// ---------------------------------------------------------------------------
// queued_actions -- follow-up lined up before the family has joined.

export type QueuedStatus = 'QUEUED' | 'SENT' | 'FAILED' | 'CANCELLED';

export interface QueuedAction {
  id: string;
  caseId: string;
  position: number;
  kind: ActionKind;
  params: Record<string, unknown>;
  status: QueuedStatus;
  caseActionId: string | null;
  queuedBy: string | null;
  error: string | null;
  attempts: number;
  sentAt: Date | null;
  createdAt: Date;
}

interface QueuedActionRow {
  id: string;
  case_id: string;
  position: number;
  kind: ActionKind;
  params: Record<string, unknown> | null;
  status: QueuedStatus;
  case_action_id: string | null;
  queued_by: string | null;
  error: string | null;
  attempts: number;
  sent_at: string | null;
  created_at: string;
}

function toQueued(row: QueuedActionRow): QueuedAction {
  return {
    id: row.id,
    caseId: row.case_id,
    position: row.position,
    kind: row.kind,
    params: row.params ?? {},
    status: row.status,
    caseActionId: row.case_action_id,
    queuedBy: row.queued_by,
    error: row.error,
    attempts: row.attempts,
    sentAt: date(row.sent_at),
    createdAt: new Date(row.created_at),
  };
}

/** Everything queued for one case, in the order it will run. */
export async function listQueuedForCase(caseId: string): Promise<QueuedAction[]> {
  const params = new URLSearchParams({
    select: '*',
    case_id: `eq.${caseId}`,
    order: 'position.asc,created_at.asc',
  });
  const rows = await call<QueuedActionRow[]>('GET', `/queued_actions?${params}`);
  return rows.map(toQueued);
}

export interface NewQueuedAction {
  kind: ActionKind;
  params: Record<string, unknown>;
  queuedBy?: string | null;
}

/**
 * Add one action to the end of a case's queue.
 *
 * The position is read then written rather than computed in SQL: PostgREST has
 * no expression inserts, the dashboard is the only writer, and two people
 * queuing on the same case in the same instant would at worst produce two rows
 * with the same position -- which the created_at tiebreak in the ordering
 * already handles.
 */
export async function enqueueAction(
  caseId: string,
  input: NewQueuedAction
): Promise<QueuedAction> {
  const existing = await listQueuedForCase(caseId);
  const position = existing.reduce((max, a) => Math.max(max, a.position), 0) + 1;

  const rows = await call<QueuedActionRow[]>('POST', '/queued_actions', {
    body: {
      case_id: caseId,
      position,
      kind: input.kind,
      params: input.params,
      queued_by: input.queuedBy ?? null,
    },
    prefer: 'return=representation',
  });
  const row = rows[0];
  if (!row) throw new DbError('queued_actions insert returned no row', 500, rows);
  return toQueued(row);
}

/**
 * Cases with something still queued, and which are past AWAITING_JOIN -- the
 * runner's working set. The embedded stage filter does the gating in one query
 * rather than fetching every queue and discarding most of them.
 */
export async function listCasesWithQueue(): Promise<string[]> {
  const params = new URLSearchParams();
  params.set('select', 'case_id,group_cases!inner(stage)');
  params.set('status', 'eq.QUEUED');
  params.set('group_cases.stage', 'neq.AWAITING_JOIN');
  params.set('group_cases.operations_stopped_at', 'is.null');
  params.set('order', 'position.asc');

  const rows = await call<{ case_id: string }[]>('GET', `/queued_actions?${params}`);
  return [...new Set(rows.map((r) => r.case_id))];
}

/**
 * Cases that already have an ADD_MENTOR row of any status.
 *
 * One request for the whole set, because the sheet intake asks this of every
 * case it looks at. Status is deliberately not filtered: a mentor introduction
 * that was queued and then cancelled, or that failed, was a decision someone
 * made, and the sheet must not quietly queue a second one behind it.
 */
export async function listCaseIdsWithMentorQueued(): Promise<Set<string>> {
  const params = new URLSearchParams({
    select: 'case_id',
    kind: 'eq.ADD_MENTOR',
  });
  const rows = await call<{ case_id: string }[]>('GET', `/queued_actions?${params}`);
  return new Set(rows.map((r) => r.case_id));
}

export interface QueuedPatch {
  status?: QueuedStatus;
  caseActionId?: string | null;
  error?: string | null;
  attempts?: number;
  sentAt?: Date | null;
}

export async function updateQueuedAction(
  id: string,
  patch: QueuedPatch
): Promise<QueuedAction> {
  const body: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) body.status = patch.status;
  if (patch.caseActionId !== undefined) body.case_action_id = patch.caseActionId;
  if (patch.error !== undefined) body.error = patch.error;
  if (patch.attempts !== undefined) body.attempts = patch.attempts;
  if (patch.sentAt !== undefined) body.sent_at = patch.sentAt?.toISOString() ?? null;

  const rows = await call<QueuedActionRow[]>(
    'PATCH',
    `/queued_actions?id=eq.${encodeURIComponent(id)}`,
    { body, prefer: 'return=representation' }
  );
  const row = rows[0];
  if (!row) throw new DbError(`queued_actions ${id} not found`, 404, rows);
  return toQueued(row);
}

/**
 * Claim a queued action for sending: QUEUED -> SENT is not it -- the send has
 * to happen first -- so this flips it out of QUEUED by bumping attempts under
 * a status filter, which is the compare-and-set that stops two ticks running
 * the same row. Returns null when someone else got there first.
 */
export async function claimQueuedAction(id: string, attempts: number): Promise<QueuedAction | null> {
  const rows = await call<QueuedActionRow[]>(
    'PATCH',
    `/queued_actions?id=eq.${encodeURIComponent(id)}&status=eq.QUEUED&attempts=eq.${attempts}`,
    {
      body: { attempts: attempts + 1, updated_at: new Date().toISOString() },
      prefer: 'return=representation',
    }
  );
  return rows[0] ? toQueued(rows[0]) : null;
}

/** Remove a queued action that hasn't run. Sent ones are history, not queue. */
export async function cancelQueuedAction(caseId: string, id: string): Promise<boolean> {
  const rows = await call<QueuedActionRow[]>(
    'PATCH',
    `/queued_actions?id=eq.${encodeURIComponent(id)}&case_id=eq.${encodeURIComponent(caseId)}&status=eq.QUEUED`,
    { body: { status: 'CANCELLED', updated_at: new Date().toISOString() }, prefer: 'return=representation' }
  );
  return rows.length > 0;
}

/**
 * Cancel everything still queued for a case, in one request.
 *
 * Used by the stop switch. SENT and FAILED rows are left alone: they are the
 * record of what happened, and rewriting them would erase it. Returns how many
 * rows were actually cancelled.
 */
export async function cancelQueuedActionsForCase(caseId: string): Promise<number> {
  const rows = await call<QueuedActionRow[]>(
    'PATCH',
    `/queued_actions?case_id=eq.${encodeURIComponent(caseId)}&status=eq.QUEUED`,
    {
      body: { status: 'CANCELLED', updated_at: new Date().toISOString() },
      prefer: 'return=representation',
    }
  );
  return rows.length;
}

/**
 * Release the intake students owned by a case that will never run again.
 *
 * REMOVED rows remain as history, but no longer satisfy the partial unique
 * index that permits an intake student in only one active project flow. This
 * operation is intentionally idempotent so an already-stopped case can be
 * repaired safely by calling the stop endpoint again.
 */
export async function releaseCaseStudents(caseId: string): Promise<number> {
  const now = new Date().toISOString();
  const rows = await call<CaseStudentRow[]>(
    'PATCH',
    `/case_students?case_id=eq.${encodeURIComponent(caseId)}&status=eq.ACTIVE`,
    {
      body: {
        status: 'REMOVED',
        is_primary: false,
        removed_at: now,
        updated_at: now,
      },
      prefer: 'return=representation',
    }
  );
  return rows.length;
}

// ---------------------------------------------------------------------------
// The stop switch
// ---------------------------------------------------------------------------

/**
 * Stop every automation for one case, for good.
 *
 * The timestamp is written under `operations_stopped_at is null`, which makes
 * it a compare-and-set: a case that is already stopped comes back with no row,
 * and the caller reports the original stop rather than overwriting who stopped
 * it and when. Returns null in that case.
 *
 * Cancelling the queue is a separate step and is done by the caller *after*
 * this succeeds, so the flag -- the thing every job reads -- is set first. If
 * the cancel then fails, the queue runner still skips the case, because its
 * working set already excludes it.
 */
export async function stopCase(
  id: string,
  by: string | null,
  reason: string | null
): Promise<GroupCase | null> {
  const rows = await call<GroupCaseRow[]>(
    'PATCH',
    `/group_cases?id=eq.${encodeURIComponent(id)}&operations_stopped_at=is.null`,
    {
      body: {
        operations_stopped_at: new Date().toISOString(),
        operations_stopped_by: by,
        operations_stopped_reason: reason,
        updated_at: new Date().toISOString(),
      },
      prefer: 'return=representation',
    }
  );
  return rows[0] ? toCase(rows[0]) : null;
}

// ---------------------------------------------------------------------------
// Assessment completions -- which (case, assessment) pairs have been submitted
// (their email showed up in the response sheet) and announced in Slack.

export type AssessmentKind = 'CS_ASSESSMENT' | 'PROTOTYPING_ASSESSMENT';

export interface SentAssessment {
  caseId: string;
  kind: AssessmentKind;
  sentAt: Date;
}

/**
 * The assessments that were actually sent (action status OK) on or after
 * `since` -- the working set the completion cron checks. Newest first.
 */
export async function listSentAssessments(since: Date): Promise<SentAssessment[]> {
  const params = new URLSearchParams({
    select: 'case_id,kind,created_at',
    kind: 'in.(CS_ASSESSMENT,PROTOTYPING_ASSESSMENT)',
    status: 'eq.OK',
    created_at: `gte.${since.toISOString()}`,
    order: 'created_at.desc',
  });
  const rows = await call<
    { case_id: string; kind: AssessmentKind; created_at: string }[]
  >('GET', `/case_actions?${params}`);
  return rows.map((r) => ({
    caseId: r.case_id,
    kind: r.kind,
    sentAt: new Date(r.created_at),
  }));
}

/** The (case_id|kind) pairs already recorded as completed, for a quick lookup. */
export async function listCompletedAssessmentKeys(): Promise<Set<string>> {
  const rows = await call<{ case_id: string; kind: AssessmentKind }[]>(
    'GET',
    '/assessment_completions?select=case_id,kind'
  );
  return new Set(rows.map((r) => `${r.case_id}|${r.kind}`));
}

/**
 * Record a completion. Returns true only when this is the first time (the row
 * was inserted), so the caller announces it in Slack exactly once. A second
 * call for the same (case, kind) hits the primary key and is ignored.
 */
export async function recordAssessmentCompletion(
  caseId: string,
  kind: AssessmentKind,
  studentEmail: string | null
): Promise<boolean> {
  const rows = await call<{ case_id: string }[]>(
    'POST',
    '/assessment_completions?on_conflict=case_id,kind',
    {
      body: { case_id: caseId, kind, student_email: studentEmail },
      prefer: 'return=representation,resolution=ignore-duplicates',
    }
  );
  return rows.length > 0;
}

/** Cheapest query that proves the API, the key and the tables all work. */
export async function ping(): Promise<void> {
  await call('GET', '/group_cases?select=id&limit=1');
}
