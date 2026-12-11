export interface ModelRequest {
  system: string;
  user: string;
  maxTokens: number;
}

export interface ModelResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export type ModelClient = (req: ModelRequest) => Promise<ModelResponse>;

export type ModelErrorCode = "UPSTREAM_RATE_LIMITED" | "UPSTREAM_ERROR" | "MODEL_EMPTY_OUTPUT";

export class ModelError extends Error {
  readonly code: ModelErrorCode;
  readonly retryable: boolean;

  constructor(code: ModelErrorCode, options: { message?: string; retryable?: boolean } = {}) {
    super(options.message ?? code);
    this.name = "ModelError";
    this.code = code;
    this.retryable = options.retryable ?? code === "UPSTREAM_RATE_LIMITED";
  }
}
