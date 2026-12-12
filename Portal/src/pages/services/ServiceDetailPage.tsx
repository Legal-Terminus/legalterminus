import { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Workflow, Check, Loader2, AlertTriangle, AlertCircle, Plus, ChevronDown } from 'lucide-react';
import PageShell from '../../components/common/PageShell';
import CollapsibleSection from '../../components/common/CollapsibleSection';
import { useToast } from '../../components/common/toastContext';
import WorkflowDiagram from '../../components/workflow/WorkflowDiagram';
import { useAuthStore } from '../../store/authStore';
import { getServiceCatalog } from '../../api/services';
import {
  getWorkflowDefinitions, getWorkflowDefinition,
  getPhaseAssignments, putPhaseAssignments, getWorkflowSyncCheck,
  getStepSettings, putStepSettings, CLIENT_ASSIGNEE,
  type WorkflowDefinition, type PhaseAssignments, type StepSettingPatch,
} from '../../api/workflowDefinitions';
import { getStaffUsers, displayName, type PortalUser } from '../../api/users';
import RepeatsCard from '../../components/services/RepeatsCard';
import { compileDefinition } from '@shared/workflows/compileDefinition.js';

/**
 * Service detail — reached by clicking a service card on /services. Shows the
 * service's configured workflow as a read-only diagram. The workflow is a DATA
 * definition (workflowDefinitions) fetched from the backend and compiled to an
 * XState machine client-side via the shared compiler — no hardcoded machine.
 */
