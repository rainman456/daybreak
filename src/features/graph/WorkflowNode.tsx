import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { AlertCircle, Cpu, FileCheck2, FileText, GitMerge } from 'lucide-react';
import type { NodeRunStatus, NodeType } from '../../types';
import { NodeRunStatusIcon } from '../run/NodeRunSection';
import { NODE_RUN_STATUS_META } from '../run/runStatusMeta';
import { NODE_TYPE_META } from './nodeMeta';

export type ProvenanceRole = 'direct' | 'ancestor' | 'dimmed';
export type GraphDirection = 'TB' | 'LR';

export interface WorkflowNodeData extends Record<string, unknown> {
  nodeType: NodeType;
  label: string;
  editable?: boolean;
  issueCount?: number;
  firstIssueMessage?: string;
  runStatus?: NodeRunStatus;
  provenanceRole?: ProvenanceRole;
  direction?: GraphDirection;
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
  const direction: GraphDirection = data.direction ?? 'LR';
  const vertical = direction === 'TB';

  const surfaceClass = selected
    ? 'border-studio-amber ring-2 ring-studio-amber/60'
    : provenanceRole === 'direct'
      ? 'border-studio-provenance ring-2 ring-studio-provenance/20'
      : provenanceRole === 'ancestor'
        ? 'border-studio-sage-ink/40 bg-studio-linen'
        : hasIssues || runStatus === 'failed'
          ? 'border-red-300 hover:border-red-400'
          : runStatus === 'running'
            ? 'border-studio-provenance/50'
            : 'border-studio-border hover:border-studio-edge';

  const opacityClass = !selected && provenanceRole === 'dimmed' ? 'opacity-40' : 'opacity-100';

  const handleClass = editable
    ? '!h-2.5 !w-2.5 !border-[1.5px] !border-studio-sage-ink !bg-white hover:!bg-studio-sage-ink'
    : '!h-2 !w-2 !border-[1.5px] !border-studio-sage-ink !bg-white';

  const targetPosition = vertical ? Position.Top : Position.Left;
  const sourcePosition = vertical ? Position.Bottom : Position.Right;

  return (
    <div
      className={`w-[196px] rounded-xl border bg-white px-3 py-2.5 text-left shadow-[0_2px_8px_rgba(17,36,25,0.05),0_1px_2px_rgba(17,36,25,0.03)] transition-[border-color,background-color,opacity,box-shadow] ${surfaceClass} ${opacityClass}`}
    >
      {meta.hasTarget && (
        <Handle
          type="target"
          position={targetPosition}
          isConnectable={editable}
          aria-hidden="true"
          className={handleClass}
        />
      )}

      <div className="flex items-center gap-2">
        <span className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg bg-studio-linen text-studio-sage-ink">
          <NodeTypeIcon type={data.nodeType} className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={`truncate text-[12.5px] leading-tight font-medium ${
              data.label.trim().length > 0 ? 'text-studio-ink' : 'text-harbor-muted'
            }`}
            title={displayLabel}
          >
            {displayLabel}
          </p>
          <p className="mt-0.5 text-[10.5px] font-medium tracking-[0.02em] text-studio-muted uppercase">
            {meta.label}
          </p>
        </div>
        {runStatus && (
          <span className={`shrink-0 ${NODE_RUN_STATUS_META[runStatus].textClass}`}>
            <NodeRunStatusIcon status={runStatus} className="h-3.5 w-3.5 shrink-0" />
          </span>
        )}
      </div>

      {hasIssues && (
        <div
          className="mt-2 flex items-start gap-1.5 border-t border-red-100 pt-1.5 text-[11px] text-red-700"
          title={data.firstIssueMessage}
        >
          <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {issueCount === 1 ? (data.firstIssueMessage ?? '1 issue') : `${issueCount} issues`}
          </span>
        </div>
      )}

      {meta.hasSource && (
        <Handle
          type="source"
          position={sourcePosition}
          isConnectable={editable}
          aria-hidden="true"
          className={handleClass}
        />
      )}
    </div>
  );
}
