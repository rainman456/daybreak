import { z } from "zod";
import { json, notFound } from "../http";
import { toRunDetail } from "./mappers";
import type { ApiDeps, FunctionContext } from "./types";

const uuidParam = z.string().uuid();

export function createRunHandler(deps: ApiDeps) {
  return async (req: Request, context: FunctionContext): Promise<Response> => {
    if (req.method !== "GET") return notFound();

    const parsedId = uuidParam.safeParse(context.params.id);
    if (!parsedId.success) return notFound();

    const detail = await deps.db.getRunDetail(parsedId.data);
    if (!detail) return notFound();

    return json({ run: toRunDetail(detail) }, { headers: { "cache-control": "no-store" } });
  };
}
