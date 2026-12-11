import type { DaybreakDb } from "../db";

export interface FunctionContext {
  params: Record<string, string>;
  ip?: string;
}

export interface ApiDeps {
  db: DaybreakDb;
  now: () => Date;
  clientHashSalt: string;
  runsDisabled: boolean;
  triggerRun: (input: { runId: string; origin: string }) => Promise<void>;
}
