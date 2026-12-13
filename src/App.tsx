import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { NotFoundRoute } from './routes/NotFoundRoute';
import { WorkflowListRoute } from './routes/WorkflowListRoute';

const WorkflowRoute = lazy(() =>
  import('./routes/WorkflowRoute').then((module) => ({ default: module.WorkflowRoute })),
);
const RunDetailRoute = lazy(() =>
  import('./routes/RunDetailRoute').then((module) => ({ default: module.RunDetailRoute })),
);

function RouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-screen items-center justify-center bg-white text-sm text-harbor-muted"
    >
      Loading…
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<WorkflowListRoute />} />
          <Route path="/w/new" element={<WorkflowRoute isNew />} />
          <Route path="/w/:workflowId" element={<WorkflowRoute />} />
          <Route path="/r/:runId" element={<RunDetailRoute />} />
          <Route path="*" element={<NotFoundRoute />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
