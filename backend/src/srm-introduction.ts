import { performAction } from './cases';
import { config } from './config';
import * as db from './db';
import * as periskope from './periskope';
import * as sync from './sync';

const digits = (phone: string | null) => (phone ?? '').replace(/\D/g, '');

export async function runSrmIntroductions() {
  if (!sync.syncConfigured() || config.srm.people.some((srm) => !srm.phone) ||
      !config.srm.riyaEmail || !config.srm.rashiEmail) {
    return { skipped: 'SYNC, both SRM phone numbers, SRM_RIYA_EMAIL and SRM_RASHI_EMAIL must be configured' };
  }
  const candidates = await db.listSrmIntroductionCandidates();
  const byCase = new Map<string, db.CaseStudent[]>();
  for (const student of candidates) {
    const roster = byCase.get(student.caseId) ?? [];
    roster.push(student);
    byCase.set(student.caseId, roster);
  }

  let introduced = 0;
  for (const [caseId, students] of byCase) {
    try {
      for (const student of students) {
        await db.rescheduleSrmIntroduction(student.id, new Date(Date.now() + 5 * 60_000));
      }
      const groupCase = await db.findCaseById(caseId);
      if (!groupCase || groupCase.operationsStoppedAt || groupCase.stage === 'AWAITING_JOIN') continue;
      if (await db.welcomePending(groupCase.chatId)) continue;
      const groupId = await sync.findGroupIdByJid(groupCase.chatId);
      if (!groupId) continue;
      const members = new Set(await periskope.getChatMemberPhones(groupCase.chatId));
      const ready: Array<{ roster: db.CaseStudent; syncId: string }> = [];
      for (const student of students) {
        const phone = digits(student.studentPhone);
        const parentPhone = digits(student.parentPhone);
        if (!members.has(phone) || (parentPhone && !members.has(parentPhone))) continue;
        try {
          ready.push({ roster: student, syncId: await sync.resolveSrmStudent(groupId, phone, student.studentEmail) });
        } catch (err) {
          console.error(`[SRM roster ${student.id}] SYNC identity lookup failed:`, err);
        }
      }
      if (!ready.length) continue;
      const ids = [...new Set(ready.map(({ syncId }) => syncId))];
      const assignments = await sync.assignStudentSrms(groupId, ids);
      const shared = (await db.listCaseStudents(caseId)).length > 1;
      for (const { roster, syncId } of ready) {
        try {
          const assignment = assignments.find((row) => row.student_id === syncId);
          if (!assignment) throw new Error('SYNC did not return an SRM assignment');
          if (assignment.needs_intro) {
            if (!assignment.srm_name) throw new Error('SYNC did not resolve the assigned SRM');
            const result = await performAction({
              case: groupCase,
              action: {
                kind: 'INTRODUCE_SRM',
                srm: assignment.srm_name,
                ...(shared ? { studentName: roster.studentName } : {}),
              },
              actor: 'automatic-srm-introduction',
              idempotencyKey: `auto-srm:${syncId}`,
              retryFailedSrmIntroduction: true,
            });
            if (result.action.status !== 'OK') continue;
            await sync.finishStudentSrmIntro(groupId, syncId);
            if (!result.replayed) introduced++;
          }
          await db.rescheduleSrmIntroduction(roster.id, null);
        } catch (err) {
          console.error(`[SRM roster ${roster.id}] introduction failed:`, err);
        }
      }
    } catch (err) {
      console.error(`[SRM case ${caseId}] reconciliation failed:`, err);
    }
  }
  return { candidates: candidates.length, introduced };
}
