import { createHash } from 'node:crypto';
import { db } from '../config/firebase.js';
import { logger } from '../config/logger.js';
import { clientCanSeeMatter, professionalCanSee } from './tasks.controller.js';
import { DOCS_SUB } from './documents.controller.js';
import { MESSAGES_SUB } from './messages.controller.js';
import { noteReads } from '../middleware/readMeter.middleware.js';

/**
 * #431: GET /api/tasks/:taskId/version: a cheap "has anything changed?" check for
 * the matter page.
 *
 * The page used to reload the whole matter (every step, names, annotations) and
 * its whole history every 10 s. It now polls this instead and reloads a part only
 * when that part's fingerprint moved. Cost: the matter document, one step, and
 * three count() aggregates (1 read each up to 1,000 entries): about 5 reads,
 * against roughly 40 for one full reload.
 *
 * Fingerprints are opaque hashes, so no count or internal timestamp is exposed;
 * a client learns only that something on their own matter changed.
 */
const fingerprint = (...parts) =>
  createHash('sha1').update(parts.map((p) => String(p ?? '')).join('|')).digest('base64url').slice(0, 16);

export async function countOf(query) {
  const snap = await query.count().get();
  return snap.data().count;
}

/** Pure: the four fingerprints from what was read. Exported for tests. */
export function versionFrom({ task, lastStepUpdatedAt, eventsCount, documentsCount, messagesCount }) {
  return {
    matter: fingerprint(task.updatedAt, lastStepUpdatedAt, task.status, task.currentStepNumber),
    events: fingerprint(eventsCount),
    documents: fingerprint(documentsCount, task.docsChangedAt),
    messages: fingerprint(messagesCount, task.messagesChangedAt),
  };
}

export async function getTaskVersion(req, res) {
  try {
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const snap = await taskRef.get();
    if (!snap.exists) return res.status(404).json({ message: 'Task not found' });
    const task = snap.data();
    // Same access rule as GET /api/tasks/:taskId.
    if (req.user.role === 'client' && !clientCanSeeMatter(req.user, task)) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    if (req.user.role === 'professional' && !professionalCanSee(task, req.user.uid)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    const [lastStep, eventsCount, documentsCount, messagesCount] = await Promise.all([
      taskRef.collection('steps').orderBy('updatedAt', 'desc').limit(1).get()
        .then((s) => (s.empty ? null : s.docs[0].get('updatedAt'))),
      countOf(taskRef.collection('events')),
      countOf(taskRef.collection(DOCS_SUB)),
      countOf(taskRef.collection(MESSAGES_SUB)),
    ]);

    noteReads(req, 5);
    res.json(versionFrom({ task, lastStepUpdatedAt: lastStep, eventsCount, documentsCount, messagesCount }));
  } catch (err) {
    logger.error({ err, taskId: req.params.taskId }, 'getTaskVersion error');
    res.status(500).json({ message: 'Could not check the matter for changes.' });
  }
}
