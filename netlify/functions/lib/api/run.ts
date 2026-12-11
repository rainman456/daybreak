import { z } from "zod";
import { IN_FLIGHT_WINDOW_MS } from "../../../../shared/limits";
import { json, notFound } from "../http";
import { toRunDetail } from "./mappers";
import type { ApiDeps, FunctionContext } from "./types";

const uuidParam = z.string().uuid();

export function createRunHandler(deps: ApiDeps) {
  return async (req: Request, context: FunctionContext): Promise<Response> => {
    if (req.method !== "GET") return notFound();

    const parsedId = uuidParam.safeParse(context.params.id);
    if (!parsedId.success) return notFound();

    let detail = await deps.db.getRunDetail(parsedId.data);
    if (!detail) return notFound();

    const now = deps.now();
    const age = now.getTime() - new Date(detail.createdAt).getTime();
    const inFlight = detail.status === "queued" || detail.status === "running";
    if (inFlight && age > IN_FLIGHT_WINDOW_MS) {
      const timedOut = await deps.db.markRunTimedOut(detail.id, now.toISOString());
      if (timedOut) detail = (await deps.db.getRunDetail(parsedId.data)) ?? detail;
    }

    return json({ run: toRunDetail(detail) }, { headers: { "cache-control": "no-store" } });
  };
}
