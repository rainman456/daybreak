import {
  clientHashForIp,
  constantTimeEqual,
  createEditToken,
  hashEditToken,
  sha256Hex,
  verifyEditToken,
} from "../netlify/functions/lib/auth";
import { checkWindowLimit, retryAfterSeconds } from "../netlify/functions/lib/ratelimit";

test("sha256Hex is deterministic and 64 hex chars", () => {
  expect(sha256Hex("abc")).toBe(sha256Hex("abc"));
  expect(sha256Hex("abc")).toMatch(/^[0-9a-f]{64}$/);
  expect(sha256Hex("abc")).not.toBe(sha256Hex("abd"));
});

test("constantTimeEqual compares equal and unequal values", () => {
  expect(constantTimeEqual("same", "same")).toBe(true);
  expect(constantTimeEqual("same", "diff")).toBe(false);
  expect(constantTimeEqual("short", "longer")).toBe(false);
});

test("edit tokens are 32 random bytes in base64url and verify against their hash", () => {
  const token = createEditToken();
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(createEditToken()).not.toBe(token);

  const hash = hashEditToken(token);
  expect(verifyEditToken(token, hash)).toBe(true);
  expect(verifyEditToken("wrong", hash)).toBe(false);
  expect(verifyEditToken(token, null)).toBe(false);
});

test("client hashes are salted and never expose the raw IP", () => {
  const hash = clientHashForIp("203.0.113.7", "salt");
  expect(hash).toBe(sha256Hex("salt203.0.113.7"));
  expect(hash).not.toContain("203.0.113.7");
  expect(clientHashForIp("203.0.113.7", "other-salt")).not.toBe(hash);
  expect(clientHashForIp(undefined, "salt")).toBe(sha256Hex("saltunknown"));
});

test("retryAfterSeconds counts down to the end of the window", () => {
  const now = new Date("2026-12-11T12:00:00.000Z");
  const oldest = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
  expect(retryAfterSeconds(oldest, 60 * 60 * 1000, now)).toBe(3000);
  expect(retryAfterSeconds(null, 60 * 60 * 1000, now)).toBe(3600);
  expect(retryAfterSeconds(new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString(), 60 * 60 * 1000, now)).toBe(1);
});

test("checkWindowLimit allows under the limit and reports retry time at it", () => {
  const now = new Date("2026-12-11T12:00:00.000Z");
  const oldest = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
  expect(
    checkWindowLimit({ count: 9, limit: 10, oldestCreatedAt: oldest, windowMs: 3600000, now }),
  ).toEqual({ allowed: true, retryAfterSeconds: 0 });
  expect(
    checkWindowLimit({ count: 10, limit: 10, oldestCreatedAt: oldest, windowMs: 3600000, now }),
  ).toEqual({ allowed: false, retryAfterSeconds: 1800 });
});
