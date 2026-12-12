const EDIT_TOKENS_KEY = 'daybreak:editTokens:v1';
const OWNED_WORKFLOWS_KEY = 'daybreak:ownedWorkflowIds:v1';
const SHARE_WEBHOOK_KEY = 'daybreak:shareWebhookUrl:v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function getEditTokens(): Record<string, string> {
  const parsed = readJson<unknown>(EDIT_TOKENS_KEY, {});
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [id, token] of Object.entries(parsed)) {
    if (typeof token === 'string') {
      result[id] = token;
    }
  }
  return result;
}

export function getEditToken(workflowId: string): string | null {
  return getEditTokens()[workflowId] ?? null;
}

export function setEditToken(workflowId: string, token: string): void {
  const tokens = getEditTokens();
  tokens[workflowId] = token;
  writeJson(EDIT_TOKENS_KEY, tokens);
}

export function getOwnedWorkflowIds(): string[] {
  const parsed = readJson<unknown>(OWNED_WORKFLOWS_KEY, []);
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter((item): item is string => typeof item === 'string');
}

export function addOwnedWorkflowId(workflowId: string): void {
  const existing = getOwnedWorkflowIds();
  if (!existing.includes(workflowId)) {
    writeJson(OWNED_WORKFLOWS_KEY, [workflowId, ...existing]);
  }
}

export function isOwnedWorkflow(workflowId: string): boolean {
  return getOwnedWorkflowIds().includes(workflowId) && getEditToken(workflowId) !== null;
}

export function removeOwnedWorkflowIds(idsToRemove: string[]): void {
  if (idsToRemove.length === 0) return;
  const removeSet = new Set(idsToRemove);
  const nextOwned = getOwnedWorkflowIds().filter((id) => !removeSet.has(id));
  writeJson(OWNED_WORKFLOWS_KEY, nextOwned);

  const tokens = getEditTokens();
  let changed = false;
  for (const id of idsToRemove) {
    if (Object.hasOwn(tokens, id)) {
      delete tokens[id];
      changed = true;
    }
  }
  if (changed) {
    writeJson(EDIT_TOKENS_KEY, tokens);
  }
}

export function getShareWebhookUrl(): string {
  const parsed = readJson<unknown>(SHARE_WEBHOOK_KEY, '');
  return typeof parsed === 'string' ? parsed : '';
}

export function setShareWebhookUrl(url: string): void {
  writeJson(SHARE_WEBHOOK_KEY, url);
}
