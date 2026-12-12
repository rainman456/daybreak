import { RotateCcw, X } from 'lucide-react';
import type { InputNode } from '../../types';

interface RunInputsPanelProps {
  inputNodes: InputNode[];
  overrides: Record<string, string>;
  disabled: boolean;
  onChangeOverride: (nodeId: string, value: string) => void;
  onResetOverride: (nodeId: string) => void;
  onResetAll: () => void;
  onClose: () => void;
}

export function RunInputsPanel({
  inputNodes,
  overrides,
  disabled,
  onChangeOverride,
  onResetOverride,
  onResetAll,
  onClose,
}: RunInputsPanelProps) {
  const overrideCount = inputNodes.filter((node) => Object.hasOwn(overrides, node.id)).length;

  return (
    <section
      aria-label="Run input overrides"
      className="shrink-0 border-b border-harbor-border bg-harbor-wash-c px-5 py-4 sm:px-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-harbor-ink">
            Inputs for this run
          </h2>
          <p className="text-xs text-harbor-ink-soft">
            Changes apply only to the run you start and do not modify the saved workflow.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {overrideCount > 0 && (
            <button
              type="button"
              disabled={disabled}
              onClick={onResetAll}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-[9px] border border-harbor-border bg-white px-3 py-1.5 text-xs font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
            >
              <RotateCcw className="h-3.5 w-3.5 text-harbor-muted" aria-hidden="true" />
              <span>Reset all</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close run inputs"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-harbor-muted transition-colors hover:bg-harbor-tint hover:text-harbor-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-4 grid max-h-64 gap-4 overflow-y-auto md:grid-cols-2 xl:grid-cols-3">
        {inputNodes.map((node) => {
          const isOverridden = Object.hasOwn(overrides, node.id);
          const value = isOverridden ? overrides[node.id] : node.data.text;
          const fieldId = `run-override-${node.id}`;
          const label = node.data.label.trim() || node.id;

          return (
            <div key={node.id} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor={fieldId} className="truncate text-xs font-semibold text-harbor-ink">
                  {label}
                  {isOverridden && (
                    <span className="ml-1.5 font-medium text-harbor-accent">· edited</span>
                  )}
                </label>
                <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                  {isOverridden && (
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`Reset ${label} input`}
                      onClick={() => onResetOverride(node.id)}
                      className="rounded-sm text-harbor-muted underline-offset-2 hover:text-harbor-accent hover:underline disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                    >
                      Reset
                    </button>
                  )}
                  <span
                    className={`font-mono ${value.length > 6000 ? 'text-red-700' : 'text-harbor-muted'}`}
                  >
                    {value.length.toLocaleString('en-US')}/6,000
                  </span>
                </div>
              </div>
              <textarea
                id={fieldId}
                rows={3}
                disabled={disabled}
                value={value}
                onChange={(event) => onChangeOverride(node.id, event.target.value)}
                className="w-full resize-y rounded-[9px] border border-harbor-border bg-white px-3 py-2 text-xs leading-relaxed text-harbor-ink transition-colors focus:border-harbor-accent disabled:bg-harbor-wash-b disabled:text-harbor-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
