import { Check, Copy, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface SharePanelProps {
  shareUrl: string;
  isTemplate: boolean;
  onClose: () => void;
}

export function SharePanel({ shareUrl, isTemplate, onClose }: SharePanelProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    setCopyState('idle');
  }, [shareUrl]);

  useEffect(() => {
    if (copyState !== 'copied') return;
    const timer = window.setTimeout(() => setCopyState('idle'), 2500);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  return (
    <section
      aria-label="Share workflow"
      className="shrink-0 border-b border-harbor-border bg-harbor-wash-c px-5 py-4 sm:px-7"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-harbor-ink">Shareable link</h2>
          <p className="mt-0.5 text-xs text-harbor-ink-soft">
            {isTemplate
              ? 'Templates are read-only. Anyone with this link can open, run, or save a copy of this workflow.'
              : 'Anyone with this link can open and run this workflow. Only the holder of the edit token can modify it.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close share panel"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-harbor-muted transition-colors hover:bg-harbor-tint hover:text-harbor-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 flex max-w-2xl flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor="share-workflow-url" className="sr-only">
          Workflow URL
        </label>
        <input
          id="share-workflow-url"
          type="text"
          readOnly
          value={shareUrl}
          onFocus={(event) => event.currentTarget.select()}
          className="min-h-9 min-w-0 flex-1 rounded-[9px] border border-harbor-border bg-white px-3 py-1.5 font-mono text-xs text-harbor-ink focus:border-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
        />
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-[9px] border border-harbor-border bg-white px-3.5 py-1.5 text-xs font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
        >
          {copyState === 'copied' ? (
            <>
              <Check className="h-3.5 w-3.5 text-green-800" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-harbor-muted" aria-hidden="true" />
              <span>Copy link</span>
            </>
          )}
        </button>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {copyState === 'copied' ? 'Shareable link copied to clipboard.' : ''}
      </p>
      {copyState === 'failed' && (
        <p role="status" className="mt-1.5 text-xs text-harbor-ink-soft">
          Clipboard access is unavailable. Select the link above and copy it manually.
        </p>
      )}
    </section>
  );
}
