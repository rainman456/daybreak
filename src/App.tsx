import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { NotFoundRoute } from './routes/NotFoundRoute';
import { RunDetailRoute } from './routes/RunDetailRoute';
import { WorkflowListRoute } from './routes/WorkflowListRoute';
import { WorkflowRoute } from './routes/WorkflowRoute';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<WorkflowListRoute />} />
        <Route path="/w/new" element={<WorkflowRoute isNew />} />
        <Route path="/w/:workflowId" element={<WorkflowRoute />} />
        <Route path="/r/:runId" element={<RunDetailRoute />} />
        <Route path="*" element={<NotFoundRoute />} />
      </Routes>
    </BrowserRouter>
  );
}
