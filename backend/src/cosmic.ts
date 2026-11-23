import { config } from './config';

export interface PocOwner {
  id: string;
  name: string;
  email: string | null;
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

async function get(path: string, retry = true): Promise<unknown> {
  const bearer = token ?? await login();
  const res = await fetch(`${config.cosmic.baseUrl}/api/v1${path}`, {
    headers: { authorization: `Bearer ${bearer}` },
  });
  if (res.status === 401 && retry) {
    token = null;
    await login();
    return get(path, false);
  }
  const text = await res.text();
  if (!res.ok) throw new Error(`COSMIC GET ${path} returned ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

/** Only the three agreed POCs are exposed, regardless of other active rows. */
export async function listPocOwners(): Promise<PocOwner[]> {
  const rows = await get('/poc-owners/') as Array<{
    id: string;
    name: string;
    email?: string | null;
    active?: boolean;
  }>;
  return rows
    .filter((row) => row.active !== false && ALLOWED.has(row.name.trim().split(/\s+/)[0]!.toLowerCase()))
    .map((row) => ({ id: row.id, name: row.name, email: row.email ?? null }));
}
