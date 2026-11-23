import * as db from './db';
import * as periskope from './periskope';
import * as sync from './sync';
import * as templates from './templates';
import {
  afterMentorAssigned,
  mentorIsInGroup,
  mentorPhoneDigits,
  reportMentorWarnings,
  resolveOnSync,
} from './cases';
import { findMentor, introFor } from './mentors';

export class ResearchMentorRejected extends Error {}

async function deliver(
  groupCase: db.GroupCase,
  mentorName: string,
  variant: string | undefined,
  syncUserId: string | null
): Promise<db.GroupCase> {
  const match = findMentor(mentorName);
  if (match.status !== 'matched') throw new ResearchMentorRejected(`No unique mentor named "${mentorName}"`);
  await periskope.sendMessage(
    groupCase.chatId,
    templates.mentorIntroduction(introFor(match.best!.item, variant))
  );
  const updated = await db.updateCase(groupCase.id, {
    researchMentorName: match.best!.item.name,
    researchMentorSyncUserId: syncUserId,
    researchMentorIntroSentAt: new Date(),
    pendingResearchMentorName: null,
    pendingResearchMentorVariant: null,
    pendingResearchMentorSince: null,
  });
  await db.queueResearchSetup(groupCase.id);
  return updated;
}

export async function assignResearchMentor(input: {
  caseId: string;
  mentorName: string;
  variant?: string;
}): Promise<{ case: db.GroupCase; held: boolean; warnings: string[] }> {
  const groupCase = await db.findCaseById(input.caseId);
  if (!groupCase) throw new ResearchMentorRejected('case not found');
  if (groupCase.operationsStoppedAt) throw new ResearchMentorRejected('Operations are stopped for this case');
  if (groupCase.programCode !== 'RBP') throw new ResearchMentorRejected('Research mentors are only available for RBP');
  if (!groupCase.mentorIntroSentAt) throw new ResearchMentorRejected('Introduce the regular mentor first');

  const match = findMentor(input.mentorName);
  if (match.status !== 'matched') throw new ResearchMentorRejected(`No unique mentor named "${input.mentorName}"`);
  const mentor = match.best!.item;
  const resolved = await resolveOnSync(mentor);
  const newId = resolved.mentor?.id ?? null;

  // Replacing a research mentor removes only that research membership. The
  // original regular mentor remains linked and keeps Drive access.
  const oldId = groupCase.researchMentorSyncUserId;
  if (oldId && oldId !== newId && oldId !== groupCase.mentorSyncUserId && sync.syncConfigured()) {
    const groupId = await sync.findGroupIdByJid(groupCase.chatId);
    if (groupId) await sync.removeMentorMembership(oldId, groupId);
  }

  const warnings = await afterMentorAssigned(groupCase, mentor.name, resolved);
  const digits = mentorPhoneDigits(mentor, resolved);
  let inGroup = !digits;
  if (digits) {
    try {
      inGroup = await mentorIsInGroup(groupCase.chatId, digits);
    } catch (err) {
      warnings.push(`Could not read the group's members (${err instanceof Error ? err.message : String(err)}) -- the research introduction is held.`);
    }
  }
  await reportMentorWarnings(groupCase, warnings);

  const replacementCase = oldId !== newId
    ? await db.updateCase(groupCase.id, { previousResearchMentorSyncUserId: oldId })
    : groupCase;

  if (inGroup) {
    const updated = await deliver(replacementCase, mentor.name, input.variant, newId);
    return { case: updated, held: false, warnings };
  }

  const updated = await db.updateCase(groupCase.id, {
    previousResearchMentorSyncUserId: oldId,
    researchMentorName: mentor.name,
    researchMentorSyncUserId: newId,
    researchMentorIntroSentAt: null,
    pendingResearchMentorName: mentor.name,
    pendingResearchMentorVariant: input.variant ?? null,
    pendingResearchMentorSince: new Date(),
  });
  return { case: updated, held: true, warnings };
}

export async function runResearchMentorJoinCheck(): Promise<{
  waiting: number;
  introduced: number;
  stillOut: number;
  errors: number;
}> {
  const summary = { waiting: 0, introduced: 0, stillOut: 0, errors: 0 };
  const cases = await db.listCasesAwaitingResearchMentorJoin();
  summary.waiting = cases.length;
  for (const groupCase of cases) {
    try {
      const name = groupCase.pendingResearchMentorName!;
      const match = findMentor(name);
      if (match.status !== 'matched') throw new Error(`No unique mentor named "${name}"`);
      const resolution = await resolveOnSync(match.best!.item);
      const digits = mentorPhoneDigits(match.best!.item, resolution);
      if (!digits || !await mentorIsInGroup(groupCase.chatId, digits)) {
        summary.stillOut += 1;
        continue;
      }
      await db.updateCase(groupCase.id, { researchMentorJoinedAt: new Date() });
      await deliver(
        groupCase,
        name,
        groupCase.pendingResearchMentorVariant ?? undefined,
        groupCase.researchMentorSyncUserId
      );
      summary.introduced += 1;
    } catch (err) {
      summary.errors += 1;
      console.error(`[${groupCase.id}] research mentor join check failed:`, err);
    }
  }
  return summary;
}
