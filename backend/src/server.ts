import express from 'express';
import { z } from 'zod';
import { config } from './config';
import * as db from './db';
import { openCase, performAction, registerCase } from './cases';
import { api } from './api';
import { startScheduler } from './scheduler';
import { refreshMentors } from './mentors';
import * as cosmic from './cosmic';
import * as pocAssignment from './poc-assignment';
import * as researchMentor from './research-mentor';

const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

/** Public confirmation page linked from the POC-owner email. */
app.get('/poc-assignment/:token/:ownerId', async (req, res) => {
  try {
    const request = await db.findPocRequestByToken(req.params.token);
    if (!request) return res.status(404).send(pocAssignment.outcomePage('This link is not valid.'));
    const groupCase = await db.findCaseById(request.caseId);
    const owner = (await cosmic.listPocOwners()).find((row) => row.id === req.params.ownerId);
    if (!groupCase || !owner) return res.status(404).send(pocAssignment.outcomePage('This choice is not available.'));
    if (groupCase.pocOwnerId || request.status !== 'PENDING') {
      return res.send(pocAssignment.outcomePage('A POC owner has already been assigned.'));
    }
    return res.send(pocAssignment.confirmationPage({ token: req.params.token, owner, groupCase }));
  } catch (err) {
    console.error('POC confirmation page failed:', err);
    return res.status(500).send(pocAssignment.outcomePage('The confirmation page could not be loaded.'));
  }
});

app.post('/poc-assignment/:token/:ownerId', async (req, res) => {
  try {
    const request = await db.findPocRequestByToken(req.params.token);
    if (!request) return res.status(404).send(pocAssignment.outcomePage('This link is not valid.'));
    const result = await pocAssignment.assignPocOwner({
      caseId: request.caseId,
      pocOwnerId: req.params.ownerId,
      answeredBy: 'email',
      token: req.params.token,
    });
    return res.send(pocAssignment.outcomePage(
      result.assigned
        ? `${result.owner.name} is now the POC owner.${result.membershipWarning ? ` ${result.membershipWarning}` : ''}`
        : 'A POC owner had already been assigned; nothing changed.'
    ));
  } catch (err) {
    console.error('POC confirmation failed:', err);
    return res.status(500).send(pocAssignment.outcomePage('The assignment could not be saved.'));
  }
});

// Everything the operations dashboard reads and writes.
app.use('/api', api);

app.get('/health', async (_req, res) => {
  try {
    await db.ping();
    return res.json({ ok: true });
  } catch (err) {
    console.error('healthcheck failed:', err);
    return res.status(503).json({ ok: false, error: 'database unreachable' });
  }
});

const intakeSchema = z.object({
  chat_id: z.string().trim().min(1),
  group_name: z.string().trim().min(1),
  student_name: z.string().trim().min(1),
  student_phone: z.string().trim().optional(),
  student_email: z.string().trim().optional(),
  parent_name: z.string().trim().optional(),
  parent_phone: z.string().trim().optional(),
  parent_email: z.string().trim().optional(),
  project_name: z.string().trim().optional(),
  program_code: z.enum(['PPP', 'RBP', 'CMP', 'ENC']).optional(),
  program_label: z.string().trim().optional(),
  source: z.string().trim().optional(),
  sheet_row: z.number().int().positive().optional(),
  group_request_id: z.string().trim().optional(),
  supabase_group_id: z.string().trim().optional(),
  invite_link: z.string().trim().optional(),
  // The Drive folder intake made alongside the group, if it managed to.
  drive_folder_id: z.string().trim().optional(),
  drive_folder_url: z.string().trim().optional(),
  students: z.array(z.object({
    intake_row_id: z.string().trim().min(1),
    student_name: z.string().trim().min(1),
    student_phone: z.string().trim().optional(),
    student_email: z.string().trim().optional(),
    parent_name: z.string().trim().optional(),
    parent_phone: z.string().trim().optional(),
    parent_email: z.string().trim().optional(),
    is_primary: z.boolean(),
  })).min(1).optional(),
  attach_to_existing_roster: z.boolean().optional(),
  manual_setup: z.object({
    actor: z.string().trim().min(1),
    poc_owner_id: z.string().uuid(),
    mentor_name: z.string().nullable(),
    research_mentor_name: z.string().nullable(),
    project_title: z.string().trim().min(1),
    project_description: z.string().trim().min(1),
    curriculum_subject: z.string().trim().min(1),
  }).optional(),
});

