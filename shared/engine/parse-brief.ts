import { z } from "zod";
import { BRIEF_MAX_SEGMENTS } from "../limits";

export interface BriefSegment {
  text: string;
  sources: string[];
}

export interface BriefOutput {
  segments: BriefSegment[];
  provenanceDegraded: boolean;
}

export type BriefParseResult = ({ ok: true } & BriefOutput) | { ok: false };

const briefSchema = z.object({
  segments: z
    .array(z.object({ text: z.string().min(1).max(400), sources: z.array(z.string()) }))
    .min(1),
});

export function stripCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```[a-zA-Z0-9_-]*[ \t]*\r?\n?([\s\S]*?)\r?\n?```$/);
  return match ? match[1].trim() : trimmed;
}

export function parseBrief(raw: string, allowedSources: string[]): BriefParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFence(raw));
  } catch {
    return { ok: false };
  }

  const result = briefSchema.safeParse(parsed);
  if (!result.success) return { ok: false };

  const allowed = new Set(allowedSources);
  let degraded = false;
  const segments = result.data.segments.slice(0, BRIEF_MAX_SEGMENTS).map((segment) => {
    const sources = [...new Set(segment.sources.filter((source) => allowed.has(source)))];
    if (sources.length === 0) {
      degraded = true;
      return { text: segment.text, sources: [...allowedSources] };
    }
    return { text: segment.text, sources };
  });

  return { ok: true, segments, provenanceDegraded: degraded };
}

export function fallbackBrief(raw: string, allowedSources: string[]): BriefOutput {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, BRIEF_MAX_SEGMENTS);

  return {
    segments: lines.map((line) => ({ text: line.slice(0, 400), sources: [...allowedSources] })),
    provenanceDegraded: true,
  };
}
