import {
  AlertCircle,
  CheckCircle2,
  Copy,
  History,
  Link2,
  Loader2,
  Play,
  Plus,
  Save,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, ApiClientError } from '../api';
import {
  addNodeToGraph,
  connectNodesInGraph,
  deleteNodeFromGraph,
  disconnectEdgeFromGraph,
  updateNodeInGraph,
} from '../features/editor/graphMutations';
import { createStarterWorkflow } from '../features/editor/starterWorkflow';
import { describeError, extractServerValidationIssues } from '../features/errors/errorUtils';
import { NodeInspector } from '../features/graph/NodeInspector';
import { WorkflowCanvas } from '../features/graph/WorkflowCanvas';
import { AppShell } from '../features/layout/AppShell';
import { RunHistoryPanel, type RunHistoryState } from '../features/run/RunHistoryPanel';
import { RunInputsPanel } from '../features/run/RunInputsPanel';
import { RunOutcomePanel } from '../features/run/RunOutcomePanel';
import { RunSummaryBar } from '../features/run/RunSummaryBar';
import { useRunProvenance } from '../features/run/useRunProvenance';
import { useWorkflowRunner } from '../features/run/useWorkflowRunner';
import {
  addOwnedWorkflowId,
  getEditToken,
  isOwnedWorkflow,
  setEditToken,
} from '../features/storage/workflowStorage';
import { SharePanel } from '../features/workflow/SharePanel';
import type {
  Graph,
  GraphNode,
  InputNode,
  NodeType,
  Position,
  RunDetail,
  ValidationIssue,
  Workflow,
} from '../types';
import { validateGraph } from '../validation';

const RECENT_RUNS_LIMIT = 20;

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; code: string; message: string }
  | {
      status: 'ready';
      workflow: Workflow;
      isNew: boolean;
      canEdit: boolean;
      savedFingerprint: string;
    };

type ActivePanel = 'inputs' | 'share' | 'runs' | null;

type SaveError =
  | { kind: 'forbidden'; message: string; issues: ValidationIssue[] }
  | { kind: 'error'; message: string; issues: ValidationIssue[] };

interface RouteLocationState {
  initialWorkflow?: Workflow;
}

const ADD_NODE_ACTIONS: ReadonlyArray<{ type: NodeType; label: string }> = [
  { type: 'input', label: 'Input' },
  { type: 'ai', label: 'AI step' },
  { type: 'join', label: 'Join' },
  { type: 'brief', label: 'Brief' },
];

function serializeWorkflowContent(workflow: Workflow): string {
  return JSON.stringify({
    name: workflow.name,
    description: workflow.description,
    graph: workflow.graph,
  });
}

function applyInputOverrides(graph: Graph, overrides: Record<string, string>): Graph {
  const keys = Object.keys(overrides);
  if (keys.length === 0) {
    return graph;
  }
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.type === 'input' && Object.hasOwn(overrides, node.id)
        ? { ...node, data: { ...node.data, text: overrides[node.id] } }
        : node,
    ),
  };
}

interface WorkflowRouteProps {
  isNew?: boolean;
}

