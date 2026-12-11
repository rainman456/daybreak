export const MAX_NODES = 8;
export const MAX_EDGES = 16;

export const NODE_ID_MAX = 32;

export const LABEL_MAX = 40;
export const INPUT_TEXT_MAX = 6000;
export const TOTAL_INPUT_CHARS_MAX = 20000;
export const PROMPT_MAX = 1200;

export const AI_MAX_TOKENS = 500;
export const AI_MAX_TOKENS_MIN = 100;
export const AI_MAX_TOKENS_MAX = 800;

export const BRIEF_MAX_TOKENS = 900;
export const BRIEF_MAX_TOKENS_MIN = 300;
export const BRIEF_MAX_TOKENS_MAX = 1200;
export const BRIEF_MAX_SEGMENTS = 15;

export const MODEL_CONCURRENCY = 3;
export const NODE_RETRY_LIMIT = 1;
export const MODEL_RETRY_DELAY_MS = 1500;

export const WORKFLOW_NAME_MAX = 80;
export const WORKFLOW_DESCRIPTION_MAX = 300;
export const REQUEST_BODY_MAX_BYTES = 100 * 1024;

export const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
export const WORKFLOW_CREATE_LIMIT = 10;
export const RUNS_PER_CLIENT_LIMIT = 8;
export const GLOBAL_IN_FLIGHT_LIMIT = 10;
export const IN_FLIGHT_WINDOW_MS = 10 * 60 * 1000;
