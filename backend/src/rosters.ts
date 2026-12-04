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