export function WorkflowRoute({ isNew = false }: WorkflowRouteProps) {
  const { workflowId = '' } = useParams<{ workflowId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const locationStateRef = useRef<RouteLocationState | null>(null);
  locationStateRef.current = (location.state as RouteLocationState | null) ?? null;

  const routeKey = isNew ? '__new__' : workflowId;

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedSegmentIndex, setSelectedSegmentIndex] = useState<number | null>(null);
  const [outcomeCollapsed, setOutcomeCollapsed] = useState(false);
  const [inputOverrides, setInputOverrides] = useState<Record<string, string>>({});
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<SaveError | null>(null);
  const [runHistory, setRunHistory] = useState<RunHistoryState>({ status: 'loading' });

  const historyRequestRef = useRef(0);

  const loadRunHistory = useCallback(async (targetWorkflowId: string) => {
    const requestId = ++historyRequestRef.current;
    setRunHistory({ status: 'loading' });
    try {
      const runs = await api.listRuns(targetWorkflowId, { limit: RECENT_RUNS_LIMIT });
      if (historyRequestRef.current === requestId) {
        setRunHistory({ status: 'ready', runs });
      }
    } catch (error) {
      if (historyRequestRef.current === requestId) {
        setRunHistory({
          status: 'error',
          message: describeError(error, 'Unable to load recent runs.'),
        });
      }
    }
  }, []);

  const handleRunFinished = useCallback(
    (finishedRun: RunDetail) => {
      void loadRunHistory(finishedRun.workflowId);
    },
    [loadRunHistory],
  );

  const runner = useWorkflowRunner({
    workflowKey: routeKey,
    onRunFinished: handleRunFinished,
  });

  const loadWorkflow = useCallback(
    async (signal?: { cancelled: boolean }) => {
      setSelectedNodeId(null);
      setInputOverrides({});
      setActivePanel(null);
      setSaveError(null);
      setIsSaving(false);

      if (isNew) {
        const starter = createStarterWorkflow();
        setRunHistory({ status: 'ready', runs: [] });
        setState({
          status: 'ready',
          workflow: starter,
          isNew: true,
          canEdit: true,
          savedFingerprint: '',
        });
        return;
      }

      const preloaded = locationStateRef.current?.initialWorkflow;
      if (preloaded && (preloaded.id === workflowId || preloaded.slug === workflowId)) {
        setState({
          status: 'ready',
          workflow: preloaded,
          isNew: false,
          canEdit: !preloaded.isTemplate && isOwnedWorkflow(preloaded.id),
          savedFingerprint: serializeWorkflowContent(preloaded),
        });
        void loadRunHistory(preloaded.id);
        return;
      }

      setState({ status: 'loading' });
      setRunHistory({ status: 'loading' });

      try {
        const workflow = await api.getWorkflow(workflowId);
        if (!signal?.cancelled) {
          setState({
            status: 'ready',
            workflow,
            isNew: false,
            canEdit: !workflow.isTemplate && isOwnedWorkflow(workflow.id),
            savedFingerprint: serializeWorkflowContent(workflow),
          });
          void loadRunHistory(workflow.id);
        }
      } catch (error) {
        if (!signal?.cancelled) {
          if (error instanceof ApiClientError) {
            setState({
              status: 'error',
              code: error.code,
              message: describeError(error, 'Unable to load workflow.'),
            });
          } else {
            setState({
              status: 'error',
              code: 'UNKNOWN_ERROR',
              message: describeError(error, 'Unable to load workflow.'),
            });
          }
        }
      }
    },
    [isNew, loadRunHistory, workflowId],
  );

  useEffect(() => {
    const signal = { cancelled: false };
    void loadWorkflow(signal);
    return () => {
      signal.cancelled = true;
      historyRequestRef.current += 1;
    };
  }, [loadWorkflow]);

  const isEditable = state.status === 'ready' && state.canEdit;

  const isDirty = useMemo(() => {
    if (state.status !== 'ready') return false;
    if (state.isNew) return true;
    return serializeWorkflowContent(state.workflow) !== state.savedFingerprint;
  }, [state]);

  const mutateWorkflow = useCallback((updater: (workflow: Workflow) => Workflow) => {
    setState((prev) => {
      if (prev.status !== 'ready') return prev;
      return { ...prev, workflow: updater(prev.workflow) };
    });
  }, []);

  const mutateGraph = useCallback(
    (updater: (graph: Graph) => Graph) => {
      mutateWorkflow((workflow) => {
        const nextGraph = updater(workflow.graph);
        return {
          ...workflow,
          graph: nextGraph,
          nodeCount: nextGraph.nodes.length,
        };
      });
    },
    [mutateWorkflow],
  );

  const handleAddNode = useCallback(
    (type: NodeType) => {
      if (state.status !== 'ready') return;
      const result = addNodeToGraph(state.workflow.graph, type);
      setState({
        ...state,
        workflow: {
          ...state.workflow,
          graph: result.graph,
          nodeCount: result.graph.nodes.length,
        },
      });
      setSelectedNodeId(result.node.id);
    },
    [state],
  );

  const handleUpdateNode = useCallback(
    (nodeId: string, updater: (node: GraphNode) => GraphNode) => {
      mutateGraph((graph) => updateNodeInGraph(graph, nodeId, updater));
    },
    [mutateGraph],
  );

  const handleMoveNode = useCallback(
    (nodeId: string, position: Position) => {
      mutateGraph((graph) =>
        updateNodeInGraph(graph, nodeId, (node) => ({
          ...node,
          position,
        })),
      );
    },
    [mutateGraph],
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      mutateGraph((graph) => deleteNodeFromGraph(graph, nodeId));
      setSelectedNodeId((current) => (current === nodeId ? null : current));
      setInputOverrides((prev) => {
        if (!Object.hasOwn(prev, nodeId)) return prev;
        const next = { ...prev };
        delete next[nodeId];
        return next;
      });
    },
    [mutateGraph],
  );

  const handleConnectNodes = useCallback(
    (source: string, target: string) => {
      mutateGraph((graph) => connectNodesInGraph(graph, source, target));
    },
    [mutateGraph],
  );

  const handleDisconnectEdge = useCallback(
    (edgeId: string) => {
      mutateGraph((graph) => disconnectEdgeFromGraph(graph, edgeId));
    },
    [mutateGraph],
  );

  const inputNodes = useMemo<InputNode[]>(() => {
    if (state.status !== 'ready') return [];
    return state.workflow.graph.nodes.filter((node): node is InputNode => node.type === 'input');
  }, [state]);

  const activeOverrides = useMemo(() => {
    const validIds = new Set(inputNodes.map((node) => node.id));
    const cleaned: Record<string, string> = {};
    for (const [id, text] of Object.entries(inputOverrides)) {
      if (validIds.has(id)) {
        cleaned[id] = text;
      }
    }
    return cleaned;
  }, [inputNodes, inputOverrides]);

  const overrideCount = Object.keys(activeOverrides).length;

  const handleChangeOverride = useCallback(
    (nodeId: string, value: string) => {
      const baseNode = inputNodes.find((node) => node.id === nodeId);
      setInputOverrides((prev) => {
        if (baseNode && baseNode.data.text === value) {
          if (!Object.hasOwn(prev, nodeId)) return prev;
          const next = { ...prev };
          delete next[nodeId];
          return next;
        }
        return { ...prev, [nodeId]: value };
      });
    },
    [inputNodes],
  );

  const handleResetOverride = useCallback((nodeId: string) => {
    setInputOverrides((prev) => {
      if (!Object.hasOwn(prev, nodeId)) return prev;
      const next = { ...prev };
      delete next[nodeId];
      return next;
    });
  }, []);

  const editValidationIssues = useMemo(() => {
    if (state.status !== 'ready' || !isEditable) {
      return [];
    }
    return validateGraph(state.workflow.graph);
  }, [isEditable, state]);

  const runValidationIssues = useMemo(() => {
    if (state.status !== 'ready') {
      return [];
    }
    return validateGraph(applyInputOverrides(state.workflow.graph, activeOverrides));
  }, [activeOverrides, state]);

  const graphWideIssues = useMemo(
    () => editValidationIssues.filter((issue) => !issue.nodeId),
    [editValidationIssues],
  );

  const nameMissing = state.status === 'ready' && isEditable && state.workflow.name.trim().length === 0;

  const saveDisabled =
    state.status !== 'ready' ||
    !isEditable ||
    isSaving ||
    nameMissing ||
    editValidationIssues.length > 0 ||
    (!state.isNew && !isDirty);

  const handleSaveAsNew = useCallback(
    async (appendCopySuffix: boolean) => {
      if (state.status !== 'ready' || isSaving) return;
      const baseName = state.workflow.name.trim() || 'Untitled workflow';
      const targetName = appendCopySuffix ? `${baseName} (copy)` : baseName;

      setIsSaving(true);
      setSaveError(null);
      try {
        const created = await api.createWorkflow({
          name: targetName,
          description: state.workflow.description,
          graph: state.workflow.graph,
        });
        setEditToken(created.workflow.id, created.editToken);
        addOwnedWorkflowId(created.workflow.id);
        setIsSaving(false);
        navigate(`/w/${encodeURIComponent(created.workflow.id)}`, {
          replace: state.isNew,
          state: { initialWorkflow: created.workflow } satisfies RouteLocationState,
        });
      } catch (error) {
        setIsSaving(false);
        setSaveError({
          kind: 'error',
          message: describeError(error, 'Unable to save workflow.'),
          issues: extractServerValidationIssues(error),
        });
      }
    },
    [isSaving, navigate, state],
  );

  const handleSave = useCallback(async () => {
    if (state.status !== 'ready' || saveDisabled) return;

    if (state.isNew) {
      await handleSaveAsNew(false);
      return;
    }

    const token = getEditToken(state.workflow.id);
    if (!token) {
      setSaveError({
        kind: 'forbidden',
        message:
          'Your edit token for this workflow is missing. Save your current changes as a new workflow instead.',
        issues: [],
      });
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const updated = await api.updateWorkflow(state.workflow.id, token, {
        name: state.workflow.name.trim(),
        description: state.workflow.description,
        graph: state.workflow.graph,
      });
      setState((prev) =>
        prev.status === 'ready'
          ? {
              ...prev,
              workflow: updated,
              isNew: false,
              savedFingerprint: serializeWorkflowContent(updated),
            }
          : prev,
      );
      setIsSaving(false);
    } catch (error) {
      setIsSaving(false);
      if (error instanceof ApiClientError && error.status === 403) {
        setSaveError({
          kind: 'forbidden',
          message:
            'Changes could not be saved because this browser’s edit token was rejected. You can save your current edits as a new workflow instead.',
          issues: [],
        });
        return;
      }
      setSaveError({
        kind: 'error',
        message: describeError(error, 'Unable to save changes.'),
        issues: extractServerValidationIssues(error),
      });
    }
  }, [handleSaveAsNew, saveDisabled, state]);

  const runDisabledReason = useMemo(() => {
    if (state.status !== 'ready') return null;
    if (state.isNew) return 'Save this workflow before running.';
    if (runValidationIssues.length > 0) {
      return `Fix ${runValidationIssues.length} validation ${
        runValidationIssues.length === 1 ? 'issue' : 'issues'
      } before running.`;
    }
    if (runner.isRunning) return 'A run is already in progress.';
    return null;
  }, [runValidationIssues.length, runner.isRunning, state]);

  const handleStartRun = useCallback(() => {
    if (state.status !== 'ready' || runDisabledReason !== null) {
      return;
    }
    setActivePanel(null);
    void runner.startRun(
      state.workflow.id,
      overrideCount > 0 ? activeOverrides : undefined,
    );
  }, [activeOverrides, overrideCount, runDisabledReason, runner, state]);

  const activeRunId = runner.activeRun?.id ?? null;

  useEffect(() => {
    setSelectedSegmentIndex(null);
    setOutcomeCollapsed(false);
    if (activeRunId && state.status === 'ready' && !state.isNew) {
      void loadRunHistory(state.workflow.id);
    }
    // Only refresh history when a new activeRunId starts on the current workflow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRunId]);

  const { nodeRunsById, nodeStatuses, directSourceNodeIds, highlightedNodeIds } = useRunProvenance(
    runner.activeRun,
    selectedSegmentIndex,
  );

  const showOutcomePanel =
    runner.activeRun !== null &&
    (runner.activeRun.status === 'succeeded' || runner.activeRun.status === 'failed');

  const togglePanel = (panel: Exclude<ActivePanel, null>) => {
    setActivePanel((current) => (current === panel ? null : panel));
  };

  const nodeLabelsById = useMemo<ReadonlyMap<string, string>>(() => {
    if (state.status !== 'ready') return new Map();
    return new Map(
      state.workflow.graph.nodes.map((node) => [node.id, node.data.label.trim() || node.id]),
    );
  }, [state]);

  const combinedEditIssues = useMemo(() => {
    if (!saveError || saveError.issues.length === 0) {
      return editValidationIssues;
    }
    return [...editValidationIssues, ...saveError.issues];
  }, [editValidationIssues, saveError]);

  const shareUrl = useMemo(() => {
    if (state.status !== 'ready' || state.isNew) return '';
    const key = state.workflow.slug ?? state.workflow.id;
    return `${window.location.origin}/w/${encodeURIComponent(key)}`;
  }, [state]);

  const latestRunId =
    runHistory.status === 'ready' && runHistory.runs.length > 0 ? runHistory.runs[0].id : null;

  const breadcrumbLabel =
    state.status === 'ready'
      ? state.workflow.name.trim() || 'Untitled workflow'
      : isNew
        ? 'New workflow'
        : workflowId;

  const headerAction =
    state.status === 'ready' && latestRunId ? (
      <Link
        to={`/r/${encodeURIComponent(latestRunId)}`}
        className="shrink-0 rounded-sm text-[13px] font-medium text-harbor-ink-soft whitespace-nowrap underline-offset-4 transition-colors hover:text-harbor-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-harbor-accent"
      >
        Latest run
      </Link>
    ) : undefined;

  const saveStatusText = isEditable
    ? isSaving
      ? 'Saving…'
      : state.status === 'ready' && state.isNew
        ? 'Unsaved'
        : isDirty
          ? 'Unsaved changes'
          : 'Saved'
    : 'Read-only';

  return (
    <AppShell
      fullWidth
      breadcrumbs={[
        { label: 'Workflows', to: '/' },
        { label: breadcrumbLabel },
      ]}
      headerAction={headerAction}
    >
      {state.status === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="flex min-h-0 flex-1 flex-col bg-harbor-wash-b"
        >
          <span className="sr-only">Loading workflow graph</span>
          <div className="border-b border-harbor-rule bg-white px-5 py-4 sm:px-7">
            <div className="h-6 w-52 animate-pulse rounded bg-harbor-tint-strong" />
            <div className="mt-2 h-4 w-96 max-w-full animate-pulse rounded bg-harbor-hover" />
          </div>
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:gap-3.5 lg:p-3.5">
            <div className="flex-1 animate-pulse bg-harbor-wash-b lg:rounded-2xl lg:border lg:border-harbor-border-soft" />
            <div className="h-48 border-t border-harbor-border bg-white p-6 lg:h-auto lg:w-[348px] lg:rounded-2xl lg:border xl:w-[376px]">
              <div className="h-4 w-28 rounded bg-harbor-tint-strong" />
              <div className="mt-3 h-4 w-full rounded bg-harbor-hover" />
              <div className="mt-2 h-4 w-4/5 rounded bg-harbor-hover" />
            </div>
          </div>
        </div>
      )}

      {state.status === 'error' && (
        <div className="mx-auto w-full max-w-[1160px] px-6 py-12 sm:px-8">
          <div
            role="alert"
            className="conservatory-card-shadow max-w-xl rounded-[16px] border border-red-200 bg-white p-6 text-sm text-harbor-ink"
          >
            <p className="font-display text-base font-semibold text-red-700">
              {state.code === 'NOT_FOUND' ? 'Workflow not found' : 'Failed to load workflow'}
            </p>
            <p className="mt-1.5 leading-relaxed text-harbor-ink-soft">{state.message}</p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                to="/"
                className="inline-flex min-h-10 items-center rounded-[9px] bg-harbor-accent px-4 py-2 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-harbor-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
              >
                Back to workflows
              </Link>
              {state.code !== 'NOT_FOUND' && (
                <button
                  type="button"
                  onClick={() => void loadWorkflow()}
                  className="inline-flex min-h-10 items-center rounded-[9px] border border-harbor-border bg-white px-4 py-2 text-sm font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                >
                  Try again
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {state.status === 'ready' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-harbor-rule bg-white px-5 py-3 sm:px-7">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
              <div className="min-w-0 flex-1">
                {isEditable ? (
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h1 className="m-0">
                        <label htmlFor="workflow-name-input" className="sr-only">
                          Workflow name
                        </label>
                        <input
                          id="workflow-name-input"
                          type="text"
                          value={state.workflow.name}
                          onChange={(event) => {
                            const value = event.target.value;
                            mutateWorkflow((workflow) => ({ ...workflow, name: value }));
                          }}
                          placeholder="Workflow name"
                          className="-ml-1.5 min-w-[180px] max-w-sm rounded-md border border-transparent px-1.5 py-0.5 font-display text-lg font-bold tracking-[-0.02em] text-harbor-ink transition-colors hover:border-harbor-border focus:border-harbor-accent focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
                        />
                      </h1>
                      <p className="shrink-0 text-xs text-harbor-muted tabular-nums whitespace-nowrap">
                        <span className={isDirty ? 'font-medium text-harbor-accent' : ''}>
                          {saveStatusText}
                        </span>{' '}
                        · {state.workflow.graph.nodes.length}{' '}
                        {state.workflow.graph.nodes.length === 1 ? 'node' : 'nodes'} ·{' '}
                        {state.workflow.graph.edges.length}{' '}
                        {state.workflow.graph.edges.length === 1 ? 'edge' : 'edges'}
                      </p>
                    </div>
                    <label htmlFor="workflow-description-input" className="sr-only">
                      Workflow description
                    </label>
                    <input
                      id="workflow-description-input"
                      type="text"
                      value={state.workflow.description}
                      onChange={(event) => {
                        const value = event.target.value;
                        mutateWorkflow((workflow) => ({ ...workflow, description: value }));
                      }}
                      placeholder="Add a short description (optional)"
                      className="-ml-1.5 w-full max-w-xl rounded-md border border-transparent px-1.5 py-0.5 text-[13.5px] text-harbor-ink-soft placeholder:text-harbor-muted transition-colors hover:border-harbor-border focus:border-harbor-accent focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
                    />
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                      <h1 className="truncate font-display text-lg font-bold tracking-[-0.02em] text-harbor-ink">
                        {state.workflow.name}
                      </h1>
                      <p className="shrink-0 text-xs text-harbor-muted tabular-nums whitespace-nowrap">
                        {state.workflow.isTemplate ? 'Template · ' : ''}
                        {saveStatusText} · {state.workflow.graph.nodes.length}{' '}
                        {state.workflow.graph.nodes.length === 1 ? 'node' : 'nodes'} ·{' '}
                        {state.workflow.graph.edges.length}{' '}
                        {state.workflow.graph.edges.length === 1 ? 'edge' : 'edges'}
                      </p>
                    </div>
                    {state.workflow.description && (
                      <p
                        className="mt-0.5 truncate text-[13.5px] text-harbor-ink-soft"
                        title={state.workflow.description}
                      >
                        {state.workflow.description}
                      </p>
                    )}
                  </>
                )}
              </div>

              <div className="flex shrink-0 flex-col items-start gap-1 lg:items-end">
                <div className="flex flex-wrap items-center gap-2">
                  {!state.isNew && (
                    <>
                      <button
                        type="button"
                        aria-expanded={activePanel === 'runs'}
                        aria-busy={runHistory.status === 'loading'}
                        onClick={() => togglePanel('runs')}
                        className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[12.5px] font-medium tabular-nums whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent ${
                          activePanel === 'runs'
                            ? 'bg-harbor-tint text-harbor-accent font-semibold'
                            : 'text-harbor-ink-soft hover:bg-harbor-hover hover:text-harbor-accent'
                        }`}
                      >
                        {runHistory.status === 'loading' ? (
                          <Loader2
                            className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                            aria-hidden="true"
                          />
                        ) : (
                          <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          Runs
                          {runHistory.status === 'ready' ? ` · ${runHistory.runs.length}` : ''}
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-expanded={activePanel === 'share'}
                        onClick={() => togglePanel('share')}
                        className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent ${
                          activePanel === 'share'
                            ? 'bg-harbor-tint text-harbor-accent font-semibold'
                            : 'text-harbor-ink-soft hover:bg-harbor-hover hover:text-harbor-accent'
                        }`}
                      >
                        <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Share</span>
                      </button>
                    </>
                  )}

                  {inputNodes.length > 0 && (
                    <button
                      type="button"
                      aria-expanded={activePanel === 'inputs'}
                      onClick={() => togglePanel('inputs')}
                      className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent ${
                        activePanel === 'inputs'
                          ? 'bg-harbor-tint text-harbor-accent font-semibold'
                          : 'text-harbor-ink-soft hover:bg-harbor-hover hover:text-harbor-accent'
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Run inputs{overrideCount > 0 ? ` · ${overrideCount} edited` : ''}
                      </span>
                    </button>
                  )}

                  {isEditable ? (
                    <button
                      type="button"
                      disabled={saveDisabled}
                      onClick={() => void handleSave()}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[9px] border border-harbor-border bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover disabled:cursor-not-allowed disabled:border-harbor-rule disabled:text-harbor-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                    >
                      {isSaving ? (
                        <Loader2
                          className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                      ) : (
                        <Save className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{isSaving ? 'Saving…' : 'Save'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleSaveAsNew(true)}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[9px] border border-harbor-border bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover disabled:cursor-not-allowed disabled:text-harbor-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                    >
                      {isSaving ? (
                        <Loader2
                          className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                      ) : (
                        <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{isSaving ? 'Saving…' : 'Save as my workflow'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={runDisabledReason !== null}
                    aria-describedby={
                      !nameMissing && runDisabledReason && !runner.isRunning
                        ? 'run-disabled-reason'
                        : undefined
                    }
                    onClick={handleStartRun}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[9px] bg-harbor-accent px-4 py-1.5 text-[12.5px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-harbor-accent-hover disabled:cursor-not-allowed disabled:bg-harbor-border disabled:text-harbor-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                  >
                    {runner.isRunning ? (
                      <>
                        <Loader2
                          className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                        <span>Running…</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Run</span>
                      </>
                    )}
                  </button>
                </div>

                {nameMissing ? (
                  <p className="text-xs text-red-700">Enter a workflow name to save.</p>
                ) : (
                  runDisabledReason &&
                  !runner.isRunning && (
                    <p
                      id="run-disabled-reason"
                      className={`text-xs ${
                        runValidationIssues.length > 0 && !state.isNew
                          ? 'text-red-700'
                          : 'text-harbor-muted'
                      }`}
                    >
                      {runDisabledReason}
                    </p>
                  )
                )}
              </div>
            </div>

            {isEditable && (
              <div
                role="toolbar"
                aria-label="Add workflow node"
                className="mt-3 flex flex-wrap items-center justify-between gap-4 border-t border-harbor-rule pt-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-xs font-medium text-harbor-muted">Add node</span>
                  {ADD_NODE_ACTIONS.map((action) => (
                    <button
                      key={action.type}
                      type="button"
                      aria-label={`Add ${action.label.toLowerCase()} node`}
                      onClick={() => handleAddNode(action.type)}
                      className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-[8px] border border-harbor-border bg-white px-3 py-1 text-xs font-medium text-harbor-ink whitespace-nowrap transition-colors hover:border-harbor-accent-soft hover:bg-harbor-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                    >
                      <Plus className="h-3.5 w-3.5 text-harbor-accent" aria-hidden="true" />
                      <span>{action.label}</span>
                    </button>
                  ))}
                </div>

                <div role="status" aria-live="polite" className="shrink-0 text-xs tabular-nums">
                  {editValidationIssues.length === 0 ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-green-800 whitespace-nowrap">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>0 issues</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Show ${editValidationIssues.length} validation ${editValidationIssues.length === 1 ? 'issue' : 'issues'} in inspector`}
                      onClick={() => setSelectedNodeId(null)}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 py-1 font-medium text-red-700 whitespace-nowrap transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {editValidationIssues.length}{' '}
                        {editValidationIssues.length === 1 ? 'issue' : 'issues'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {saveError && (
            <div
              role="alert"
              className="shrink-0 space-y-2 border-b border-red-200 bg-red-50/75 px-5 py-2.5 text-xs text-red-900 sm:px-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{saveError.message}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {saveError.kind === 'forbidden' && (
                    <button
                      type="button"
                      disabled={isSaving || editValidationIssues.length > 0}
                      onClick={() => void handleSaveAsNew(true)}
                      className="inline-flex min-h-8 items-center rounded-lg border border-red-300 bg-white px-3 py-1 font-semibold text-red-800 whitespace-nowrap transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                    >
                      {isSaving ? 'Saving…' : 'Save as my workflow'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSaveError(null)}
                    aria-label="Dismiss save error"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-red-700 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {saveError.issues.length > 0 && (
                <ul className="space-y-1 pl-5 text-red-800">
                  {saveError.issues.map((issue, index) => {
                    const nodeLabel = issue.nodeId
                      ? (nodeLabelsById.get(issue.nodeId) ?? issue.nodeId)
                      : null;
                    return (
                      <li key={`${issue.code}-${index}`}>
                        {issue.nodeId ? (
                          <button
                            type="button"
                            onClick={() => setSelectedNodeId(issue.nodeId!)}
                            className="rounded-sm font-medium text-red-900 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                          >
                            {nodeLabel}
                          </button>
                        ) : null}
                        {nodeLabel ? ': ' : ''}
                        {issue.message}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {activePanel === 'share' && !state.isNew && (
            <SharePanel
              shareUrl={shareUrl}
              isTemplate={state.workflow.isTemplate}
              onClose={() => setActivePanel(null)}
            />
          )}

          {activePanel === 'runs' && !state.isNew && (
            <RunHistoryPanel
              state={runHistory}
              onRefresh={() => void loadRunHistory(state.workflow.id)}
              onClose={() => setActivePanel(null)}
            />
          )}

          {activePanel === 'inputs' && inputNodes.length > 0 && (
            <RunInputsPanel
              inputNodes={inputNodes}
              overrides={activeOverrides}
              disabled={runner.isRunning}
              onChangeOverride={handleChangeOverride}
              onResetOverride={handleResetOverride}
              onResetAll={() => setInputOverrides({})}
              onClose={() => setActivePanel(null)}
            />
          )}

          <RunSummaryBar
            workflowId={state.workflow.id}
            state={runner.state}
            nodeLabelsById={nodeLabelsById}
            onSelectNode={setSelectedNodeId}
            onDismiss={runner.dismiss}
          />

          {isEditable && graphWideIssues.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              aria-label="Graph validation issues"
              className="shrink-0 border-b border-red-200 bg-red-50/75 px-5 py-2.5 text-xs text-red-800 sm:px-7"
            >
              <ul className="flex flex-wrap items-center gap-x-6 gap-y-1">
                {graphWideIssues.map((issue, index) => (
                  <li key={`${issue.code}-${index}`} className="flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="relative flex min-h-0 flex-1 flex-col bg-harbor-wash-b md:flex-row md:gap-2.5 md:p-2.5">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col md:gap-2.5">
              <WorkflowCanvas
                workflowKey={state.workflow.id}
                graph={state.workflow.graph}
                selectedNodeId={selectedNodeId}
                onSelectNode={setSelectedNodeId}
                editable={isEditable}
                issues={combinedEditIssues}
                nodeStatuses={nodeStatuses}
                highlightedNodeIds={highlightedNodeIds}
                directSourceNodeIds={directSourceNodeIds}
                onConnectNodes={handleConnectNodes}
                onDisconnectEdge={handleDisconnectEdge}
                onDeleteNode={handleDeleteNode}
                onMoveNode={handleMoveNode}
              />
              {showOutcomePanel && runner.activeRun && (
                <RunOutcomePanel
                  run={runner.activeRun}
                  selectedSegmentIndex={selectedSegmentIndex}
                  onSelectSegment={setSelectedSegmentIndex}
                  onSelectNode={setSelectedNodeId}
                  collapsible
                  collapsed={outcomeCollapsed}
                  onToggleCollapse={() => setOutcomeCollapsed((value) => !value)}
                />
              )}
            </div>
            <NodeInspector
              graph={state.workflow.graph}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              editable={isEditable}
              issues={combinedEditIssues}
              nodeRunsById={nodeRunsById}
              onUpdateNode={handleUpdateNode}
              onDeleteNode={handleDeleteNode}
              onConnectNodes={handleConnectNodes}
              onDisconnectEdge={handleDisconnectEdge}
            />
          </div>
        </div>
      )}
    </AppShell>
  );
}
