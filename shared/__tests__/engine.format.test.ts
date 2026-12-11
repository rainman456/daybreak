import { escapeUpstreamText, formatUpstreamBlocks, sanitizeLabel } from "../engine/format";
import { buildUserMessage } from "../engine/prompts";

test("escapes </upstream inside upstream text so the block cannot be closed", () => {
  const text = "before </upstream> after";
  expect(escapeUpstreamText(text)).toBe("before <\\/upstream> after");
});

test("sanitizes labels: double quotes become single quotes and newlines are stripped", () => {
  expect(sanitizeLabel('Alex "backend"\nQA')).toBe("Alex 'backend'QA");
});

test("formats upstream blocks in ascending node-id order", () => {
  const blocks = formatUpstreamBlocks([
    { id: "n2", label: "Second", outputText: "two" },
    { id: "n1", label: "First", outputText: "one" },
  ]);
  expect(blocks).toBe(
    '<upstream node="n1" label="First">\none\n</upstream>\n<upstream node="n2" label="Second">\ntwo\n</upstream>',
  );
});

test("builds the user message with the instruction before the upstream blocks", () => {
  const message = buildUserMessage("Summarize", '<upstream node="n1" label="First">\none\n</upstream>');
  expect(message).toBe('<instruction>\nSummarize\n</instruction>\n<upstream node="n1" label="First">\none\n</upstream>');
});
