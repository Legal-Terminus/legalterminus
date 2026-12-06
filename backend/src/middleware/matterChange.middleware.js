import { db } from '../config/firebase.js';
import { logger } from '../config/logger.js';

/**
 * #431: after a successful write to a matter's documents or chat, stamp the matter
 * with when that part last changed (`docsChangedAt` / `messagesChangedAt`).
 *
 * The matter page asks GET /api/tasks/:taskId/version every 30 s and reloads the
 * documents or the chat only when its stamp moved, instead of re-reading every
 * document and message on a timer. A review, a visibility toggle or a remark
 * changes no count, so the stamp is what makes those visible to the other side.
 *
 * Registered on the route paths, so a new document or message route is covered
 * without remembering to call anything. Runs after the response, never delays it,
 * and a failure only costs freshness (the page's slow full poll still catches up).
 */
export const MATTER_CHANGE_FIELDS = Object.freeze({ documents: 'docsChangedAt', messages: 'messagesChangedAt' });

export function stampMatterOnWrite(field) {
  return (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    const taskId = req.params?.taskId; // read now: Express resets req.params per layer
    res.on('finish', () => {
      if (!taskId || res.statusCode >= 400) return;
      db.collection('tasks').doc(taskId)
        .update({ [field]: new Date().toISOString() })
        .catch((err) => logger.warn({ err: err?.message, taskId, field }, 'matter change stamp failed (non-fatal)'));
    });
    next();
  };
}
