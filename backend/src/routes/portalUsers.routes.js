import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { createUserSchema, updateUserSchema, reassignWorkSchema, clientLoginSchema } from '../schemas/user.schema.js';
import { paginationSchema } from '../schemas/common.schema.js';
import {
  listUsers,
  listStaff,
  listPickable,
  clearStaffCache,
  getUserCounts,
  getUser,
  createUser,
  updateUser,
  removeUser,
  reassignUserWork,
  listClientLogins,
  addClientLogin,
  removeClientLogin,
} from '../controllers/portalUsers.controller.js';
import { sendUserSignInLink } from '../controllers/accountLinks.controller.js';
import { setClientRecurring } from '../controllers/recurring.controller.js';
import { clientRecurringSchema } from '../schemas/content.schema.js';

const router = Router();

// All user-management routes require authentication (BMAD architecture §3.5).
router.use(verifyToken);
// #431: the staff and picker lists are cached for 60 s. Any write through this
// router drops them once it has finished, so the change shows at once.
router.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') res.on('finish', clearStaffCache);
  next();
});

// Read + create + edit: admin and manager.
// NOTE: /counts must be registered before /:uid so it isn't captured as a uid.
router.get('/',        requireRole('admin', 'manager'), validate(paginationSchema, 'query'), listUsers);
// #431: staff only, cached 60 s: for assignee and professional pickers.
router.get('/staff',   requireRole('admin', 'manager'), listStaff);
router.get('/picker',  requireRole('admin', 'manager'), listPickable); // #431: Create Matter
router.get('/counts',  requireRole('admin', 'manager'), getUserCounts);
router.get('/:uid',    requireRole('admin', 'manager'), getUser);
router.post('/',       requireRole('admin', 'manager'), validate(createUserSchema), createUser);
router.patch('/:uid',  requireRole('admin', 'manager'), validate(updateUserSchema), updateUser);
// LT #398–#403: a client's schedule for one recurring service (GST included).
router.put('/:uid/recurring', requireRole('admin', 'manager'), validate(clientRecurringSchema), setClientRecurring);

// Bulk reassign a user's work to another (E09-S04) — admin only.
router.post('/:uid/reassign', requireRole('admin'), validate(reassignWorkSchema), reassignUserWork);

// Delete: admin only (manager cannot delete — BMAD E09-S01/S02).
router.delete('/:uid', requireRole('admin'), removeUser);

// #203: email someone a one-time sign-in link — staff help a stuck client
// without ever handling a password. Target-role check is in the handler
// (canAssignRole), as with edits.
router.post('/:uid/sign-in-link', requireRole('admin', 'manager'), sendUserSignInLink);

// #166 — additional LOGINS for a client organisation. Each is a real Auth account
// with its own password and audit trail, linked to the primary client so it sees
// exactly the same matters. Admin/manager manage them; admin alone revokes.
router.get('/:uid/logins',            requireRole('admin', 'manager'), listClientLogins);
router.post('/:uid/logins',           requireRole('admin', 'manager'), validate(clientLoginSchema), addClientLogin);
router.delete('/:uid/logins/:loginUid', requireRole('admin'), removeClientLogin);

export default router;
