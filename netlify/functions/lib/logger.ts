export interface LogFields {
  runId?: string;
  nodeId?: string;
  status?: string;
  durationMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  errorCode?: string;
}

export type LogSink = (line: string) => void;

export function logEvent(
  event: string,
  fields: LogFields,
  sink: LogSink = (line) => console.log(line),
): void {
  const entry: Record<string, unknown> = { event };
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) entry[key] = value;
  }
  sink(JSON.stringify(entry));
}
