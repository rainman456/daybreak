import type { z } from "zod";
import type { ApiErrorCode } from "../../../shared/api.types";
import { REQUEST_BODY_MAX_BYTES } from "../../../shared/limits";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

export function json(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: { ...JSON_HEADERS, ...(init.headers as Record<string, string> | undefined) },
  });
}

export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  options: { details?: unknown; retryAfterSeconds?: number } = {},
): Response {
  const headers: Record<string, string> = {};
  if (options.retryAfterSeconds !== undefined) {
    headers["retry-after"] = String(options.retryAfterSeconds);
  }
  return json(
    {
      error: {
        code,
        message,
        ...(options.details !== undefined ? { details: options.details } : {}),
        ...(options.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: options.retryAfterSeconds }
          : {}),
      },
    },
    { status, headers },
  );
}

export function notFound(): Response {
  return apiError(404, "NOT_FOUND", "Not found.");
}

export function internalError(): Response {
  return apiError(500, "INTERNAL", "Something went wrong.");
}

/**
 * Guarantees the one error envelope for every API error: unexpected throws
 * become a generic 500 without stack traces, SQL or environment values.
 */
export async function withErrorEnvelope(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch {
    return internalError();
  }
}

export type BodyResult<T> = { ok: true; data: T } | { ok: false; response: Response };

export async function readJsonBody<T>(req: Request, schema: z.ZodType<T>): Promise<BodyResult<T>> {
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > REQUEST_BODY_MAX_BYTES) {
    return { ok: false, response: apiError(400, "VALIDATION_ERROR", "Request body is too large.") };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      response: apiError(400, "VALIDATION_ERROR", "Request body must be valid JSON."),
    };
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      response: apiError(400, "VALIDATION_ERROR", "Request body is invalid.", {
        details: result.error.issues,
      }),
    };
  }
  return { ok: true, data: result.data };
}