async function saveIntakeRoster(
  caseId: string,
  body: z.infer<typeof intakeSchema>,
  caseCreated: boolean,
): Promise<void> {
  const roster = body.students?.length
    ? body.students.map((student) => ({
        intakeRowId: student.intake_row_id,
        studentName: student.student_name,
        studentPhone: student.student_phone ?? null,
        studentEmail: student.student_email ?? null,
        parentName: student.parent_name ?? null,
        parentPhone: student.parent_phone ?? null,
        parentEmail: student.parent_email ?? null,
        isPrimary: student.is_primary,
      }))
    : [{
        intakeRowId: null,
        studentName: body.student_name,
        studentPhone: body.student_phone ?? null,
        studentEmail: body.student_email ?? null,
        parentName: body.parent_name ?? null,
        parentPhone: body.parent_phone ?? null,
        parentEmail: body.parent_email ?? null,
        isPrimary: true,
      }];
  if (body.attach_to_existing_roster && !caseCreated) {
    for (const student of roster) await db.addCaseStudent(caseId, student);
    return;
  }
  if (body.attach_to_existing_roster && caseCreated && !roster.some((student) => student.isPrimary)) {
    roster[0]!.isPrimary = true;
  }
  if (roster.filter((student) => student.isPrimary).length !== 1) {
    throw new Error('Exactly one roster student must be primary');
  }
  await db.upsertCaseStudents(caseId, roster);
}

async function applyManualSetup(
  caseId: string,
  body: z.infer<typeof intakeSchema>,
  joined: boolean,
): Promise<void> {
  const setup = body.manual_setup;
  if (!setup) return;
  let groupCase = await db.findCaseById(caseId);
  if (!groupCase) return;

  if (!groupCase.pocOwnerId) {
    await pocAssignment.assignPocOwner({
      caseId,
      pocOwnerId: setup.poc_owner_id,
      answeredBy: setup.actor,
    });
    groupCase = (await db.findCaseById(caseId)) ?? groupCase;
  }
  if (groupCase.programCode !== 'CMP') {
    const existing = await db.findProjectSetup(caseId);
    await db.upsertProjectSetup(caseId, {
      projectTitle: existing?.projectTitle ?? setup.project_title,
      projectDescription: existing?.projectDescription ?? setup.project_description,
      curriculumSubject: existing?.curriculumSubject ?? setup.curriculum_subject,
      submittedBy: existing?.submittedBy ?? setup.actor,
    });
  }
  if (!joined) return;

  groupCase = (await db.findCaseById(caseId)) ?? groupCase;
  if (setup.mentor_name && groupCase.programCode !== 'CMP' && !groupCase.mentorName && !groupCase.pendingMentorName) {
    await performAction({
      case: groupCase,
      action: { kind: 'ADD_MENTOR', mentor: setup.mentor_name },
      actor: setup.actor,
      idempotencyKey: `manual-student:${caseId}:mentor:${setup.mentor_name}`,
    });
  }
  groupCase = (await db.findCaseById(caseId)) ?? groupCase;
  if (groupCase.programCode === 'RBP' && setup.research_mentor_name &&
      !groupCase.researchMentorName && !groupCase.pendingResearchMentorName) {
    await researchMentor.assignResearchMentor({
      caseId,
      mentorName: setup.research_mentor_name,
    });
  }
}

/**
 * POST /group-created
 *
 * Called by the group-creation service once a WhatsApp group exists. Stores
 * the group with everything known about it and opens the Slack thread that
 * decides what happens next.
 */
/**
 * POST /group-registered
 *
 * Called by the group-creation service the moment a WhatsApp group exists,
 * before anyone has joined it. Records the case so the project shows on the
 * dashboard -- and so its title and description can be filled in -- while the
 * family is still holding an invite link.
 *
 * No Slack thread is opened: there is nothing to decide until they join, and
 * that is what POST /group-created does when they do. Safe to call repeatedly.
 */
