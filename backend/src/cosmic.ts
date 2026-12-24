import { config } from './config';

export interface PocOwner {
  id: string;
  name: string;
  email: string | null;
  pocPhoneNumber?: string | null;
}

const ALLOWED = new Set(['aashna', 'dhruv', 'urja']);
let token: string | null = null;

async function login(): Promise<string> {
  if (!config.cosmic.configured) throw new Error('COSMIC is not configured');
  const res = await fetch(`${config.cosmic.baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: config.cosmic.adminEmail,
      password: config.cosmic.adminPassword,
    }),
  });
  if (!res.ok) throw new Error(`COSMIC login returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json() as { access_token?: string };
  if (!data.access_token) throw new Error('COSMIC login returned no access_token');
  token = data.access_token;
  return token;
}

export class CosmicApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function cosmicRequest<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const bearer = token ?? await login();
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${bearer}`);
  const res = await fetch(`${config.cosmic.baseUrl}/api/v1${path}`, {
    ...init, headers,
  });
  if (res.status === 401 && retry) {
    token = null;
    return cosmicRequest(path, init, false);
  }
  const text = await res.text();
  if (!res.ok) {
    let detail: unknown;
    try { detail = JSON.parse(text)?.detail; } catch { /* The gateway did not return JSON. */ }
    throw new CosmicApiError(res.status, typeof detail === 'string'
      ? detail
      : `COSMIC returned ${res.status} for ${path}`);
  }
  return (text ? JSON.parse(text) : null) as T;
}

function get(path: string): Promise<unknown> {
  return cosmicRequest(path);
}

/** Only the three agreed POCs are exposed, regardless of other active rows. */
export async function listPocOwners(): Promise<PocOwner[]> {
  const rows = await get('/poc-owners/') as Array<{
    id: string;
    name: string;
    email?: string | null;
    poc_phone_number?: string | null;
    active?: boolean;
  }>;
  return rows
    .filter((row) => row.active !== false && ALLOWED.has(row.name.trim().split(/\s+/)[0]!.toLowerCase()))
    .map((row) => ({ id: row.id, name: row.name, email: row.email ?? null, pocPhoneNumber: row.poc_phone_number ?? null }));
}

export interface CosmicIdentityCheck {
  matches: Array<{ id: string; email: string | null; phone: string | null; name: string }>;
  reusable: boolean;
  splitIdentity: boolean;
  nonStudentUsers: Array<{ id: string; email: string; role: string }>;
  blocked: boolean;
}

const phoneDigits = (value: unknown) => String(value ?? '').replace(/\D/g, '');

/** Read-only preflight. Actual student creation remains in project setup. */
export async function inspectStudentIdentity(email: string, phone: string): Promise<CosmicIdentityCheck> {
  const params = new URLSearchParams({ email: email.trim(), phone: phoneDigits(phone) });
  const result = await get(`/students/identity-check?${params}`) as {
    matches?: Array<{ id: string; email?: string | null; phone?: string | null; whatsapp_phone?: string | null; first_name?: string | null; last_name?: string | null }>;
    reusable?: boolean;
    split_identity?: boolean;
    non_student_users?: Array<{ id: string; email: string; role: string }>;
    blocked?: boolean;
  };
  const rows = result.matches ?? [];
  return {
    matches: rows.map((row) => ({
      id: row.id,
      email: row.email ?? null,
      phone: row.phone ?? row.whatsapp_phone ?? null,
      name: [row.first_name, row.last_name].filter(Boolean).join(' ') || row.email || row.id,
    })),
    reusable: Boolean(result.reusable),
    splitIdentity: Boolean(result.split_identity),
    nonStudentUsers: result.non_student_users ?? [],
    blocked: Boolean(result.blocked),
  };
}
