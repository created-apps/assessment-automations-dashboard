import { randomBytes } from 'node:crypto';
import { config } from './config';
import * as cosmic from './cosmic';
import * as db from './db';
import * as periskope from './periskope';
import * as sync from './sync';

export async function sendPocGroupInvite(groupCase: db.GroupCase, owner: cosmic.PocOwner): Promise<string | null> {
  const phone = (owner.pocPhoneNumber ?? '').replace(/\D/g, '');
  if (!phone) return 'POC assigned. Their COSMIC profile needs a WhatsApp phone number to send the invite.';
  try {
    const inviteLink = groupCase.inviteLink || await db.findGroupInviteLink(groupCase.chatId);
    if (!inviteLink) return 'POC assigned. No WhatsApp invite link is saved for this group.';
    await periskope.sendMessage(
      `${phone}@c.us`,
      `Hi ${owner.name}, you’ve been assigned as the POC for ${groupCase.groupName}. Join the WhatsApp group here: ${inviteLink}`
    );
    return null;
  } catch (err) {
    console.error(`[${groupCase.id}] POC group invite failed:`, err);
    return 'POC assigned. WhatsApp could not send the group invite.';
  }
}

const escapeHtml = (value: string): string => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

async function linkPocMembership(groupCase: db.GroupCase, owner: cosmic.PocOwner): Promise<string | null> {
  if (!sync.syncConfigured()) return 'POC assigned. SYNC is unavailable for adding the group membership.';
  try {
    const groupId = groupCase.supabaseGroupId ?? await sync.findGroupIdByJid(groupCase.chatId);
    if (!groupId) return 'POC assigned. The group could not be found in SYNC.';
    const byPhone = await sync.findUserByPhone(sync.phoneDigits(owner.pocPhoneNumber ?? ''));
    const user = byPhone && byPhone.role !== 'student' && byPhone.role !== 'parent'
      ? byPhone
      : await sync.findPocByEmail(owner.email ?? '');
    if (!user) return 'POC assigned. No matching POC account was found in SYNC.';
    await sync.ensurePocMembership(user.id, groupId);
    return null;
  } catch (err) {
    console.error(`[${groupCase.id}] SYNC POC membership failed:`, err);
    return 'POC assigned. The SYNC group membership could not be updated.';
  }
}

export async function assignPocOwner(input: {
  caseId: string;
  pocOwnerId: string;
  answeredBy: string;
  token?: string;
}): Promise<{ case: db.GroupCase; owner: cosmic.PocOwner; assigned: boolean; membershipWarning?: string }> {
  const groupCase = await db.findCaseById(input.caseId);
  if (!groupCase) throw new Error('case not found');
  if (!groupCase.programCode) throw new Error('Choose a programme before assigning the POC owner');
  if (groupCase.stage === 'AWAITING_JOIN') {
    throw new Error('Wait until the family has joined and the welcome has been sent');
  }
  if (groupCase.operationsStoppedAt) throw new Error('Operations are stopped for this case');
  const owners = await cosmic.listPocOwners();
  const owner = owners.find((row) => row.id === input.pocOwnerId);
  if (!owner) throw new Error('POC owner must be Aashna, Dhruv, or Urja');

  if (groupCase.pocOwnerId) {
    const current = owners.find((row) => row.id === groupCase.pocOwnerId) ?? owner;
    return { case: groupCase, owner: current, assigned: false };
  }

  const claimed = await db.claimPocOwner(input.caseId, owner.id);
  const after = claimed ?? await db.findCaseById(input.caseId);
  if (!after) throw new Error('case vanished while assigning POC owner');

  let membershipWarning: string | null = null;
  if (claimed) {
    membershipWarning = await linkPocMembership(claimed, owner);
    await db.ensureProjectSetup(input.caseId);
    const request = input.token
      ? await db.findPocRequestByToken(input.token)
      : await db.findPocRequestByCase(input.caseId);
    if (request?.status === 'PENDING') {
      await db.answerPocRequest({
        token: request.token,
        pocOwnerId: owner.id,
        pocOwnerName: owner.name,
        answeredBy: input.answeredBy,
      });
    }
  }
  return { case: after, owner, assigned: Boolean(claimed), ...(membershipWarning ? { membershipWarning } : {}) };
}

async function sendEmail(to: string[], subject: string, html: string): Promise<boolean> {
  const { sendgridApiKey, fromEmail } = config.pocAssignment;
  if (!sendgridApiKey || !fromEmail) return false;
  try {
    const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authorization: `Bearer ${sendgridApiKey}`,
      },
      body: JSON.stringify({
        personalizations: [{ to: to.map((email) => ({ email })) }],
        from: { email: fromEmail },
        subject,
        content: [{ type: 'text/html', value: html }],
      }),
    });
    if (!res.ok) console.error(`SendGrid returned ${res.status}: ${(await res.text()).slice(0, 500)}`);
    return res.ok;
  } catch (err) {
    console.error('SendGrid request failed:', err);
    return false;
  }
}

