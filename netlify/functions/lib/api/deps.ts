import { getDaybreakDb } from "../db";
import { triggerRunExecutor } from "../executor-trigger";
import type { ApiDeps } from "./types";

export function defaultApiDeps(): ApiDeps {
  return {
    db: getDaybreakDb(),
    now: () => new Date(),
    clientHashSalt: process.env.CLIENT_HASH_SALT ?? "",
    runsDisabled: process.env.DAYBREAK_DISABLE_RUNS === "true",
    triggerRun: triggerRunExecutor,
  };
}
