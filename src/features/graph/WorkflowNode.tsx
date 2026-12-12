import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { AlertCircle, Cpu, FileCheck2, FileText, GitMerge } from 'lucide-react';
import type { NodeRunStatus, NodeType } from '../../types';
import { NodeRunStatusIcon } from '../run/NodeRunSection';
import { NODE_RUN_STATUS_META } from '../run/runStatusMeta';
import { NODE_TYPE_META } from './nodeMeta';

export type ProvenanceRole = 'direct' | 'ancestor' | 'dimmed';

export interface WorkflowNodeData extends Record<string, unknown> {
  nodeType: NodeType;
  label: string;
  editable?: boolean;
  issueCount?: number;
  firstIssueMessage?: string;
  runStatus?: NodeRunStatus;
  provenanceRole?: ProvenanceRole;
}

export type FlowWorkflowNode = Node<WorkflowNodeData, 'workflowNode'>;

function NodeTypeIcon({ type, className }: { type: NodeType; className: string }) {
  switch (type) {
    case 'input':
      return <FileText className={className} aria-hidden="true" />;
    case 'ai':
      return <Cpu className={className} aria-hidden="true" />;
    case 'join':
      return <GitMerge className={className} aria-hidden="true" />;
    case 'brief':
      return <FileCheck2 className={className} aria-hidden="true" />;
  }
}

export function WorkflowNode({ data, selected }: NodeProps<FlowWorkflowNode>) {
  const meta = NODE_TYPE_META[data.nodeType];
  const editable = Boolean(data.editable);
  const issueCount = data.issueCount ?? 0;
  const hasIssues = editable && issueCount > 0;
  const runStatus = data.runStatus;
  const provenanceRole = data.provenanceRole;
  const displayLabel = data.label.trim().length > 0 ? data.label : 'Untitled node';

  const surfaceClass = selected
    ? 'border-harbor-accent bg-white ring-2 ring-harbor-accent/20'
    : provenanceRole === 'direct'
      ? 'border-harbor-accent bg-harbor-tint-strong/55 ring-2 ring-harbor-accent/20'
      : provenanceRole === 'ancestor'
        ? 'border-harbor-accent-soft bg-harbor-hover'
        : hasIssues || runStatus === 'failed'
          ? 'border-red-300 bg-white hover:border-red-400'
          : runStatus === 'running'
            ? 'border-harbor-accent-soft bg-white hover:border-harbor-accent'
            : 'border-harbor-border bg-white hover:border-harbor-edge';

  const opacityClass = !selected && provenanceRole === 'dimmed' ? 'opacity-40' : 'opacity-100';

  const handleClass = editable
    ? '!h-3 !w-3 !border-2 !border-white !bg-harbor-edge hover:!bg-harbor-accent'
    : '!h-2.5 !w-2.5 !border-2 !border-white !bg-harbor-edge';

  return (
    <div
      className={`conservatory-node-shadow w-[232px] rounded-[14px] border px-4 py-3.5 text-left transition-[border-color,background-color,opacity,box-shadow] ${surfaceClass} ${opacityClass}`}
    >
      {meta.hasTarget && (
        <Handle
          type="target"
          position={Position.Left}
          isConnectable={editable}
          aria-hidden="true"
          className={handleClass}
        />
      )}

      <div className={`flex items-center gap-1.5 text-xs font-medium ${meta.accentTextClass}`}>
        <NodeTypeIcon type={data.nodeType} className="h-3.5 w-3.5 shrink-0" />
        <span>{meta.label}</span>
      </div>
      <p
        className={`mt-1.5 truncate font-display text-[14.5px] font-semibold tracking-[-0.01em] ${
          data.label.trim().length > 0 ? 'text-harbor-ink' : 'text-harbor-muted'
        }`}
        title={displayLabel}
      >
        {displayLabel}
      </p>

      {hasIssues && (
        <div
          className="mt-2.5 flex items-start gap-1.5 border-t border-red-100 pt-2 text-xs text-red-700"
          title={data.firstIssueMessage}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {issueCount === 1
              ? (data.firstIssueMessage ?? '1 issue')
              : `${issueCount} issues`}
          </span>
        </div>
      )}

      {runStatus && (
        <div
          className={`mt-2.5 flex items-center gap-1.5 border-t border-harbor-rule pt-2 text-xs font-medium ${NODE_RUN_STATUS_META[runStatus].textClass}`}
        >
          <NodeRunStatusIcon status={runStatus} />
          <span>{NODE_RUN_STATUS_META[runStatus].label}</span>
        </div>
      )}

      {meta.hasSource && (
        <Handle
          type="source"
          position={Position.Right}
          isConnectable={editable}
          aria-hidden="true"
          className={handleClass}
        />
      )}
    </div>
  );
}
