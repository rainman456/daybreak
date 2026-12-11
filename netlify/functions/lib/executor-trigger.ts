// Phase 3 replaces this stub with the background function trigger (SPEC-ARCHITECTURE §4).
export async function triggerRunExecutor(_input: { runId: string; origin: string }): Promise<void> {
  // Intentionally does nothing in Phase 2: POST /api/runs only creates the queued run.
}
