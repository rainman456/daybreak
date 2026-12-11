export interface UpstreamOutput {
  id: string;
  label: string;
  outputText: string;
}

export function sanitizeLabel(label: string): string {
  return label.replace(/"/g, "'").replace(/[\r\n]/g, "");
}

export function escapeUpstreamText(text: string): string {
  return text.replaceAll("</upstream", "<\\/upstream");
}

export function formatUpstreamBlock(upstream: UpstreamOutput): string {
  return `<upstream node="${upstream.id}" label="${sanitizeLabel(upstream.label)}">\n${escapeUpstreamText(upstream.outputText)}\n</upstream>`;
}

export function formatUpstreamBlocks(upstreams: UpstreamOutput[]): string {
  return [...upstreams]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(formatUpstreamBlock)
    .join("\n");
}
