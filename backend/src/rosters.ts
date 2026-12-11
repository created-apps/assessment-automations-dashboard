import { config } from './config';

export class RosterGroupError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'RosterGroupError';
  }
}

export interface CreateRosterRequest {
  intakeRowIds: string[];
  primaryIntakeRowId: string;
  programCode: 'PPP' | 'RBP' | 'CMP' | 'ENC';
  projectName?: string;
}

export interface CreatedRoster {
  case_registered: boolean;
  intake_row_ids: string[];
  primary_intake_row_id: string;
  group_request_id: string;
  chat_id: string;
  group_name: string;
  invite_link: string | null;
  supabase_group_id: string | null;
  warning?: string;
}

/** Ask the intake owner to atomically claim the rows and create one group. */
export async function createRosterGroup(input: CreateRosterRequest): Promise<CreatedRoster> {
  if (!config.intake.groupAutomationUrl) {
    throw new RosterGroupError(503, 'GROUP_AUTOMATIONS_URL is not configured');
  }
  let response: Response;
  try {
    response = await fetch(`${config.intake.groupAutomationUrl}/intake/create-roster-group`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authorization: `Bearer ${config.intake.secret}`,
      },
      body: JSON.stringify({
        intake_row_ids: input.intakeRowIds,
        primary_intake_row_id: input.primaryIntakeRowId,
        program_code: input.programCode,
        ...(input.projectName ? { project_name: input.projectName } : {}),
      }),
      signal: AbortSignal.timeout(config.intake.timeoutMs),
    });
  } catch (err) {
    throw new RosterGroupError(
      502,
      `Cannot reach group automation: ${err instanceof Error ? err.message : String(err)}`
    );
  }
  const text = await response.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? JSON.parse(text) as Record<string, unknown> : {};
  } catch {
    body = { error: text.slice(0, 300) };
  }
  if (!response.ok) {
    throw new RosterGroupError(
      response.status,
      typeof body.error === 'string' ? body.error : `Group automation returned ${response.status}`
    );
  }
  return body as unknown as CreatedRoster;
}

export interface ManualStudentRequest {
  student_name: string;
  student_email: string;
  student_phone: string;
  parent_name: string;
  parent_email: string;
  parent_phone: string;
  program_code: 'PPP' | 'RBP' | 'CMP' | 'ENC';
  program_label: string;
  project_name: string;
  project_title: string;
  project_description: string;
  curriculum_subject: string;
  poc_owner_id: string;
  mentor_name?: string;
  research_mentor_name?: string;
  group_exists: boolean;
  whatsapp_jid?: string;
  is_primary: boolean;
  actor: string;
}

async function manualCall<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!config.intake.groupAutomationUrl) {
    throw new RosterGroupError(503, 'GROUP_AUTOMATIONS_URL is not configured');
  }
  let response: Response;
  try {
    response = await fetch(`${config.intake.groupAutomationUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        authorization: `Bearer ${config.intake.secret}`,
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(config.intake.timeoutMs),
    });
  } catch (err) {
    throw new RosterGroupError(502, `Cannot reach group automation: ${err instanceof Error ? err.message : String(err)}`);
  }
  const text = await response.text();
  let body: unknown = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { error: text.slice(0, 300) }; }
  if (!response.ok) {
    const error = body && typeof body === 'object' && 'error' in body ? String((body as { error: unknown }).error) : `Group automation returned ${response.status}`;
    throw new RosterGroupError(response.status, error);
  }
  return body as T;
}

export const previewManualStudent = (input: ManualStudentRequest) =>
  manualCall<Record<string, unknown>>('/intake/manual-student/preview', { method: 'POST', body: JSON.stringify(input) });

export const createManualStudent = (input: ManualStudentRequest) =>
  manualCall<Record<string, unknown>>('/intake/manual-student', { method: 'POST', body: JSON.stringify(input) });

export const listManualStudents = () =>
  manualCall<Array<Record<string, unknown>>>('/intake/manual-students');

export const retryManualStudent = (id: string) =>
  manualCall<Record<string, unknown>>(`/intake/manual-students/${encodeURIComponent(id)}/retry`, { method: 'POST' });
