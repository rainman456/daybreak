import Anthropic, { APIConnectionError, APIError } from "@anthropic-ai/sdk";
import {
  ModelError,
  type ModelClient,
  type ModelRequest,
  type ModelResponse,
} from "../../../shared/engine/model";

export const DEFAULT_MODEL = "claude-haiku-5-5";

export function mapUpstreamError(input: { status?: number; connectionFailed?: boolean }): ModelError {
  if (input.connectionFailed) {
    return new ModelError("UPSTREAM_ERROR", {
      message: "The model provider could not be reached.",
      retryable: true,
    });
  }
  if (input.status === 429) {
    return new ModelError("UPSTREAM_RATE_LIMITED", {
      message: "The model provider rate limited the request.",
      retryable: true,
    });
  }
  if (input.status !== undefined && input.status >= 500) {
    return new ModelError("UPSTREAM_ERROR", {
      message: "The model provider returned a server error.",
      retryable: true,
    });
  }
  return new ModelError("UPSTREAM_ERROR", {
    message: "The model request failed.",
    retryable: false,
  });
}

export function toModelResponse(message: {
  content: { type: string; text?: string }[];
  usage: { input_tokens: number; output_tokens: number };
  stop_reason?: string | null;
}): ModelResponse {
  const text = message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("");
  if (text.trim().length === 0) {
    const blockTypes = message.content.map((block) => `${block.type}:${(block.text ?? "").length}`).join(",");
    throw new ModelError("MODEL_EMPTY_OUTPUT", {
      message: `The model returned no text. [debug stop=${message.stop_reason} blocks=${blockTypes} out=${message.usage.output_tokens}]`,
      retryable: false,
    });
  }
  return { text, inputTokens: message.usage.input_tokens, outputTokens: message.usage.output_tokens };
}

export function createAnthropicModelClient(
  anthropic: Anthropic = new Anthropic(),
  model: string = process.env.DAYBREAK_MODEL ?? DEFAULT_MODEL,
): ModelClient {
  return async (req: ModelRequest): Promise<ModelResponse> => {
    try {
      const message = await anthropic.messages.create({
        model,
        max_tokens: req.maxTokens,
        system: req.system,
        messages: [{ role: "user", content: req.user }],
      });
      return toModelResponse(message);
    } catch (error) {
      if (error instanceof ModelError) throw error;
      if (error instanceof APIConnectionError) throw mapUpstreamError({ connectionFailed: true });
      if (error instanceof APIError) throw mapUpstreamError({ status: error.status });
      throw mapUpstreamError({});
    }
  };
}
