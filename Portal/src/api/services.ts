import { apiFetch } from './client';

/**
 * Service catalog — sourced from the `serviceCategories` Firestore collection,
 * exposed by the backend at GET /api/service-config as a flat map keyed by the
 * internal serviceKey. See backend/src/routes/serviceConfig.routes.js.
 */
export interface CatalogService {
  key: string;
  displayName: string;
  category: string;
  categoryId: string;
  active: boolean;
  /** LT #398–#403: how the service repeats per period (null = it does not). */
  recurring?: ServiceRecurring | null;
}

/** A service's repeat setting (backend `serviceRecurringSchema`). */
/** LT #400 (8 Dec): one task that takes a filing date, and the name it is shown with. */
export interface FilingTag { step: number; label: string }

export interface ServiceRecurring {
  frequency: 'monthly' | 'quarterly' | 'client';
  /** Older settings: one task, shown as "Filing". */
  filingStep?: number | null;
  filingSteps?: FilingTag[];
  reminderDay?: number | null;
  /** LT #403 (12 Dec): or this many days after the matter opens. */
  reminderAfterDays?: number | null;
  dueKeys?: string[];
}

/** A service that repeats per period (GST first) — GET /api/service-config/recurring. */
export interface RecurringService {
  id: string;
  label: string;
  serviceKeys: string[];
  frequency: 'monthly' | 'quarterly' | 'client';
  filingSteps: FilingTag[];
  reminderDay: number | null;
  reminderAfterDays: number | null;
  dueKeys: string[];
}

export const getRecurringServices = () =>
  apiFetch<{ services: RecurringService[] }>('/api/service-config/recurring').then((r) => r.services);

/** Make a service repeat per period, or stop it (`frequency: null`). Admin. */
export const saveServiceRecurring = (
  categoryId: string,
  key: string,
  body: { frequency: ServiceRecurring['frequency'] | null; filingSteps?: FilingTag[]; reminderDay?: number | null; reminderAfterDays?: number | null; dueKeys?: string[] },
) =>
  apiFetch<{ key: string; recurring: ServiceRecurring | null }>(
    `/api/service-config/${categoryId}/${encodeURIComponent(key)}/recurring`,
    { method: 'PUT', body: JSON.stringify(body) },
  );

interface ServiceConfigResponse {
  services: Record<string, CatalogService>;
}

/** A category with its services, grouped for display. */
export interface CatalogCategory {
  id: string;
  name: string;
  services: CatalogService[];
}

/**
 * Staff catalog view — includes inactive services and the `active` flag.
 * (The plain /api/service-config endpoint returns active services only and
 * powers public dropdowns.)
 */
export const getServiceCatalog = () =>
  apiFetch<ServiceConfigResponse>('/api/service-config/all');

/** Editable per-service fields (identity fields key/category/categoryId are immutable). */
export interface ServiceUpdate {
  displayName?: string;
  active?: boolean;
}

export const updateService = (
  categoryId: string,
  key: string,
  body: ServiceUpdate
) =>
  apiFetch<CatalogService>(
    `/api/service-config/${categoryId}/${encodeURIComponent(key)}`,
    { method: 'PATCH', body: JSON.stringify(body) }
  );

/** Group the flat service map into ordered categories for the catalog screen. */
export function groupByCategory(
  services: Record<string, CatalogService>
): CatalogCategory[] {
  const byId = new Map<string, CatalogCategory>();
  for (const svc of Object.values(services)) {
    let cat = byId.get(svc.categoryId);
    if (!cat) {
      cat = { id: svc.categoryId, name: svc.category, services: [] };
      byId.set(svc.categoryId, cat);
    }
    cat.services.push(svc);
  }
  // Sort services alphabetically within each category; categories by name.
  const cats = Array.from(byId.values());
  cats.forEach((c) => c.services.sort((a, b) => a.displayName.localeCompare(b.displayName)));
  cats.sort((a, b) => a.name.localeCompare(b.name));
  return cats;
}

/* ── #173: add services and categories to the catalog ─────────────────────── */

export interface ServiceCreate {
  key: string;
  displayName: string;
  active?: boolean;
}

/** Add a service to an existing category (admin). */
export const createService = (categoryId: string, body: ServiceCreate) =>
  apiFetch<CatalogService>(`/api/service-config/${categoryId}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

/** Add a new service category (admin). */
export const createServiceCategory = (body: { id: string; name: string; order?: number }) =>
  apiFetch<{ id: string; name: string; order: number }>('/api/service-config', {
    method: 'POST',
    body: JSON.stringify(body),
  });

/**
 * Derive a catalog key from a display name — "Trademark Renewal" →
 * "trademark-renewal". The key is the identity a workflow binds to and is
 * immutable once created, so it is suggested rather than silently imposed.
 */
export const slugifyServiceKey = (name: string) =>
  name.trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
