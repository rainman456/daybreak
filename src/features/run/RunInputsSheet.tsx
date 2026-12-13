import { Maximize2, PanelLeftClose, RotateCcw, Play } from 'lucide-react';
import { useState } from 'react';
import { INPUT_TEXT_MAX, TOTAL_INPUT_CHARS_MAX } from '../../../shared/limits';
import type { InputNode } from '../../types';

interface RunInputsSheetProps {
  inputNodes: InputNode[];
  overrides: Record<string, string>;
  disabled: boolean;
  runDisabled: boolean;
  selectedInputId: string | null;
  onSelectInput: (nodeId: string) => void;
  onChangeOverride: (nodeId: string, value: string) => void;
  onResetOverride: (nodeId: string) => void;
  onResetAll: () => void;
  onExpand: () => void;
  onCollapse: () => void;
  onRunFlow: () => void;
}

export function RunInputsSheet({
  inputNodes,
  overrides,
  disabled,
  runDisabled,
  selectedInputId,
  onSelectInput,
  onChangeOverride,
  onResetOverride,
  onResetAll,
  onExpand,
  onCollapse,
  onRunFlow,
}: RunInputsSheetProps) {
  const [localSelected, setLocalSelected] = useState<string | null>(null);
  const activeId =
    selectedInputId ??
    localSelected ??
    inputNodes[0]?.id ??
    null;
  const activeNode = inputNodes.find((node) => node.id === activeId) ?? null;
  const overrideCount = inputNodes.filter((node) => Object.hasOwn(overrides, node.id)).length;
  const totalChars = inputNodes.reduce(
    (sum, node) =>
      sum + (Object.hasOwn(overrides, node.id) ? overrides[node.id] : node.data.text).length,
    0,
  );

  const select = (nodeId: string) => {
    setLocalSelected(nodeId);
    onSelectInput(nodeId);
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-studio-border bg-white shadow-[0_1px_2px_rgba(29,41,34,0.04),0_8px_24px_rgba(29,41,34,0.035)]">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-studio-rule px-4 py-3">
        <div className="min-w-0">
          <p className="text-[10.5px] font-semibold tracking-[0.08em] text-studio-muted uppercase">
            Stage 1 · Run inputs
          </p>
          <p className="mt-0.5 text-xs text-studio-ink-soft tabular-nums">
            {inputNodes.length} {inputNodes.length === 1 ? 'source' : 'sources'}
            {overrideCount > 0 ? ` · ${overrideCount} edited` : ''}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={onExpand}
            aria-label="Expand inputs editor"
            title="Expand inputs editor"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-studio-muted transition-colors hover:bg-studio-linen hover:text-studio-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Collapse inputs column"
            title="Collapse inputs column"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-studio-muted transition-colors hover:bg-studio-linen hover:text-studio-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 px-4 pt-3 pb-1.5">
        <span className="text-xs font-medium text-studio-ink-soft">Sources in this flow</span>
        <span className="flex-1" />
        {overrideCount > 0 && (
          <button
            type="button"
            disabled={disabled}
            onClick={onResetAll}
            className="inline-flex items-center gap-1 rounded-sm text-[11.5px] font-medium text-studio-muted underline-offset-2 transition-colors hover:text-studio-ink hover:underline disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset all
          </button>
        )}
      </div>

      <ul className="shrink-0 divide-y divide-studio-rule border-y border-studio-rule">
        {inputNodes.map((node) => {
          const isOverridden = Object.hasOwn(overrides, node.id);
          const isActive = node.id === activeId;
          const text = isOverridden ? overrides[node.id] : node.data.text;
          const empty = text.trim().length === 0;
          const overLimit = text.length > INPUT_TEXT_MAX;
          return (
            <li key={node.id}>
              <button
                type="button"
                aria-pressed={isActive}
                onClick={() => select(node.id)}
                className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-harbor-accent ${
                  isActive ? 'bg-studio-amber/40' : 'hover:bg-studio-linen'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 shrink-0 rounded-full border-2 ${
                    overLimit
                      ? 'border-red-500 bg-red-100'
                      : isOverridden
                        ? 'border-studio-amber bg-studio-amber'
                        : empty
                          ? 'border-studio-border bg-white'
                          : 'border-studio-sage-ink bg-studio-sage'
                  }`}
                />
                <span className="min-w-0 flex-1 truncate font-medium text-studio-ink">
                  {node.data.label.trim() || node.id}
                </span>
                <span
                  className={`shrink-0 text-[10.5px] tabular-nums ${overLimit ? 'font-semibold text-red-700' : 'text-studio-muted'}`}
                >
                  {empty ? 'empty' : text.length.toLocaleString('en-US')}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {activeNode ? (
        <div className="flex min-h-0 flex-1 flex-col px-4 pt-2.5 pb-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-xs font-semibold text-studio-ink">
              {activeNode.data.label.trim() || activeNode.id}
            </span>
            <div className="flex shrink-0 items-center gap-2 text-[10.5px] tabular-nums">
              {Object.hasOwn(overrides, activeNode.id) && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onResetOverride(activeNode.id)}
                  className="rounded-sm font-medium text-studio-muted underline-offset-2 hover:text-studio-ink hover:underline disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                >
                  Reset
                </button>
              )}
              <span
                className={`font-mono ${
                  (Object.hasOwn(overrides, activeNode.id)
                    ? overrides[activeNode.id]
                    : activeNode.data.text
                  ).length > INPUT_TEXT_MAX
                    ? 'text-red-700'
                    : 'text-studio-muted'
                }`}
              >
                {(
                  Object.hasOwn(overrides, activeNode.id)
                    ? overrides[activeNode.id]
                    : activeNode.data.text
                ).length.toLocaleString('en-US')}
                /{INPUT_TEXT_MAX.toLocaleString('en-US')}
              </span>
            </div>
          </div>

          <textarea
            rows={5}
            disabled={disabled}
            value={
              Object.hasOwn(overrides, activeNode.id)
                ? overrides[activeNode.id]
                : activeNode.data.text
            }
            onChange={(event) => onChangeOverride(activeNode.id, event.target.value)}
            aria-label={`${activeNode.data.label.trim() || activeNode.id} input text`}
            className="mt-1.5 min-h-[120px] w-full flex-1 resize-none rounded-[11px] border border-studio-border bg-studio-linen/50 px-3 py-2 text-xs leading-relaxed text-studio-ink transition-colors placeholder:text-studio-muted focus:border-harbor-accent focus:bg-white disabled:cursor-not-allowed disabled:text-studio-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
          />

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onExpand}
              className="inline-flex min-h-8 items-center rounded-lg border border-studio-border bg-white px-2.5 py-1 text-[11.5px] font-medium text-studio-ink transition-colors hover:bg-studio-linen focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              Full editor
            </button>
            <button
              type="button"
              disabled={runDisabled}
              onClick={onRunFlow}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-studio-primary px-3 py-1 text-[11.5px] font-semibold text-white transition-colors hover:bg-studio-primary-hover disabled:cursor-not-allowed disabled:bg-studio-border disabled:text-studio-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              <Play className="h-3 w-3" aria-hidden="true" />
              Run flow
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center px-4 py-8 text-xs text-studio-muted">
          No input nodes in this workflow yet.
        </div>
      )}

      <div className="shrink-0 border-t border-studio-rule px-4 py-2 text-[10.5px] text-studio-muted tabular-nums">
        Total input budget: {totalChars.toLocaleString('en-US')}/
        {TOTAL_INPUT_CHARS_MAX.toLocaleString('en-US')}
      </div>
    </div>
  );
}
