/**
 * Story 48.9 (LT #398, 12 Dec) — staff save the values a task records
 * (filing dates, PR / acknowledgement numbers; `step.recordFields` in the
 * service's workflow, rules in shared/workflows/recordFields.js).
 *
 * PUT /api/tasks/:taskId/steps/:stepNumber/values { values: { key: string | null } }
 *   route: the tasks router chain (verifyToken …) + requireRole('admin',
 *          'manager', 'team_member') + validate(recordedValuesSchema)
 *   here:  a team member only on a matter they own or hold a task of (the same
 *          rule as a filing date); only a task the matter has reached (active
 *          or completed); only the task's own fields; a date must be a date.
 *
 * Writes, in one transaction: the step's
 * `recordedValues`, a staff-only VALUES_SET history event (who, from, to) and
 * the matter's `updatedAt`. Worksheets "Filled from" a value follow on their
 * next sync. Never visible to the client (CLIENT_STEP_HIDDEN).
 */
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../config/firebase.js';
import { logger } from '../config/logger.js';
import { logValue } from '../utils/sanitize.js';
import { canCorrectFiledOn } from '../services/gstReturnSheet.service.js';
import { getCompiledById } from '../services/workflowDefinitions.service.js';
import { checkRecordedValues, recordedValuesComment } from '../../../shared/workflows/recordFields.js';

const fail = (status, message) => Object.assign(new Error(message), { status });
const REACHED = new Set(['active', 'completed']);

export async function saveRecordedValues(req, res) {
  try {
    const { taskId } = req.params;
    const stepNumber = Number(req.params.stepNumber);
    if (!Number.isInteger(stepNumber) || stepNumber < 1) return res.status(400).json({ message: 'Unknown task.' });
    const taskRef = db.collection('tasks').doc(taskId);
    const first = await taskRef.get();
    if (!first.exists) return res.status(404).json({ message: 'Matter not found' });
    const compiled = await getCompiledById(first.data().workflowDefinitionId).catch(() => null);
    const stepDef = compiled?.definition?.steps?.find((s) => s.stepNumber === stepNumber) ?? null;
    const check = checkRecordedValues(stepDef, req.body.values);
    if (!check.ok) return res.status(400).json({ message: check.message });

    const out = await db.runTransaction(async (tx) => {
      const snap = await tx.get(taskRef);
      if (!snap.exists) throw fail(404, 'Matter not found');
      const task = { id: snap.id, ...snap.data() };
      const stepDocs = (await tx.get(taskRef.collection('steps'))).docs;
      if (!canCorrectFiledOn(req.user, task, stepDocs.map((d) => d.data()))) {
        throw fail(403, 'Only staff working on this matter can save its values.');
      }
      const stepDoc = stepDocs.find((d) => d.data().stepNumber === stepNumber);
      if (!stepDoc || !REACHED.has(stepDoc.data().status)) throw fail(409, 'This task has not been reached yet.');
      const before = stepDoc.data().recordedValues ?? {};
      const comment = recordedValuesComment(stepDef, before, check.set);
      if (!comment) return { values: before, changed: false };

      const now = new Date().toISOString();
      const update = {};
      for (const [k, v] of Object.entries(check.set)) update[`recordedValues.${k}`] = v == null ? FieldValue.delete() : v;
      tx.update(stepDoc.ref, update);
      tx.set(taskRef.collection('events').doc(), {
        type: 'VALUES_SET',
        fromStep: stepNumber,
        toStep: stepNumber,
        comment,
        commentClientVisible: false,
        byUid: req.user.uid ?? null,
        byRole: req.user.role ?? null,
        at: now,
      });
      tx.update(taskRef, { updatedAt: now });
      const values = { ...before };
      for (const [k, v] of Object.entries(check.set)) { if (v == null) delete values[k]; else values[k] = v; }
      return { values, changed: true };
    });

    if (out.changed) logger.info({ taskId: logValue(taskId), stepNumber, actorUid: req.user.uid }, 'task values saved');
    res.json({ stepNumber, ...out });
  } catch (err) {
    if (err?.status && err.status < 500) return res.status(err.status).json({ message: err.message });
    logger.error({ err }, 'saveRecordedValues error');
    res.status(500).json({ message: 'Could not save the values' });
  }
}
