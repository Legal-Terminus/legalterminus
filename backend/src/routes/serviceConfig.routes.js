/**
 * serviceConfig.routes.js
 *
 * GET /api/service-config
 *   Returns a flat map of { serviceKey: { key, displayName, category, categoryId } }
 *   built from the `serviceCategories` Firestore collection.
 *
 * The flat map is used by the frontend to:
 *   1. Look up displayName for a source key (shown in reports, UI)
 *   2. Pass sourceLabel alongside source in payment/lead submissions
 *
 * Cache: 5 minutes in-memory.
 */

import express from 'express';
import { getDb } from '../config/firebase.js';
import { logger } from "../config/logger.js";
import { verifyToken, requireRole } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { serviceUpdateSchema, serviceCreateSchema, serviceCategoryCreateSchema, serviceRecurringSchema } from '../schemas/content.schema.js';
import { filingTagsOf, invalidateRecurringServices, recurringFamilies } from '../services/recurringFamilies.service.js';
import { invalidateEmailTemplates } from '../services/emailTemplates.service.js';

const router = express.Router();

let _cache = null;
let _cacheTime = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

router.get('/', async (req, res) => {
  try {
    const now = Date.now();
    if (_cache && now - _cacheTime < CACHE_TTL_MS) {
      return res.json({ services: _cache });
    }

    const db = getDb();
    const snapshot = await db.collection('serviceCategories').orderBy('order').get();

    // Flatten into { key: { key, displayName, category, categoryId } }
    const services = {};
    snapshot.forEach((doc) => {
      const { id: categoryId, name: category, services: svcMap = {} } = doc.data();
      for (const [key, svc] of Object.entries(svcMap)) {
        if (svc.active !== false) {
          services[key] = {
            key,
            displayName: svc.displayName,
            category,
            categoryId,
          };
        }
      }
    });

    _cache = services;
    _cacheTime = now;
    res.json({ services });
  } catch (err) {
    logger.error({ err }, '[serviceConfig] Failed to fetch:');
    res.status(500).json({ error: 'Failed to load service config.' });
  }
});

/**
 * GET /api/service-config/all  (staff-only)
 *   Like GET / but INCLUDES inactive services and exposes the `active` flag, so
 *   staff can see and re-enable disabled services on the catalog screen. Not
 *   cached and never exposed publicly (the public GET / stays active-only).
 */
router.get(
  '/all',
  verifyToken,
  requireRole('admin', 'manager', 'team_member'),
  async (req, res) => {
    try {
      const db = getDb();
      const snapshot = await db.collection('serviceCategories').orderBy('order').get();

      const services = {};
      snapshot.forEach((doc) => {
        const { id: categoryId, name: category, services: svcMap = {} } = doc.data();
        for (const [key, svc] of Object.entries(svcMap)) {
          services[key] = {
            key,
            displayName: svc.displayName,
            category,
            categoryId,
            active: svc.active !== false,
            recurring: svc.recurring ?? null,
          };
        }
      });

      res.json({ services });
    } catch (err) {
      logger.error({ err }, '[serviceConfig] Failed to fetch (all):');
      res.status(500).json({ error: 'Failed to load service config.' });
    }
  }
);

/**
 * GET /api/service-config/recurring  (staff-only) — LT #398–#403
 *   The services that repeat per period, GST first: { services: [{ id, label,
 *   serviceKeys, frequency, filingSteps, reminderDay, dueKeys }] }. Create matter,
 *   the client form and the matter page read it.
 */
router.get(
  '/recurring',
  verifyToken,
  requireRole('admin', 'manager', 'team_member'),
  async (req, res) => {
    try {
      const families = await recurringFamilies();
      res.json({
        services: families.filter((f) => f.active !== false).map((f) => ({
          id: f.id, label: f.label, serviceKeys: f.serviceKeys, frequency: f.frequency,
          filingSteps: f.filingTags, reminderDay: f.reminderDay, reminderAfterDays: f.reminderAfterDays, dueKeys: f.dueKeys,
        })),
      });
    } catch (err) {
      logger.error({ err }, '[serviceConfig] Failed to list recurring services:');
      res.status(500).json({ error: 'Failed to load the services that repeat.' });
    }
  }
);

/**
 * PUT /api/service-config/:categoryId/:key/recurring  (admin) — LT #398–#403
 *   Make a service repeat per period (or stop it: `frequency: null`). Stored on
 *   the catalog entry as `recurring`. GST keeps its own (the GST sheet's linked
 *   services) and cannot be changed here.
 */