export default function ServiceDetailPage() {
  // #160: mobile opt-in for the (desktop-oriented) workflow diagram.
  const [showDiagramOnMobile, setShowDiagramOnMobile] = useState(false);
  const { serviceKey } = useParams<{ serviceKey: string }>();
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.role);

  const { data: catalog, isLoading: catalogLoading } = useQuery({
    queryKey: ['service-catalog'],
    queryFn: getServiceCatalog,
    staleTime: 5 * 60 * 1000,
  });
  const service = serviceKey && catalog ? catalog.services[serviceKey] : undefined;

  // Resolve which definition serves this service key.
  const { data: defs, isLoading: defsLoading } = useQuery({
    queryKey: ['workflow-definitions'],
    queryFn: getWorkflowDefinitions,
    staleTime: 5 * 60 * 1000,
  });
  const definitionId = useMemo(
    () => defs?.find((d) => d.serviceKeys.includes(serviceKey ?? ''))?.id,
    [defs, serviceKey]
  );

  // Fetch + compile the full definition.
  const { data: definition, isLoading: defLoading } = useQuery({
    queryKey: ['workflow-definition', definitionId],
    queryFn: () => getWorkflowDefinition(definitionId!),
    enabled: Boolean(definitionId),
    staleTime: 5 * 60 * 1000,
  });

  const machine = useMemo(
    () => (definition ? compileDefinition(definition) : undefined),
    [definition]
  );

  // #66: number the diagram nodes by continuous DISPLAY position (1,2,3…) over the
  // ordered steps — matching the Step Settings list and editor — instead of the raw
  // (gappy) stepNumber. Maps rawStepNumber → 1-based display index.
  const displayNumbers = useMemo(() => {
    const map: Record<number, number> = {};
    [...(definition?.steps ?? [])]
      .sort((a, b) => a.stepNumber - b.stepNumber)
      .forEach((s, i) => { map[s.stepNumber] = i + 1; });
    return map;
  }, [definition]);

  // Config sync / health check (E10-S02) — flag a misconfigured workflow.
  const { data: sync } = useQuery({
    queryKey: ['workflow-sync-check', definitionId],
    queryFn: () => getWorkflowSyncCheck(definitionId!),
    enabled: Boolean(definitionId),
    staleTime: 60_000,
  });

  const loading = catalogLoading || defsLoading || (Boolean(definitionId) && defLoading);

  return (
    <PageShell
      title={service?.displayName ?? 'Service'}
      subtitle={service?.category}
      action={
        <div className="flex items-center gap-2">
          {/* #156: a service with NO workflow used to show no action at all — a
              dead end. Offer Create here, pre-attached to this service, so every
              service can get a workflow from its own page. */}
          {role === 'admin' && !loading && (
            definitionId ? (
              <button onClick={() => navigate(`/services/${serviceKey}/edit`)} className="btn-primary">
                <Workflow className="w-4 h-4" /> Edit workflow
              </button>
            ) : (
              <button onClick={() => navigate(`/services/${serviceKey}/edit?new=1`)} className="btn-primary">
                <Plus className="w-4 h-4" /> Create workflow
              </button>
            )
          )}
          <button onClick={() => navigate('/services')} className="btn-secondary">
            <ArrowLeft className="w-4 h-4" /> Back to Services
          </button>
        </div>
      }
    >
      {/* Config sync warning (E10-S02): hard errors block new matters; warnings
          are advisory. Shown only when there's something to report. */}
      {sync && !sync.inSync && (
        <div className="card p-4 mb-4 border-red-200 bg-red-50/60">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-red-800">
                Workflow is out of sync — new matters are blocked until fixed.
              </p>
              <ul className="list-disc list-inside text-sm text-red-700 mt-1 space-y-0.5">
                {sync.errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}
      {sync && sync.inSync && sync.warnings.length > 0 && (
        <div className="card p-4 mb-4 border-amber-200 bg-amber-50/60">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900">Workflow warnings</p>
              <ul className="list-disc list-inside text-sm text-amber-800 mt-1 space-y-0.5">
                {sync.warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      <CollapsibleSection id="svc-workflow" title="Configured Workflow" className="card p-4">
        {loading ? (
          <div className="p-12 flex flex-col items-center gap-3 text-ink-faint">
            <div className="w-7 h-7 border-2 border-hairline border-t-ink rounded-full animate-spin" />
            <span className="text-sm">Loading…</span>
          </div>
        ) : machine ? (
          /* #160: the diagram is a fit-to-view canvas — on a phone a 40+ node
             workflow shrinks until labels are ~5px and nodes clip at the card
             edge, i.e. unreadable and untappable. Below sm it's collapsed behind
             an explicit toggle (the Step Settings list below is the readable
             mobile view); from sm up it renders as before. */
          <>
            <div className="sm:hidden">
              {showDiagramOnMobile ? (
                <>
                  <button
                    onClick={() => setShowDiagramOnMobile(false)}
                    className="btn-secondary w-full py-2 text-sm mb-3"
                  >
                    Hide diagram
                  </button>
                  <WorkflowDiagram machine={machine} displayNumbers={displayNumbers} />
                </>
              ) : (
                <div className="p-4 text-center">
                  <p className="text-sm text-ink-muted mb-3">
                    The workflow diagram is designed for a larger screen. The step
                    list below shows the same workflow in a readable form.
                  </p>
                  <button
                    onClick={() => setShowDiagramOnMobile(true)}
                    className="btn-secondary w-full py-2 text-sm"
                  >
                    Show diagram anyway
                  </button>
                </div>
              )}
            </div>
            <div className="hidden sm:block">
              <WorkflowDiagram machine={machine} displayNumbers={displayNumbers} />
            </div>
          </>
        ) : (
          <div className="p-8 text-center text-sm">
            <p className="text-ink-muted">No workflow configured yet for this service.</p>
            {/* #156: don't dead-end — offer the action right where the gap is. */}
            {role === 'admin' && (
              <button
                onClick={() => navigate(`/services/${serviceKey}/edit?new=1`)}
                className="btn-primary mt-3 inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Create workflow for this service
              </button>
            )}
          </div>
        )}
      </CollapsibleSection>

      <div className="mt-4" />

      {/* LT #398–#403: whether the service opens one matter per period. */}
      {service && (role === 'admin' || role === 'manager') && (
        <div className="mb-4">
          <RepeatsCard key={JSON.stringify(service.recurring ?? null)} service={service} steps={definition?.steps ?? []} />
        </div>
      )}

      {/* Phase default assignees (E11-S02) — one default person per phase; new
          matters route that phase's steps to them unless a step overrides below. */}
      {definitionId && definition && (
        <AssignmentsEditor definitionId={definitionId} definition={definition} />
      )}

      {/* Combined per-step settings (E10-S01): assignee override + ETA + client
          visibility, one block per step, saved together. */}
      {definitionId && (
        <StepSettingsEditor definitionId={definitionId} />
      )}
    </PageShell>
  );
}

/* ── Combined per-step settings: assignee + ETA + client visibility ─────────── */

/**
 * One settings block per step holding all three values an admin tunes per step:
 * the default ASSIGNEE (overrides the phase default), the ETA (days, drives due
 * dates / "running late"), and CLIENT-VISIBLE (whether the step shows in the
 * client's step list). Edits overlay the server value and are saved together in a
 * single version bump via the combined `/step-settings` endpoint. Applies to new
 * matters only (definitions are version-pinned per matter).
 */
function StepSettingsEditor({ definitionId }: { definitionId: string }) {
  const role = useAuthStore((s) => s.role);
  const toast = useToast();
  const queryClient = useQueryClient();
  const canEdit = role === 'admin' || role === 'manager';

  const { data: staff = [] } = useQuery({
    queryKey: ['portalUsers', 'staff'],
    queryFn: getStaffUsers, // #431: staff only, cached on the server
    // #168/#192: staff only — a view-only professional cannot do a step's work.
    select: (users: PortalUser[]) => users.filter((u) => u.role !== 'client' && u.role !== 'professional'),
    staleTime: 5 * 60_000, // #431: reference data
  });

  const { data, isLoading } = useQuery({
    queryKey: ['step-settings', definitionId],
    queryFn: () => getStepSettings(definitionId),
    staleTime: 30_000,
  });
  const serverSteps = useMemo(() => data?.steps ?? [], [data]);

  // Per-step edit overlay (only changed fields per step are tracked).
  const [edits, setEdits] = useState<Record<number, StepSettingPatch>>({});
  const setField = (n: number, patch: StepSettingPatch) =>
    setEdits((d) => ({ ...d, [n]: { ...d[n], ...patch } }));

  // #192: a step can have several default assignees. The list is authoritative;
  // older steps only carry the single field, so it seeds the list.
  const assigneeListVal = (n: number): string[] => {
    const e = edits[n];
    if (e && 'assigneeUids' in e) return e.assigneeUids ?? [];
    const srv = serverSteps.find((x) => x.stepNumber === n);
    if (srv?.assigneeUids?.length) return srv.assigneeUids;
    return srv?.assigneeUid ? [srv.assigneeUid] : [];
  };
  // Toggling a member keeps the primary in step: the first entry is the primary,
  // which is what existing single-assignee routing reads.
  const toggleAssignee = (n: number, uid: string) => {
    const cur = assigneeListVal(n);
    // "Inherit" and "Client" are exclusive choices, not members of a list.
    if (uid === '' ) { setField(n, { assigneeUids: [], assigneeUid: null }); return; }
    if (uid === CLIENT_ASSIGNEE) { setField(n, { assigneeUids: [CLIENT_ASSIGNEE], assigneeUid: CLIENT_ASSIGNEE }); return; }
    const withoutSpecials = cur.filter((u) => u !== CLIENT_ASSIGNEE);
    const next = withoutSpecials.includes(uid)
      ? withoutSpecials.filter((u) => u !== uid)
      : [...withoutSpecials, uid];
    setField(n, { assigneeUids: next, assigneeUid: next[0] ?? null });
  };
  const etaVal = (n: number): string => {
    const e = edits[n];
    if (e && 'etaDays' in e) return e.etaDays == null ? '' : String(e.etaDays);
    const s = serverSteps.find((x) => x.stepNumber === n);
    return s?.etaDays != null ? String(s.etaDays) : '';
  };
  const visibleVal = (n: number): boolean => {
    const e = edits[n];
    if (e && 'clientVisible' in e) return Boolean(e.clientVisible);
    return serverSteps.find((x) => x.stepNumber === n)?.clientVisible ?? true;
  };

  const save = useMutation({
    mutationFn: () => {
      const settings: Record<string, StepSettingPatch> = {};
      for (const [num, patch] of Object.entries(edits)) {
        const clean: StepSettingPatch = {};
        if ('assigneeUid' in patch) clean.assigneeUid = patch.assigneeUid || null;
        if ('assigneeUids' in patch) clean.assigneeUids = patch.assigneeUids ?? [];
        if ('etaDays' in patch) clean.etaDays = patch.etaDays;
        if ('clientVisible' in patch) clean.clientVisible = patch.clientVisible;
        settings[num] = clean;
      }
      return putStepSettings(definitionId, settings);
    },
    onSuccess: (res) => {
      queryClient.setQueryData(['step-settings', definitionId], res);
      // The definition changed (version bumped) — drop dependent caches.
      queryClient.invalidateQueries({ queryKey: ['workflow-definition', definitionId] });
      queryClient.invalidateQueries({ queryKey: ['step-assignees', definitionId] });
      queryClient.invalidateQueries({ queryKey: ['step-etas', definitionId] });
      const changedVisibility = Object.values(edits).some((p) => 'clientVisible' in p);
      setEdits({});
      // Client visibility is read LIVE from the definition, so it applies to
      // existing matters immediately (#80). Assignee/ETA are stamped at matter
      // creation, so those only affect new matters.
      toast.success(changedVisibility
        ? 'Step settings saved. Client visibility applies to all matters now; assignee/ETA apply to new matters.'
        : 'Step settings saved. Applies to new matters.');
    },
    onError: (err: Error) => toast.error(err.message || 'Could not save step settings.'),
  });

  const totalDays = useMemo(() =>
    serverSteps.reduce((sum, s) => {
      const v = etaVal(s.stepNumber).trim();
      const n = v === '' ? 0 : Number(v);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [serverSteps, edits]);
  const hasEdits = Object.keys(edits).length > 0;

  return (
    <div className="mt-4">
      <CollapsibleSection id="svc-step-settings" title="Step Settings" className="card p-4">
      <p className="text-sm text-ink-muted mb-3">
        Per step: the default <strong>assignee</strong> (overrides the phase default), the expected
        <strong> ETA</strong> in days (drives due dates and “running late”), and whether the step is
        <strong> visible to the client</strong>. Set <strong>ETA&nbsp;= 0</strong> for a step that
        happens on the <strong>same day</strong> as the previous one (multiple steps can share a day).
        Changes apply to new matters only.
      </p>

      {isLoading ? (
        <div className="card p-8 flex items-center justify-center text-ink-faint">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : (
        <>
          {/* Header row */}
          <div className="hidden sm:flex items-center gap-3 px-4 pb-1 text-xs text-ink-faint">
            <span className="flex-1">Step</span>
            <span className="w-[200px]">Assignee</span>
            <span className="w-28 text-right">ETA · 0=same day</span>
            <span className="w-28 text-center">Client-visible</span>
          </div>
          <div className="card divide-y divide-hairline">
            {serverSteps.map((s, i) => (
              <div key={s.stepNumber} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-4">
                <span className="flex-1 text-sm text-ink min-w-0 truncate">
                  {/* #66: display a continuous 1,2,3… sequence by list position. The
                      stored stepNumber is the internal identity and CAN have gaps
                      (deleted steps) — never surface it to the user. */}
                  <span className="text-ink-faint mr-1.5">{i + 1}.</span>{s.title}
                </span>
                {/* #192: several team members can own one step. A native
                    <select multiple> is unusable at this size (no labels, shift-
                    click required), so this is a details/summary popover of
                    checkboxes. "Inherit from phase" and "Client" stay EXCLUSIVE
                    choices — they aren't members of a team list. */}
                <StepAssigneePicker
                  stepNumber={s.stepNumber}
                  selected={assigneeListVal(s.stepNumber)}
                  staff={staff}
                  disabled={!canEdit || save.isPending}
                  onToggle={(uid) => toggleAssignee(s.stepNumber, uid)}
                />
                <input
                  type="number"
                  min={0}
                  max={3650}
                  inputMode="numeric"
                  className="input-field py-1.5 text-sm sm:w-28 text-right shrink-0"
                  placeholder="—"
                  value={etaVal(s.stepNumber)}
                  disabled={!canEdit || save.isPending}
                  onChange={(e) => setField(s.stepNumber, { etaDays: e.target.value.trim() === '' ? null : Number(e.target.value) })}
                  aria-label={`Step ${s.stepNumber} ETA in days`}
                />
                <label className="sm:w-28 flex items-center justify-center gap-2 shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={visibleVal(s.stepNumber)}
                    disabled={!canEdit || save.isPending}
                    onChange={(e) => setField(s.stepNumber, { clientVisible: e.target.checked })}
                    aria-label={`Step ${s.stepNumber} client-visible`}
                  />
                  <span className="sm:hidden text-xs text-ink-muted">Client-visible</span>
                </label>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 mt-3">
            <span className="text-xs text-ink-muted">
              Total expected: <span className="font-semibold text-ink">{totalDays}</span> day{totalDays === 1 ? '' : 's'}
            </span>
            {canEdit && (
              <button
                onClick={() => save.mutate()}
                disabled={save.isPending || !hasEdits}
                className="btn-primary inline-flex items-center gap-1.5 ml-auto"
              >
                {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {save.isPending ? 'Saving…' : 'Save step settings'}
              </button>
            )}
          </div>
        </>
      )}
      </CollapsibleSection>
    </div>
  );
}

/* ── Phase default-assignee editor (E11-S02) ────────────────────────────────── */

/**
 * Phase-level default assignees: one default person per phase. New matters route
 * that phase's steps to them, unless a step overrides it in the Step Settings block
 * below (step default wins over phase default; neither set → shared pool). Applies
 * to new matters only (definitions are version-pinned per matter).
 */
/**
 * #192 — pick one or SEVERAL default assignees for a step.
 *
 * A native <select multiple> needs shift-clicking and shows no state at a glance,
 * so this is a details/summary popover of checkboxes with a summary label ("2
 * members", "Priya + 2"). "Inherit from phase" and "Client" remain exclusive
 * radio-like choices: they describe where the assignee comes from, so they can't
 * be combined with a hand-picked team list.
 */
function StepAssigneePicker({ stepNumber, selected, staff, disabled, onToggle }: {
  stepNumber: number;
  selected: string[];
  staff: PortalUser[];
  disabled?: boolean;
  onToggle: (uid: string) => void;
}) {
  const isClient = selected.includes(CLIENT_ASSIGNEE);
  const members = selected.filter((u) => u !== CLIENT_ASSIGNEE);
  const nameOf = (uid: string) => {
    const u = staff.find((x) => x.uid === uid);
    return u ? displayName(u) : uid;
  };
  const label = isClient
    ? "Client (this matter's client)"
    : members.length === 0
      ? 'Inherit from phase'
      : members.length === 1
        ? nameOf(members[0])
        : `${nameOf(members[0])} + ${members.length - 1}`;

  return (
    <details className="relative sm:w-[200px] shrink-0">
      <summary
        className={`input-field py-1.5 text-sm cursor-pointer list-none flex items-center justify-between gap-1 ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
        aria-label={`Step ${stepNumber} assignees`}
        title={members.length > 1 ? members.map(nameOf).join(', ') : label}
      >
        <span className="truncate">{label}</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 text-ink-faint" />
      </summary>
      <div className="absolute z-20 mt-1 w-[240px] max-h-64 overflow-y-auto rounded-lg border border-hairline bg-white shadow-card p-1">
        <button
          type="button"
          onClick={() => onToggle('')}
          className={`w-full text-left text-xs px-2 py-1.5 rounded-sm hover:bg-surface-soft ${!isClient && members.length === 0 ? 'text-brand-700 font-medium' : 'text-ink-muted'}`}
        >
          Inherit from phase
        </button>
        <button
          type="button"
          onClick={() => onToggle(CLIENT_ASSIGNEE)}
          className={`w-full text-left text-xs px-2 py-1.5 rounded-sm hover:bg-surface-soft ${isClient ? 'text-brand-700 font-medium' : 'text-ink-muted'}`}
        >
          Client (this matter&apos;s client)
        </button>
        <div className="my-1 h-px bg-hairline" />
        {staff.map((u) => (
          <label key={u.uid} className="flex items-center gap-2 text-xs px-2 py-1.5 rounded-sm hover:bg-surface-soft cursor-pointer">
            <input
              type="checkbox"
              className="h-3.5 w-3.5"
              checked={members.includes(u.uid)}
              onChange={() => onToggle(u.uid)}
              aria-label={displayName(u)}
            />
            <span className="truncate text-ink-soft">{displayName(u)}</span>
          </label>
        ))}
      </div>
    </details>
  );
}

function AssignmentsEditor({
  definitionId, definition,
}: {
  definitionId: string;
  definition: WorkflowDefinition;
}) {
  const role = useAuthStore((s) => s.role);
  const toast = useToast();
  const queryClient = useQueryClient();
  const canEdit = role === 'admin' || role === 'manager';

  const phases = useMemo(
    () => [...(definition.phases ?? [])].sort((a, b) => a.order - b.order),
    [definition],
  );

  const { data: staff = [] } = useQuery({
    queryKey: ['portalUsers', 'staff'],
    queryFn: getStaffUsers, // #431: staff only, cached on the server
    // #168/#192: staff only — a view-only professional cannot do a step's work.
    select: (users: PortalUser[]) => users.filter((u) => u.role !== 'client' && u.role !== 'professional'),
    staleTime: 5 * 60_000, // #431: reference data
  });

  const { data: phaseData, isLoading } = useQuery({
    queryKey: ['phase-assignments', definitionId],
    queryFn: () => getPhaseAssignments(definitionId),
    staleTime: 30_000,
  });

  const [phaseEdits, setPhaseEdits] = useState<PhaseAssignments>({});
  const serverPhases = phaseData?.assignments ?? {};
  const phaseValue = (phaseId: string): string =>
    (phaseId in phaseEdits ? phaseEdits[phaseId] : serverPhases[phaseId]) ?? '';

  const save = useMutation({
    mutationFn: () => putPhaseAssignments(definitionId, { ...serverPhases, ...phaseEdits }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['phase-assignments', definitionId] });
      setPhaseEdits({});
      toast.success('Phase assignments saved. Applies to new matters.');
    },
    onError: (err: Error) => toast.error(err.message || 'Could not save assignments.'),
  });

  const hasEdits = Object.keys(phaseEdits).length > 0;
  const staffOptions = staff.map((u) => (
    <option key={u.uid} value={u.uid}>{displayName(u)}</option>
  ));

  if (phases.length === 0) return null; // no phases → nothing to assign at phase level

  return (
    <div className="mt-4">
      <CollapsibleSection id="svc-phase-assignments" title="Phase Assignments" className="card p-4">
      <p className="text-sm text-ink-muted mb-3">
        Set a default assignee per phase. New matters route that phase’s steps to them automatically — a step
        can override this in Step Settings below. Changes apply to new matters only.
      </p>

      {isLoading ? (
        <div className="card p-8 flex items-center justify-center text-ink-faint">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : (
        <>
          <div className="card divide-y divide-hairline">
            {phases.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 p-4">
                <span className="text-sm font-semibold text-ink min-w-0 truncate">{p.name}</span>
                <select
                  className="input-field py-1.5 text-sm max-w-[220px] shrink-0"
                  value={phaseValue(p.id)}
                  disabled={!canEdit || save.isPending}
                  onChange={(e) => setPhaseEdits((d) => ({ ...d, [p.id]: e.target.value || null }))}
                  aria-label={`${p.name} default assignee`}
                >
                  <option value="">Unassigned</option>
                  <option value={CLIENT_ASSIGNEE}>Client (this matter&apos;s client)</option>
                  {staffOptions}
                </select>
              </div>
            ))}
          </div>

          {canEdit && (
            <div className="flex items-center gap-3 mt-3">
              <button
                onClick={() => save.mutate()}
                disabled={save.isPending || !hasEdits}
                className="btn-primary inline-flex items-center gap-1.5 ml-auto"
              >
                {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {save.isPending ? 'Saving…' : 'Save assignments'}
              </button>
            </div>
          )}
        </>
      )}
      </CollapsibleSection>
    </div>
  );
}
