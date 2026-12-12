import { CheckCircle2, Clock, Loader2, MinusCircle, XCircle } from 'lucide-react';
import type { NodeRun, NodeRunStatus } from '../../types';
import { isTerminalNodeStatus, NODE_RUN_STATUS_META } from './runStatusMeta';

export function NodeRunStatusIcon({
  status,
  className = 'h-3.5 w-3.5 shrink-0',
}: {
  status: NodeRunStatus;
  className?: string;
}) {
  switch (status) {
    case 'pending':
      return <Clock className={`${className} text-harbor-muted`} aria-hidden="true" />;
    case 'running':
      return (
        <Loader2
          className={`${className} animate-spin text-harbor-accent motion-reduce:animate-none`}
          aria-hidden="true"
        />
      );
    case 'succeeded':
      return <CheckCircle2 className={`${className} text-green-800`} aria-hidden="true" />;
    case 'failed':
      return <XCircle className={`${className} text-red-700`} aria-hidden="true" />;
    case 'skipped':
      return <MinusCircle className={`${className} text-amber-800`} aria-hidden="true" />;
  }
}

interface NodeRunSectionProps {
  nodeRun: NodeRun;
}

export function NodeRunSection({ nodeRun }: NodeRunSectionProps) {
  const statusMeta = NODE_RUN_STATUS_META[nodeRun.status];
  const finished = isTerminalNodeStatus(nodeRun.status);

  return (
    <section
      aria-label="Node run result"
      className="mt-5 space-y-4 border-t border-harbor-rule pt-5 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-xs font-semibold text-harbor-ink">Run output</h3>
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusMeta.textClass}`}>
          <NodeRunStatusIcon status={nodeRun.status} />
          <span>{statusMeta.label}</span>
        </span>
      </div>

      {!finished && (
        <p className="text-xs text-harbor-ink-soft">
          {nodeRun.status === 'running'
            ? 'This step is currently running…'
            : 'Waiting for upstream steps to finish.'}
        </p>
      )}

      {finished && (
        <dl className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-harbor-ink-soft tabular-nums">
            <div>
              <dt className="inline text-harbor-muted">Model: </dt>
              <dd className="inline font-mono text-harbor-ink">{nodeRun.model ?? 'None'}</dd>
            </div>
            <div>
              <dt className="inline text-harbor-muted">Tokens: </dt>
              <dd className="inline font-mono text-harbor-ink">
                {nodeRun.inputTokens.toLocaleString('en-US')} in /{' '}
                {nodeRun.outputTokens.toLocaleString('en-US')} out
              </dd>
            </div>
          </div>

          {nodeRun.status === 'failed' && (
            <div
              role="alert"
              className="rounded-[10px] border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs text-red-900"
            >
              {nodeRun.errorCode && (
                <p className="font-mono font-medium text-red-700">{nodeRun.errorCode}</p>
              )}
              <p className={nodeRun.errorCode ? 'mt-1 leading-relaxed' : 'leading-relaxed'}>
                {nodeRun.errorMessage ?? 'This step failed during execution.'}
              </p>
            </div>
          )}

          {nodeRun.status === 'skipped' && (
            <div className="rounded-[10px] border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-950">
              {nodeRun.errorCode && (
                <p className="font-mono font-medium text-amber-800">{nodeRun.errorCode}</p>
              )}
              <p className={nodeRun.errorCode ? 'mt-1 leading-relaxed' : 'leading-relaxed'}>
                {nodeRun.errorMessage ?? 'Skipped because an upstream step failed.'}
              </p>
            </div>
          )}

          {nodeRun.inputText !== null && (
            <div>
              <dt className="text-xs font-medium text-harbor-muted">Input text</dt>
              <dd className="mt-1.5 max-h-48 overflow-y-auto rounded-[10px] border border-harbor-border-soft bg-harbor-wash-c px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap text-harbor-ink-soft">
                {nodeRun.inputText || <span className="text-harbor-muted">Empty</span>}
              </dd>
            </div>
          )}

          {nodeRun.status === 'succeeded' && (
            <div>
              <dt className="text-xs font-medium text-harbor-muted">Output text</dt>
              <dd className="mt-1.5 max-h-56 overflow-y-auto rounded-[10px] border border-harbor-border-soft bg-harbor-wash-c px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap text-harbor-ink-soft">
                {nodeRun.outputText !== null && nodeRun.outputText.length > 0 ? (
                  nodeRun.outputText
                ) : (
                  <span className="text-harbor-muted">No output text recorded.</span>
                )}
              </dd>
            </div>
          )}
        </dl>
      )}
    </section>
  );
}
