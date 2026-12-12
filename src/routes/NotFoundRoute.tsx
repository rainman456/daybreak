import { Link } from 'react-router-dom';
import { AppShell } from '../features/layout/AppShell';

export function NotFoundRoute() {
  return (
    <AppShell>
      <div className="conservatory-card-shadow max-w-lg rounded-[16px] border border-harbor-border bg-white p-8 text-sm">
        <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-harbor-ink">
          Page not found
        </h1>
        <p className="mt-2 leading-relaxed text-harbor-ink-soft">
          The requested route does not exist in Daybreak.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-10 items-center rounded-[9px] bg-harbor-accent px-4 py-2 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-harbor-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
        >
          Back to workflows
        </Link>
      </div>
    </AppShell>
  );
}
