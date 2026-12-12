import { X } from 'lucide-react';
import { useState } from 'react';

const DISMISSED_KEY = 'daybreak:onboardingDismissed:v1';

function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function OnboardingHint() {
  const [dismissed, setDismissed] = useState(wasDismissed);
  if (dismissed) {
    return null;
  }

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, 'true');
    } catch {
      // Storage can be unavailable in private mode; the hint simply returns next visit.
    }
  };

  return (
    <section
      aria-label="How Daybreak works"
      className="shrink-0 border-b border-harbor-rule bg-harbor-wash-c px-5 py-3 sm:px-7"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-harbor-ink">How this works</p>
          <ol className="mt-1 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-xs text-harbor-ink-soft">
            <li>
              <span className="mr-1 font-mono text-harbor-muted">1</span>Run the workflow
            </li>
            <li>
              <span className="mr-1 font-mono text-harbor-muted">2</span>Read the brief
            </li>
            <li>
              <span className="mr-1 font-mono text-harbor-muted">3</span>Click any line to trace
              where it came from
            </li>
          </ol>
          <p className="mt-1 text-xs text-harbor-muted">
            Edit input text under Run inputs without saving the workflow.
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-harbor-border bg-white px-2.5 py-1 text-xs font-medium text-harbor-ink-soft whitespace-nowrap transition-colors hover:bg-harbor-hover hover:text-harbor-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Got it</span>
        </button>
      </div>
    </section>
  );
}
