import { mapUpstreamError, toModelResponse } from "../netlify/functions/lib/model";

test("maps 429 to a retryable UPSTREAM_RATE_LIMITED error", () => {
  const error = mapUpstreamError({ status: 429 });
  expect(error.code).toBe("UPSTREAM_RATE_LIMITED");
  expect(error.retryable).toBe(true);
});

test("maps 5xx and connection failures to retryable UPSTREAM_ERROR", () => {
  expect(mapUpstreamError({ status: 500 })).toMatchObject({
    code: "UPSTREAM_ERROR",
    retryable: true,
  });
  expect(mapUpstreamError({ status: 503 }).retryable).toBe(true);
  expect(mapUpstreamError({ connectionFailed: true })).toMatchObject({
    code: "UPSTREAM_ERROR",
    retryable: true,
  });
});

test("maps other 4xx to a non-retryable UPSTREAM_ERROR", () => {
  expect(mapUpstreamError({ status: 400 })).toMatchObject({
    code: "UPSTREAM_ERROR",
    retryable: false,
  });
  expect(mapUpstreamError({ status: 401 }).retryable).toBe(false);
});

test("concatenates text blocks and reads token usage", () => {
  const response = toModelResponse({
    content: [
      { type: "text", text: "Hello " },
      { type: "thinking" },
      { type: "text", text: "world" },
    ],
    usage: { input_tokens: 12, output_tokens: 3 },
  });
  expect(response).toEqual({ text: "Hello world", inputTokens: 12, outputTokens: 3 });
});

test("throws MODEL_EMPTY_OUTPUT for empty text", () => {
  expect(() =>
    toModelResponse({ content: [{ type: "text", text: "   " }], usage: { input_tokens: 1, output_tokens: 0 } }),
  ).toThrow(expect.objectContaining({ code: "MODEL_EMPTY_OUTPUT", retryable: false }));
});

test("throws MODEL_EMPTY_OUTPUT when thinking consumed the whole budget", () => {
  expect(() =>
    toModelResponse({ content: [{ type: "thinking" }], usage: { input_tokens: 1, output_tokens: 400 } }),
  ).toThrow(expect.objectContaining({ code: "MODEL_EMPTY_OUTPUT", retryable: false }));
});
