import { AlertCircle, ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { describeError } from '../features/errors/errorUtils';
import { AppShell } from '../features/layout/AppShell';
import {
  getOwnedWorkflowIds,
  removeOwnedWorkflowIds,
} from '../features/storage/workflowStorage';
import type { WorkflowSummary } from '../types';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      templates: WorkflowSummary[];
      owned: WorkflowSummary[];
      other: WorkflowSummary[];
      unavailableOwnedIds: string[];
    };

function formatUpdatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function toSummary(workflow: WorkflowSummary): WorkflowSummary {
  return {
    id: workflow.id,
    slug: workflow.slug,
    name: workflow.name,
    description: workflow.description,
    isTemplate: workflow.isTemplate,
    nodeCount: workflow.nodeCount,
    updatedAt: workflow.updatedAt,
  };
}

function workflowHref(workflow: WorkflowSummary): string {
  return `/w/${encodeURIComponent(workflow.slug ?? workflow.id)}`;
}

function DirectoryRows({ workflows }: { workflows: WorkflowSummary[] }) {
  return (
    <ul className="divide-y divide-harbor-rule border-t border-b border-harbor-rule">
      {workflows.map((workflow) => (
        <li key={workflow.id}>
          <Link
            to={workflowHref(workflow)}
            className="group -mx-3 flex flex-col gap-2.5 rounded-lg px-3 py-5 transition-colors hover:bg-harbor-hover sm:flex-row sm:items-center sm:justify-between sm:gap-8 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent"
          >
            <div className="min-w-0 space-y-1">
              <p className="font-display text-[16px] font-semibold tracking-[-0.01em] text-harbor-ink transition-colors group-hover:text-harbor-accent">
                {workflow.name}
              </p>
              {workflow.description && (
                <p className="max-w-xl text-sm leading-relaxed text-harbor-ink-soft">
                  {workflow.description}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-3 text-xs text-harbor-muted tabular-nums whitespace-nowrap">
              <span>
                {workflow.nodeCount} {workflow.nodeCount === 1 ? 'node' : 'nodes'}
              </span>
              <span aria-hidden="true" className="text-harbor-border">
                ·
              </span>
              <span>Updated {formatUpdatedDate(workflow.updatedAt)}</span>
              <ArrowRight
                className="h-4 w-4 text-harbor-edge transition-transform group-hover:translate-x-0.5 group-hover:text-harbor-accent"
                aria-hidden="true"
              />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function OwnedCompactRows({ workflows }: { workflows: WorkflowSummary[] }) {
  return (
    <ul className="mt-4 divide-y divide-harbor-border-soft border-t border-harbor-border-soft">
      {workflows.map((workflow) => (
        <li key={workflow.id}>
          <Link
            to={workflowHref(workflow)}
            className="group -mx-2.5 flex items-start justify-between gap-3 rounded-lg px-2.5 py-3 transition-colors hover:bg-white/75 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent"
          >
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-harbor-ink transition-colors group-hover:text-harbor-accent">
                {workflow.name}
              </p>
              <p className="mt-0.5 text-xs text-harbor-muted tabular-nums">
                {workflow.nodeCount} {workflow.nodeCount === 1 ? 'node' : 'nodes'} ·{' '}
                {formatUpdatedDate(workflow.updatedAt)}
              </p>
            </div>
            <ArrowRight
              className="mt-1 h-3.5 w-3.5 shrink-0 text-harbor-edge transition-transform group-hover:translate-x-0.5 group-hover:text-harbor-accent"
              aria-hidden="true"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function StandupPreviewDiagram() {
  return (
    <svg viewBox="0 0 640 164" className="w-full" fill="none" aria-hidden="true">
      <path
        d="M126 30 C164 30, 164 82, 202 82 M126 82 H202 M126 134 C164 134, 164 82, 202 82"
        stroke="#90aa9b"
        strokeWidth="1.6"
      />
      <path d="M322 82 C352 82, 352 50, 382 50" stroke="#1b633e" strokeWidth="2.1" />
      <path d="M322 82 C352 82, 352 114, 382 114" stroke="#90aa9b" strokeWidth="1.6" />
      <path d="M502 50 C524 50, 524 82, 544 82" stroke="#1b633e" strokeWidth="2.1" />
      <path d="M502 114 C524 114, 524 82, 544 82" stroke="#90aa9b" strokeWidth="1.6" />
      <g
        fontFamily="DM Sans, ui-sans-serif, system-ui, sans-serif"
        fontSize="12"
        fontWeight="500"
        fill="#132119"
      >
        <rect x="8" y="12" width="118" height="36" rx="10" fill="#ffffff" stroke="#cbdbd0" />
        <text x="67" y="34" textAnchor="middle">
          Alex notes
        </text>
        <rect x="8" y="64" width="118" height="36" rx="10" fill="#ffffff" stroke="#cbdbd0" />
        <text x="67" y="86" textAnchor="middle">
          Priya notes
        </text>
        <rect x="8" y="116" width="118" height="36" rx="10" fill="#ffffff" stroke="#cbdbd0" />
        <text x="67" y="138" textAnchor="middle">
          Sam notes
        </text>
        <rect x="202" y="64" width="120" height="36" rx="10" fill="#f3f8f4" stroke="#90aa9b" />
        <text x="262" y="86" textAnchor="middle">
          Combine updates
        </text>
        <rect
          x="382"
          y="32"
          width="120"
          height="36"
          rx="10"
          fill="#dfece2"
          stroke="#1b633e"
          strokeWidth="1.8"
        />
        <text x="442" y="54" textAnchor="middle" fontWeight="600" fill="#1b633e">
          Extract blockers
        </text>
        <rect x="382" y="96" width="120" height="36" rx="10" fill="#ffffff" stroke="#cbdbd0" />
        <text x="442" y="118" textAnchor="middle">
          Extract wins
        </text>
        <rect
          x="544"
          y="64"
          width="88"
          height="36"
          rx="10"
          fill="#f3f8f4"
          stroke="#1b633e"
          strokeWidth="1.4"
        />
        <text x="588" y="86" textAnchor="middle" fontWeight="600">
          Brief
        </text>
      </g>
    </svg>
  );
}

export function WorkflowListRoute() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const loadWorkflows = useCallback(async (signal?: { cancelled: boolean }) => {
    setState({ status: 'loading' });
    try {
      const listed = await api.listWorkflows();
      const byId = new Map<string, WorkflowSummary>(listed.map((item) => [item.id, item]));
      const ownedIds = getOwnedWorkflowIds();
      const missingOwnedIds = ownedIds.filter((id) => !byId.has(id));
      const unavailableOwnedIds: string[] = [];

      if (missingOwnedIds.length > 0) {
        const fetched = await Promise.allSettled(
          missingOwnedIds.map((id) => api.getWorkflow(id)),
        );
        fetched.forEach((result, index) => {
          const requestedId = missingOwnedIds[index];
          if (result.status === 'fulfilled') {
            byId.set(result.value.id, toSummary(result.value));
          } else {
            unavailableOwnedIds.push(requestedId);
          }
        });
      }

      const ownedIdSet = new Set(ownedIds);
      const owned: WorkflowSummary[] = [];
      const templates: WorkflowSummary[] = [];
      const other: WorkflowSummary[] = [];

      for (const workflow of byId.values()) {
        if (workflow.isTemplate) {
          templates.push(workflow);
        } else if (ownedIdSet.has(workflow.id)) {
          owned.push(workflow);
        } else {
          other.push(workflow);
        }
      }

      owned.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      other.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      templates.sort((a, b) => a.name.localeCompare(b.name));

      if (!signal?.cancelled) {
        setState({ status: 'ready', templates, owned, other, unavailableOwnedIds });
      }
    } catch (error) {
      if (!signal?.cancelled) {
        setState({
          status: 'error',
          message: describeError(error, 'Unable to load workflows.'),
        });
      }
    }
  }, []);

  useEffect(() => {
    const signal = { cancelled: false };
    void loadWorkflows(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [loadWorkflows]);

  const handleRemoveUnavailable = (ids: string[]) => {
    removeOwnedWorkflowIds(ids);
    setState((prev) =>
      prev.status === 'ready' ? { ...prev, unavailableOwnedIds: [] } : prev,
    );
  };

  const isEmpty =
    state.status === 'ready' &&
    state.templates.length === 0 &&
    state.owned.length === 0 &&
    state.other.length === 0 &&
    state.unavailableOwnedIds.length === 0;

  const featuredTemplate =
    state.status === 'ready'
      ? (state.templates.find(
          (tpl) => tpl.slug === 'standup-digest' || tpl.name.toLowerCase() === 'standup digest',
        ) ?? state.templates[0])
      : undefined;

  const featuredHref = featuredTemplate ? workflowHref(featuredTemplate) : '/w/standup-digest';
  const featuredLabel = featuredTemplate ? featuredTemplate.name : 'Standup digest';
  const featuredNodeCount = featuredTemplate ? featuredTemplate.nodeCount : 7;

  return (
    <AppShell
      bleed
      headerTone="canopy"
      headerAction={
        <Link
          to="/w/new"
          className="inline-flex min-h-9 shrink-0 items-center rounded-[9px] bg-white px-[18px] py-2 text-[13px] font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          New workflow
        </Link>
      }
    >
      <section className="relative">
        <div className="canopy-hero pb-28 pt-14 sm:pb-36 sm:pt-18 lg:pt-20">
          <div className="mx-auto max-w-3xl px-6 text-center sm:px-8">
            <h1 className="font-display text-[clamp(2.35rem,4.6vw,3.45rem)] font-bold leading-[1.06] tracking-[-0.03em] text-white">
              Turn team notes into{' '}
              <em className="font-editorial font-medium italic tracking-[-0.02em] text-[#e5f5ea]">
                traceable
              </em>{' '}
              briefs
            </h1>
            <p className="mx-auto mt-4 max-w-[54ch] text-[15.5px] leading-[1.6] text-white/95">
              Open a workflow graph to inspect its steps and prompts, see how outputs merge, and
              trace every brief citation back to its sources.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/w/new"
                className="inline-flex min-h-10 items-center rounded-[9px] bg-canopy-deep px-5 py-2.5 text-[13.5px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-canopy-deep-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                New workflow
              </Link>
              <Link
                to={featuredHref}
                className="inline-flex min-h-10 items-center rounded-[9px] bg-white px-5 py-2.5 text-[13.5px] font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Open {featuredLabel}
              </Link>
            </div>
            <aside
              aria-label="Data visibility notice"
              className="mx-auto mt-5 max-w-[56ch] text-xs leading-relaxed text-white/90"
            >
              Workflows, inputs, and outputs are stored and viewable by anyone with the link. Do not
              enter confidential, personal, or sensitive data.
            </aside>
          </div>
        </div>

        <div className="mx-auto -mt-20 w-full max-w-[920px] px-6 sm:-mt-26 sm:px-8">
          <Link
            to={featuredHref}
            aria-label={`Open ${featuredLabel} template (${featuredNodeCount} nodes)`}
            className="group conservatory-card-shadow block w-full rounded-[20px] border border-harbor-border bg-white p-5 text-left transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-harbor-accent sm:px-7 sm:py-6"
          >
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <strong className="font-display text-[15px] font-semibold text-harbor-ink">
                {featuredLabel}
              </strong>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs text-harbor-muted tabular-nums whitespace-nowrap transition-colors group-hover:text-harbor-accent">
                <span>
                  Template · {featuredNodeCount}{' '}
                  {featuredNodeCount === 1 ? 'node' : 'nodes'} · Open
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </div>

            <StandupPreviewDiagram />

            <div className="mt-4 border-t border-harbor-rule pt-3.5 text-xs leading-relaxed text-harbor-ink-soft sm:flex sm:items-baseline sm:justify-between sm:gap-6">
              <span>
                <span className="font-semibold text-harbor-accent">Cited segment:</span> Two
                external approvals block release tasks: staging database credentials from Ops and
                legal sign-off on export retention copy.
              </span>
              <span className="mt-1 block shrink-0 text-harbor-muted whitespace-nowrap sm:mt-0">
                Sources: Extract blockers
              </span>
            </div>
          </Link>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1160px] px-6 py-12 sm:px-8 lg:py-16">
        {state.status === 'loading' && (
          <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            className="grid gap-10 lg:grid-cols-[308px_minmax(0,1fr)] lg:gap-12"
          >
            <span className="sr-only">Loading workflows</span>
            <div className="animate-pulse rounded-[14px] border border-harbor-border-soft bg-harbor-tint p-6">
              <div className="h-4 w-28 rounded bg-harbor-border" />
              <div className="mt-2 h-3.5 w-20 rounded bg-harbor-wash-a" />
              <div className="mt-5 h-3.5 w-full rounded bg-white/80" />
              <div className="mt-2 h-3.5 w-4/5 rounded bg-white/80" />
            </div>
            <div className="divide-y divide-harbor-rule border-t border-b border-harbor-rule">
              {[0, 1, 2].map((index) => (
                <div key={index} className="animate-pulse py-5">
                  <div className="h-5 w-44 rounded bg-harbor-tint-strong" />
                  <div className="mt-2.5 h-4 w-96 max-w-full rounded bg-harbor-hover" />
                </div>
              ))}
            </div>
          </div>
        )}

        {state.status === 'error' && (
          <div
            role="alert"
            className="rounded-[14px] border border-red-200 bg-white p-6 text-sm text-harbor-ink"
          >
            <p className="font-display font-semibold text-red-700">Failed to load workflows</p>
            <p className="mt-1 text-harbor-ink-soft">{state.message}</p>
            <button
              type="button"
              onClick={() => void loadWorkflows()}
              className="mt-4 inline-flex min-h-10 items-center rounded-[9px] bg-harbor-accent px-4 py-2 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-harbor-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              Try again
            </button>
          </div>
        )}

        {isEmpty && (
          <div className="rounded-[14px] border border-harbor-border bg-harbor-wash-c p-10 text-center text-sm text-harbor-ink-soft">
            No workflows are available yet.
          </div>
        )}

        {state.status === 'ready' && !isEmpty && (
          <div className="grid gap-10 lg:grid-cols-[308px_minmax(0,1fr)] lg:items-start lg:gap-12">
            <section aria-labelledby="owned-workflows-heading" className="space-y-3">
              <div className="rounded-[14px] border border-harbor-border-soft bg-harbor-tint p-6">
                <h2
                  id="owned-workflows-heading"
                  className="font-display text-[15px] font-semibold tracking-[-0.01em] text-harbor-ink"
                >
                  Your workflows
                </h2>
                <p className="mt-0.5 text-xs text-harbor-muted tabular-nums">
                  {state.owned.length} {state.owned.length === 1 ? 'workflow' : 'workflows'}
                </p>

                {state.owned.length > 0 ? (
                  <OwnedCompactRows workflows={state.owned} />
                ) : (
                  <>
                    <p className="mt-4 text-[13px] leading-relaxed text-harbor-ink-soft">
                      You haven’t saved any workflows yet. Start from a minimal starter graph or
                      save a copy of any template.
                    </p>
                    <Link
                      to="/w/new"
                      className="mt-4 inline-flex rounded-sm text-[13px] font-semibold text-harbor-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                    >
                      Create a new workflow
                    </Link>
                  </>
                )}
              </div>

              {state.unavailableOwnedIds.length > 0 && (
                <div
                  role="status"
                  className="space-y-2.5 rounded-[12px] border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                      aria-hidden="true"
                    />
                    <p className="min-w-0 leading-relaxed break-words">
                      {state.unavailableOwnedIds.length}{' '}
                      {state.unavailableOwnedIds.length === 1
                        ? 'workflow saved in this browser could no longer be loaded'
                        : 'workflows saved in this browser could no longer be loaded'}
                      :{' '}
                      <span className="font-mono">{state.unavailableOwnedIds.join(', ')}</span>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveUnavailable(state.unavailableOwnedIds)}
                    className="inline-flex min-h-8 items-center rounded-lg border border-amber-300 bg-white px-3 py-1 font-semibold text-amber-950 whitespace-nowrap transition-colors hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                  >
                    Remove from list
                  </button>
                </div>
              )}
            </section>

            <div className="min-w-0 space-y-10">
              {state.templates.length > 0 && (
                <section aria-labelledby="templates-heading" className="space-y-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <h2
                      id="templates-heading"
                      className="font-display text-[15px] font-semibold tracking-[-0.01em] text-harbor-ink"
                    >
                      Templates
                    </h2>
                    <span className="text-xs text-harbor-muted tabular-nums">
                      {state.templates.length}{' '}
                      {state.templates.length === 1 ? 'workflow' : 'workflows'}
                    </span>
                  </div>
                  <DirectoryRows workflows={state.templates} />
                </section>
              )}

              {state.other.length > 0 && (
                <section aria-labelledby="other-workflows-heading" className="space-y-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <h2
                      id="other-workflows-heading"
                      className="font-display text-[15px] font-semibold tracking-[-0.01em] text-harbor-ink"
                    >
                      Shared workflows
                    </h2>
                    <span className="text-xs text-harbor-muted tabular-nums">
                      {state.other.length} {state.other.length === 1 ? 'workflow' : 'workflows'}
                    </span>
                  </div>
                  <DirectoryRows workflows={state.other} />
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