app.post('/group-registered', async (req, res) => {
  const auth = req.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (token !== config.intake.secret) {
    return res.status(401).json({ ok: false, error: 'bad or missing token' });
  }

  const parsed = intakeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'Invalid request body',
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
  }

  const body = parsed.data;

  try {
    const result = await registerCase({
      chatId: body.chat_id,
      groupName: body.group_name,
      studentName: body.student_name,
      studentPhone: body.student_phone ?? null,
      studentEmail: body.student_email ?? null,
      parentName: body.parent_name ?? null,
      parentPhone: body.parent_phone ?? null,
      parentEmail: body.parent_email ?? null,
      projectName: body.project_name ?? null,
      programCode: body.program_code ?? null,
      programLabel: body.program_label ?? null,
      source: body.source ?? null,
      sheetRow: body.sheet_row ?? null,
      groupRequestId: body.group_request_id ?? null,
      supabaseGroupId: body.supabase_group_id ?? null,
      inviteLink: body.invite_link ?? null,
      driveFolderId: body.drive_folder_id ?? null,
      driveFolderUrl: body.drive_folder_url ?? null,
      payload: body,
      preserveExistingIdentity: body.attach_to_existing_roster ?? false,
    });
    await saveIntakeRoster(result.case.id, body, result.created);
    await applyManualSetup(result.case.id, body, false);

    return res.status(result.created ? 201 : 200).json({
      ok: true,
      created: result.created,
      case_id: result.case.id,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('group-registered failed:', err);
    // 5xx on purpose: the caller should retry, and registerCase is a no-op the
    // second time round.
    return res.status(502).json({ ok: false, error: message });
  }
});

app.post('/group-created', async (req, res) => {
  const auth = req.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (token !== config.intake.secret) {
    return res.status(401).json({ ok: false, error: 'bad or missing token' });
  }

  const parsed = intakeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: 'Invalid request body',
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
  }

  const body = parsed.data;

  try {
    const result = await openCase({
      chatId: body.chat_id,
      groupName: body.group_name,
      studentName: body.student_name,
      studentPhone: body.student_phone ?? null,
      studentEmail: body.student_email ?? null,
      parentName: body.parent_name ?? null,
      parentPhone: body.parent_phone ?? null,
      parentEmail: body.parent_email ?? null,
      projectName: body.project_name ?? null,
      programCode: body.program_code ?? null,
      programLabel: body.program_label ?? null,
      source: body.source ?? null,
      sheetRow: body.sheet_row ?? null,
      groupRequestId: body.group_request_id ?? null,
      supabaseGroupId: body.supabase_group_id ?? null,
      inviteLink: body.invite_link ?? null,
      payload: body,
      preserveExistingIdentity: body.attach_to_existing_roster ?? false,
    });
    await saveIntakeRoster(result.case.id, body, result.created);
    await applyManualSetup(result.case.id, body, true);

    return res.status(result.created ? 201 : 200).json({
      ok: true,
      created: result.created,
      case_id: result.case.id,
      slack_thread_ts: result.case.slackThreadTs,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('group-created failed:', err);
    // 5xx on purpose: the caller should retry, and openCase is safe to replay.
    return res.status(502).json({ ok: false, error: message });
  }
});

async function main() {
  // Fail at boot rather than on the first request if the tables are missing or
  // the service key is wrong.
  await db.ping();

  const server = app.listen(config.port, () => {
    console.log(`POST http://localhost:${config.port}/group-created`);
    console.log(`GET  http://localhost:${config.port}/api/cases/summaries`);
    console.log(`Slack channel (nudges only): ${config.slack.channel}`);
    if (!config.dashboard.url) {
      console.warn(
        'DASHBOARD_URL is not set -- Slack nudges will name the dashboard ' +
          'but cannot link to the group'
      );
    }
  });

  startScheduler();

  // Warm the dashboard-added mentors into the in-memory cache, then keep it
  // fresh. Adding a mentor refreshes this immediately; the timer is a backstop.
  void refreshMentors();
  setInterval(() => void refreshMentors(), 5 * 60 * 1000);

  // Nothing to close but the listener: storage is stateless HTTP now, so
  // there is no connection pool to drain.
  const shutdown = (signal: string) => {
    console.log(`\n${signal} -- shutting down`);
    server.close();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
