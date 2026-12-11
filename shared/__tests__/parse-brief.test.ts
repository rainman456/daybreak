import { BRIEF_MAX_SEGMENTS } from "../limits";
import { fallbackBrief, parseBrief } from "../engine/parse-brief";

const allowed = ["n1", "n2"];

test("parses valid JSON into segments", () => {
  const result = parseBrief('{"segments":[{"text":"one","sources":["n1"]}]}', allowed);
  expect(result).toEqual({
    ok: true,
    segments: [{ text: "one", sources: ["n1"] }],
    provenanceDegraded: false,
  });
});

test("strips a markdown code fence", () => {
  const raw = '```json\n{"segments":[{"text":"one","sources":["n1"]}]}\n```';
  const result = parseBrief(raw, allowed);
  expect(result.ok && result.segments).toEqual([{ text: "one", sources: ["n1"] }]);
});

test("drops unknown source ids, deduplicates and keeps the given order", () => {
  const raw = '{"segments":[{"text":"one","sources":["n2","ghost","n2","n1"]}]}';
  const result = parseBrief(raw, allowed);
  expect(result.ok && result.segments[0].sources).toEqual(["n2", "n1"]);
});

test("assigns all allowed sources and marks provenance degraded when none are valid", () => {
  const raw = '{"segments":[{"text":"one","sources":["ghost"]}]}';
  const result = parseBrief(raw, allowed);
  expect(result).toEqual({
    ok: true,
    segments: [{ text: "one", sources: ["n1", "n2"] }],
    provenanceDegraded: true,
  });
});

test("truncates extra segments", () => {
  const segments = Array.from({ length: BRIEF_MAX_SEGMENTS + 3 }, (_, i) => ({
    text: `item ${i}`,
    sources: ["n1"],
  }));
  const result = parseBrief(JSON.stringify({ segments }), allowed);
  expect(result.ok && result.segments).toHaveLength(BRIEF_MAX_SEGMENTS);
});

test("rejects invalid JSON and invalid shapes", () => {
  expect(parseBrief("not json", allowed)).toEqual({ ok: false });
  expect(parseBrief('{"segments":[]}', allowed)).toEqual({ ok: false });
  expect(parseBrief('{"segments":[{"text":"","sources":["n1"]}]}', allowed)).toEqual({ ok: false });
  expect(parseBrief('{"segments":[{"text":"x","sources":["n1"],"extra":1}]}', allowed).ok).toBe(true);
});

test("fallback splits non-empty lines, caps at the max and marks degraded", () => {
  const raw = Array.from({ length: BRIEF_MAX_SEGMENTS + 5 }, (_, i) => `line ${i}`).join("\n\n");
  const result = fallbackBrief(raw, allowed);
  expect(result.segments).toHaveLength(BRIEF_MAX_SEGMENTS);
  expect(result.segments[0]).toEqual({ text: "line 0", sources: allowed });
  expect(result.provenanceDegraded).toBe(true);
});