function questionHtml(
  token: string,
  groupCase: db.GroupCase,
  owners: cosmic.PocOwner[]
): string {
  const base = config.pocAssignment.publicUrl;
  const details = [
    ['Student', groupCase.studentName],
    ['Email', groupCase.studentEmail],
    ['Phone', groupCase.studentPhone],
    ['Parent', [groupCase.parentName, groupCase.parentEmail, groupCase.parentPhone].filter(Boolean).join(' · ')],
    ['Programme', groupCase.programLabel ?? groupCase.programCode],
    ['Project', groupCase.projectName],
    ['WhatsApp group', groupCase.groupName],
  ].filter(([, value]) => value).map(([label, value]) =>
    `<tr><td style="padding:4px 12px 4px 0;color:#666;white-space:nowrap">${escapeHtml(label ?? '')}</td>` +
    `<td style="padding:4px 0"><strong>${escapeHtml(value ?? '')}</strong></td></tr>`
  ).join('');
  const buttons = owners.map((owner) => {
    const href = `${base}/poc-assignment/${encodeURIComponent(token)}/${encodeURIComponent(owner.id)}`;
    return `<a href="${escapeHtml(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:10px 22px;background:#000;color:#fff;text-decoration:none;font-weight:700;border-radius:2px">${escapeHtml(owner.name)}</a>`;
  }).join('');
  return `<p><strong>Who is the POC owner for this kid?</strong></p>
    <p>${escapeHtml(groupCase.studentName)} has joined and been welcomed, and their programme is confirmed. Their project has no POC owner yet.</p>
    <table style="border-collapse:collapse;font-size:14px;margin:16px 0">${details}</table>
    <p>Pick one:</p><p>${buttons}</p>
    <p style="color:#666;font-size:12px">You will get a confirmation page before anything is saved. The first confirmed answer is final — this student will not be asked about again.</p>`;
}

export async function runPocAssignmentEmails(): Promise<{
  eligible: number;
  sent: number;
  skipped: number;
  errors: number;
}> {
  const summary = { eligible: 0, sent: 0, skipped: 0, errors: 0 };
  const cfg = config.pocAssignment;
  if (!cfg.recipients.length || !cfg.publicUrl || !cfg.sendgridApiKey || !cfg.fromEmail || !config.cosmic.configured) {
    return summary;
  }
  const owners = await cosmic.listPocOwners();
  const cases = (await db.listCases()).filter((row) =>
    row.stage !== 'AWAITING_JOIN' &&
    row.programCode !== null &&
    row.pocOwnerId === null &&
    row.operationsStoppedAt === null
  );
  summary.eligible = cases.length;

  for (const groupCase of cases) {
    try {
      if (await db.findPocRequestByCase(groupCase.id)) {
        summary.skipped += 1;
        continue;
      }
      const token = randomBytes(32).toString('base64url');
      const request = await db.createPocRequest({
        caseId: groupCase.id,
        token,
        sentTo: cfg.recipients.join(','),
      });
      if (!request) {
        summary.skipped += 1;
        continue;
      }
      const ok = await sendEmail(
        cfg.recipients,
        `[Action needed] POC owner for ${groupCase.studentName}?`,
        questionHtml(token, groupCase, owners)
      );
      if (!ok) {
        await db.deletePocRequest(request.id);
        summary.errors += 1;
        continue;
      }
      summary.sent += 1;
    } catch (err) {
      summary.errors += 1;
      console.error(`[${groupCase.id}] POC assignment email failed:`, err);
    }
  }
  return summary;
}

export function confirmationPage(input: {
  token: string;
  owner: cosmic.PocOwner;
  groupCase: db.GroupCase;
}): string {
  return `<!doctype html><html><body style="font-family:sans-serif;max-width:640px;margin:48px auto;padding:0 20px">
    <h1>Confirm POC owner</h1>
    <p>Assign <strong>${escapeHtml(input.owner.name)}</strong> to <strong>${escapeHtml(input.groupCase.studentName)}</strong>?</p>
    <form method="post"><button style="padding:10px 16px">Confirm assignment</button></form>
    <p>The first confirmed answer is final.</p>
  </body></html>`;
}

export function outcomePage(message: string): string {
  return `<!doctype html><html><body style="font-family:sans-serif;max-width:640px;margin:48px auto;padding:0 20px"><h1>${escapeHtml(message)}</h1></body></html>`;
}