router.put(
  '/:categoryId/:key/recurring',
  verifyToken,
  requireRole('admin'),
  validate(serviceRecurringSchema),
  async (req, res) => {
    try {
      const { categoryId, key } = req.params;
      const families = await recurringFamilies();
      const isGst = families[0].serviceKeys.includes(key);
      const db = getDb();
      const ref = db.collection('serviceCategories').doc(categoryId);
      const snap = await ref.get();
      if (!snap.exists || !snap.data()?.services?.[key]) {
        return res.status(404).json({ error: 'Service not found.' });
      }
      const { frequency, filingStep = null, filingSteps, reminderDay = null, reminderAfterDays = null, dueKeys = [] } = req.body;
      // LT #400 (8 Dec): the tags are the one source; an older Portal's single
      // `filingStep` is saved as one tag, and the old field is dropped.
      const previous = { ...(snap.data().services[key].recurring ?? {}) };
      delete previous.filingStep;
      const tags = filingTagsOf({ filingSteps: filingSteps ?? (filingStep ? [{ step: filingStep, label: 'Filing' }] : []) });
      const stamp = { updatedAt: new Date().toISOString(), updatedBy: req.user.uid };
      // GST repeats by each client's GST setting: only its reminder (LT #403) is set here.
      // LT #403 (12 Dec): a day of the month OR days after the matter opens — both
      // fields are always written, so the one not chosen is cleared.
      const reminder = { reminderDay: reminderAfterDays ? null : reminderDay, reminderAfterDays };
      const recurring = isGst
        ? (reminderDay || reminderAfterDays ? { ...reminder, ...stamp } : null)
        : frequency ? { ...previous, frequency, filingSteps: tags, ...reminder, dueKeys, ...stamp } : null;
      await ref.update({ [`services.${key}.recurring`]: recurring });
      invalidateServiceConfigCache();
      invalidateRecurringServices();
      invalidateEmailTemplates();
      logger.info({ key, frequency: frequency ?? null, actorUid: req.user.uid }, 'LT #398 service repeat setting saved');
      res.json({ key, categoryId, recurring });
    } catch (err) {
      logger.error({ err }, '[serviceConfig] Failed to save the repeat setting:');
      res.status(500).json({ error: 'Failed to save the repeat setting.' });
    }
  }
);

/**
 * POST /api/service-config
 *   Create a new SERVICE CATEGORY. Admin-only — a category is catalog structure,
 *   not day-to-day data. (#173)
 */
router.post(
  '/',
  verifyToken,
  requireRole('admin'),
  validate(serviceCategoryCreateSchema),
  async (req, res) => {
    try {
      const { id, name, order } = req.body;
      const db = getDb();
      const ref = db.collection('serviceCategories').doc(id);
      if ((await ref.get()).exists) {
        return res.status(409).json({ error: 'A category with that id already exists.' });
      }

      await ref.set({ id, name, order: order ?? 99, services: {} });
      invalidateServiceConfigCache();
      res.status(201).json({ id, name, order: order ?? 99, services: {} });
    } catch (err) {
      logger.error({ err }, '[serviceConfig] Failed to create category:');
      res.status(500).json({ error: 'Failed to create category.' });
    }
  }
);

/**
 * POST /api/service-config/:categoryId
 *   Add a service to an existing category. Admin-only. (#173)
 *
 *   The key is the identity a workflow binds to through its `serviceKeys`, so it
 *   must be unique across the WHOLE catalog, not just this category — a duplicate
 *   would make `getCompiledForServiceKey` resolve the wrong workflow and silently
 *   mis-route matters.
 */
router.post(
  '/:categoryId',
  verifyToken,
  requireRole('admin'),
  validate(serviceCreateSchema),
  async (req, res) => {
    try {
      const { categoryId } = req.params;
      const { key, displayName, active } = req.body;
      const db = getDb();

      const ref = db.collection('serviceCategories').doc(categoryId);
      const snap = await ref.get();
      if (!snap.exists) {
        return res.status(404).json({ error: 'Category not found.' });
      }

      // Uniqueness across every category, not just this one.
      const all = await db.collection('serviceCategories').get();
      for (const doc of all.docs) {
        if (doc.data()?.services?.[key]) {
          return res.status(409).json({
            error: `That service key is already used in "${doc.data().name}". Keys must be unique across the catalog.`,
          });
        }
      }

      const service = { key, displayName, active: active !== false };
      await ref.update({ [`services.${key}`]: service });
      invalidateServiceConfigCache();

      res.status(201).json({
        key,
        categoryId,
        category: snap.data()?.name,
        displayName,
        active: service.active,
      });
    } catch (err) {
      logger.error({ err }, '[serviceConfig] Failed to create service:');
      res.status(500).json({ error: 'Failed to create service.' });
    }
  }
);

/**
 * PATCH /api/service-config/:categoryId/:key
 *   Update a single service's editable fields (displayName, active) inside the
 *   `services` map of serviceCategories/{categoryId}. Identity fields (key,
 *   category, categoryId) are immutable. Staff-only. Invalidates the cache so
 *   the next GET reflects the change.
 */
router.patch(
  '/:categoryId/:key',
  verifyToken,
  requireRole('admin', 'manager', 'team_member'),
  validate(serviceUpdateSchema),
  async (req, res) => {
    try {
      const { categoryId, key } = req.params;
      const db = getDb();
      const ref = db.collection('serviceCategories').doc(categoryId);
      const snap = await ref.get();
      if (!snap.exists) {
        return res.status(404).json({ error: 'Category not found.' });
      }

      const existing = snap.data()?.services?.[key];
      if (!existing) {
        return res.status(404).json({ error: 'Service not found in category.' });
      }

      // Merge only the provided editable fields onto the existing service entry.
      const updated = { ...existing };
      if (req.body.displayName !== undefined) updated.displayName = req.body.displayName;
      if (req.body.active !== undefined) updated.active = req.body.active;

      await ref.update({ [`services.${key}`]: updated });
      invalidateServiceConfigCache();

      res.json({
        key,
        categoryId,
        category: snap.data()?.name,
        displayName: updated.displayName,
        active: updated.active !== false,
      });
    } catch (err) {
      logger.error({ err }, '[serviceConfig] Failed to update service:');
      res.status(500).json({ error: 'Failed to update service.' });
    }
  }
);

/** Invalidate the in-memory cache (called after admin updates a service label) */
export function invalidateServiceConfigCache() {
  _cache = null;
  _cacheTime = 0;
}

export default router;


