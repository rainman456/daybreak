import {
  AlertCircle,
  ArrowRight,
  Cpu,
  Database,
  GitBranch,
  MessagesSquare,
  Slack,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { describeError } from '../features/errors/errorUtils';
import { AppShell } from '../features/layout/AppShell';
import { BrandMark } from '../features/layout/BrandMark';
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
              <p className="font-display text-[16px] font-medium tracking-[-0.01em] text-harbor-ink transition-colors group-hover:text-harbor-accent">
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
      headerNav={
        <>
          <a
            href="#templates"
            className="rounded-sm text-harbor-ink transition-colors hover:text-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            Templates
          </a>
          <a
            href="#how-it-works"
            className="rounded-sm text-harbor-ink transition-colors hover:text-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            How it works
          </a>
        </>
      }
      headerAction={
        <div className="flex items-center gap-3">
          <Link
            to={featuredHref}
            className="hidden min-h-9 shrink-0 items-center rounded-[8px] border border-harbor-ink bg-white px-[18px] py-2 text-[13px] font-medium text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent sm:inline-flex"
          >
            Open {featuredLabel}
          </Link>
          <Link
            to="/w/new"
            className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-[8px] bg-harbor-ink px-[18px] py-2 text-[13px] font-medium text-white whitespace-nowrap transition-colors hover:bg-[#2b2b2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            New workflow
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      }
    >
      <section className="hero-gradient relative overflow-hidden border-b border-harbor-rule">
        <svg
          aria-hidden="true"
          viewBox="0 0 780 330"
          fill="none"
          preserveAspectRatio="xMaxYMin slice"
          className="pointer-events-none absolute top-0 right-0 h-[330px] w-[780px] max-w-[72%] opacity-80"
        >
          <g stroke="#C4E3D5" strokeWidth="1">
            {[30, 48, 66, 84, 102, 120, 138, 156, 174, 192, 210, 228, 246, 264, 282, 300].map(
              (y) => (
                <path
                  key={y}
                  d={`M-40 ${y} C 160 ${y + 60}, 300 ${y - 50}, 520 ${y + 30} S 760 ${y - 20}, 820 ${y + 40}`}
                />
              ),
            )}
          </g>
        </svg>

        <div className="relative mx-auto grid max-w-[1116px] items-start gap-10 px-6 pt-14 pb-0 sm:px-8 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:gap-8 lg:pt-24">
          <div className="max-w-[460px] pb-16">
            <h1 className="font-sans text-[clamp(2.1rem,4vw,2.85rem)] leading-[1.09] font-normal tracking-[-0.015em] text-harbor-ink">
              Turn messy notes
              <br />
              into traceable briefs
            </h1>
            <p className="mt-5 max-w-[40ch] text-[17px] leading-[1.4] text-harbor-ink">
              Build a small workflow graph, run it with AI, and get one team brief where every
              line is traceable to the notes that produced it.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3.5">
              <Link
                to="/w/new"
                className="inline-flex min-h-10 items-center rounded-[8px] bg-harbor-ink px-5 py-2.5 text-[15px] font-normal text-white whitespace-nowrap transition-colors hover:bg-[#2b2b2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
              >
                New workflow
              </Link>
              <Link
                to={featuredHref}
                className="inline-flex min-h-10 items-center rounded-[8px] border border-harbor-ink bg-white px-5 py-2.5 text-[15px] font-normal text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
              >
                Open {featuredLabel}
              </Link>
            </div>
            <p className="mt-6 text-[12.5px] text-harbor-muted">
              Shared briefs are public by link: <span className="font-mono">/r/&lt;id&gt;</span>
            </p>
          </div>

          <Link
            to={featuredHref}
            aria-label={`Open ${featuredLabel} template (${featuredNodeCount} nodes)`}
            className="group block min-w-0 overflow-hidden rounded-t-[10px] border border-b-0 border-harbor-border bg-white text-left shadow-[0_8px_30px_rgba(20,40,30,0.08)] transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-harbor-accent lg:-mr-[46px] lg:mt-[66px]"
          >
            <div className="flex h-[43px] items-center gap-2.5 border-b border-harbor-rule px-3.5">
              <BrandMark size={18} className="shrink-0 text-harbor-accent" />
              <span className="text-xs font-semibold text-harbor-ink">{featuredLabel}</span>
              <span aria-hidden="true" className="h-[18px] w-px bg-harbor-rule" />
              <span className="rounded-full bg-[#f5f5f5] px-2.5 py-[3px] text-[11px] text-harbor-ink-soft whitespace-nowrap">
                {featuredNodeCount} nodes
              </span>
              <span className="hidden rounded-full bg-[#f5f5f5] px-2.5 py-[3px] text-[11px] text-harbor-ink-soft whitespace-nowrap sm:inline">
                Brief and provenance
              </span>
            </div>

            <div className="grid sm:grid-cols-[34%_minmax(0,1fr)]">
              <div className="hidden border-r border-harbor-rule bg-[#f9f9f7] pt-2.5 sm:block">
                <p className="px-3 pb-2 text-xs font-medium text-harbor-ink">Execution steps</p>
                {[
                  { label: 'Alex (backend)', active: false },
                  { label: 'Priya (frontend)', active: false },
                  { label: 'Sam (QA)', active: false },
                  { label: 'All updates', active: false },
                  { label: 'Blockers', active: true },
                  { label: 'Wins and dates', active: false },
                  { label: 'Morning brief', active: false },
                ].map((step) => (
                  <div
                    key={step.label}
                    className={
                      step.active
                        ? 'mx-1 flex h-[27px] items-center rounded-[6px] bg-harbor-tint-strong px-2 text-xs text-harbor-ink'
                        : 'flex h-[27px] items-center gap-2 px-3 text-xs text-harbor-ink'
                    }
                  >
                    {!step.active && (
                      <svg
                        className="h-[11px] w-[11px] shrink-0 text-[#9aa39f]"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <path d="m8.5 12.2 2.4 2.4 4.6-4.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                    <span className="truncate">{step.label}</span>
                  </div>
                ))}
              </div>

              <div className="min-w-0 p-3.5">
                <p className="mb-1.5 text-xs font-semibold text-harbor-ink">Step description</p>
                <p className="mb-3.5 text-xs leading-[1.5] text-harbor-ink-soft">
                  List every blocker mentioned in the updates, who is blocked, and what work is
                  delayed as a result.
                </p>
                <div className="mb-2.5 rounded-[8px] border border-harbor-rule p-2.5">
                  <p className="mb-1 text-xs font-semibold text-harbor-ink">Cited brief segment</p>
                  <p className="text-xs leading-[1.5] text-harbor-ink-soft">
                    Two external approvals block release tasks: staging database credentials from
                    Ops and legal sign-off on the export retention copy.
                  </p>
                </div>
                <div className="rounded-[8px] border border-harbor-rule p-2.5">
                  <p className="mb-1 text-xs font-semibold text-harbor-ink">
                    Upstream provenance trace
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-harbor-ink-soft">
                    <GitBranch className="h-2.5 w-2.5 shrink-0 text-[#9aa39f]" aria-hidden="true" />
                    Blockers ← All updates ← Alex, Priya, Sam
                  </p>
                  <p className="mt-1 ml-4 border-l border-harbor-border pl-2 text-[10px] leading-[1.9] text-harbor-muted">
                    Run 4f2c · 12 Nov 2026
                  </p>
                </div>
              </div>
            </div>
          </Link>
        </div>
      </section>

      <section aria-label="What Daybreak runs on" className="border-b border-harbor-rule bg-white">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center gap-x-8 gap-y-4 px-6 py-5 sm:px-8">
          <p className="text-[11px] font-semibold tracking-[0.08em] text-harbor-muted uppercase">
            Runs on
          </p>
          <ul className="flex flex-wrap items-center gap-x-8 gap-y-3">
            {[
              { label: 'Netlify AI Gateway', icon: Cpu },
              { label: 'Netlify Database', icon: Database },
              { label: 'Slack', icon: Slack },
              { label: 'Discord', icon: MessagesSquare },
            ].map(({ label, icon: Icon }) => (
              <li
                key={label}
                className="flex items-center gap-2 text-[13px] font-medium text-harbor-ink-soft"
              >
                <Icon className="h-4 w-4 text-harbor-accent" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        aria-label="Daybreak at a glance"
        className="border-b border-harbor-rule bg-harbor-wash-c"
      >
        <div className="mx-auto grid max-w-[1160px] grid-cols-2 gap-x-6 gap-y-5 px-6 py-6 sm:px-8 lg:grid-cols-4">
          {[
            {
              key: 'Templates',
              value: `${state.status === 'ready' ? state.templates.length : 4} pre-seeded workflows`,
            },
            { key: 'Provenance', value: 'Every brief line cited' },
            { key: 'Model calls', value: 'Netlify AI Gateway' },
            { key: 'Storage', value: 'Netlify Database' },
          ].map((item) => (
            <div key={item.key}>
              <p className="text-[11px] font-semibold tracking-[0.08em] text-harbor-muted uppercase">
                {item.key}
              </p>
              <p className="mt-1 font-display text-[14.5px] font-semibold tracking-[-0.01em] text-harbor-ink">
                {item.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section
        id="how-it-works"
        aria-label="Get started"
        className="border-b border-harbor-rule bg-white"
      >
        <div className="mx-auto flex max-w-[868px] flex-wrap items-center justify-between gap-6 px-6 py-12 sm:px-8 lg:py-14">
          <div>
            <h2 className="font-sans text-[clamp(1.3rem,2.6vw,1.7rem)] font-normal tracking-[-0.01em] text-harbor-ink">
              Build a brief your team can defend.
            </h2>
            <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-harbor-ink-soft">
              Start from a template, paste the raw notes, and follow every line back to its
              source.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/w/new"
              className="inline-flex min-h-10 items-center rounded-[8px] bg-harbor-ink px-5 py-2.5 text-[15px] font-normal text-white whitespace-nowrap transition-colors hover:bg-[#2b2b2b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              New workflow
            </Link>
            <Link
              to={featuredHref}
              className="inline-flex min-h-10 items-center rounded-[8px] border border-harbor-ink bg-white px-5 py-2.5 text-[15px] font-normal text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              Open {featuredLabel}
            </Link>
          </div>
        </div>
      </section>

      <div
        id="templates"
        className="mx-auto w-full max-w-[868px] scroll-mt-20 px-6 py-12 sm:px-8 lg:py-16"
      >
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
              <div className="rounded-[10px] bg-harbor-beige p-5 pb-6">
                <h2
                  id="owned-workflows-heading"
                  className="pt-3 font-sans text-[22px] font-normal tracking-[-0.01em] text-harbor-ink"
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
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="h-[33px] w-1.5 shrink-0 bg-harbor-accent" />
                <h2 className="font-sans text-[clamp(1.375rem,2.2vw,1.7rem)] font-normal tracking-[-0.01em] text-harbor-ink">
                  Start from a proven graph
                </h2>
              </div>
              {state.templates.length > 0 && (
                <section aria-labelledby="templates-heading" className="space-y-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <h2
                      id="templates-heading"
                      className="font-sans text-[18px] font-normal text-harbor-ink"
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
