import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from './BrandMark';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface AppShellProps {
  breadcrumbs?: BreadcrumbItem[];
  headerAction?: ReactNode;
  headerNav?: ReactNode;
  hideHeader?: boolean;
  fullWidth?: boolean;
  bleed?: boolean;
  headerTone?: 'light' | 'canopy';
  children: ReactNode;
}

export function AppShell({
  breadcrumbs = [],
  headerAction,
  headerNav,
  hideHeader = false,
  fullWidth = false,
  bleed = false,
  headerTone = 'light',
  children,
}: AppShellProps) {
  const isCanopy = headerTone === 'canopy';
  const headerContainerClass = fullWidth
    ? 'w-full px-5 sm:px-7'
    : 'mx-auto w-full max-w-[1160px] px-6 sm:px-8';

  return (
    <div
      className={
        fullWidth
          ? 'flex h-screen flex-col bg-white text-harbor-ink'
          : 'min-h-screen bg-white text-harbor-ink'
      }
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[9px] focus:bg-harbor-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:outline-2 focus:outline-offset-2 focus:outline-harbor-ink"
      >
        Skip to content
      </a>

      {!hideHeader && (
      <header
        className={`shrink-0 border-b ${
          isCanopy
            ? 'sticky top-0 z-30 border-white/15 bg-canopy-top/95 backdrop-blur-sm'
            : fullWidth
              ? 'border-harbor-rule bg-white'
              : 'sticky top-0 z-30 border-harbor-rule bg-white/95 backdrop-blur-sm'
        }`}
      >
        <div className={`${headerContainerClass} flex h-[58px] items-center justify-between gap-6`}>
          <div className="flex min-w-0 items-center gap-3.5">
            <Link
              to="/"
              className={`inline-flex shrink-0 items-center gap-2.5 rounded-md font-display text-[19px] font-bold tracking-[-0.02em] whitespace-nowrap transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 ${
                isCanopy
                  ? 'text-white focus-visible:outline-white'
                  : 'text-harbor-ink focus-visible:outline-harbor-accent'
              }`}
            >
              <BrandMark
                size={fullWidth ? 22 : 23}
                className={isCanopy ? 'shrink-0 text-white' : 'shrink-0 text-harbor-accent'}
                cutoutColor={isCanopy ? '#447355' : '#ffffff'}
              />
              <span>Daybreak</span>
            </Link>

            {headerNav && (
              <div className="ml-16 hidden items-center gap-7 text-[15px] md:flex">
                {headerNav}
              </div>
            )}

            {breadcrumbs.length > 0 && (
              <nav
                aria-label="Breadcrumb"
                className="min-w-0 border-l border-harbor-border pl-3.5"
              >
                <ol className="flex min-w-0 items-center gap-2 text-[13px] text-harbor-muted">
                  {breadcrumbs.map((crumb, index) => {
                    const isLast = index === breadcrumbs.length - 1;
                    return (
                      <li
                        key={`${crumb.label}-${index}`}
                        className="flex min-w-0 items-center gap-2"
                      >
                        {index > 0 && (
                          <span aria-hidden="true" className="shrink-0 text-harbor-border">
                            /
                          </span>
                        )}
                        {crumb.to && !isLast ? (
                          <Link
                            to={crumb.to}
                            className="truncate rounded-sm text-harbor-ink-soft whitespace-nowrap transition-colors hover:text-harbor-accent hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
                          >
                            {crumb.label}
                          </Link>
                        ) : (
                          <span
                            aria-current={isLast ? 'page' : undefined}
                            className="truncate font-semibold text-harbor-ink"
                          >
                            {crumb.label}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </nav>
            )}
          </div>

          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>
      </header>
      )}

      <main
        id="main-content"
        className={
          fullWidth
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
            : bleed
              ? 'flex-1'
              : 'mx-auto w-full max-w-[1160px] px-6 py-12 sm:px-8'
        }
      >
        {children}
      </main>
    </div>
  );
}
