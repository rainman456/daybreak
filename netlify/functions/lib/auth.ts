import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function createEditToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashEditToken(token: string): string {
  return sha256Hex(token);
}

export function verifyEditToken(token: string, storedHash: string | null): boolean {
  if (storedHash === null) return false;
  return constantTimeEqual(sha256Hex(token), storedHash);
}

export function clientHashForIp(ip: string | undefined, salt: string): string {
  return sha256Hex(`${salt}${ip ?? "unknown"}`);
}
