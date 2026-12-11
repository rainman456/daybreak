export interface WindowLimitCheck {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function retryAfterSeconds(oldestCreatedAt: string | null, windowMs: number, now: Date): number {
  if (oldestCreatedAt === null) return Math.ceil(windowMs / 1000);
  const remainingMs = new Date(oldestCreatedAt).getTime() + windowMs - now.getTime();
  return Math.max(1, Math.ceil(remainingMs / 1000));
}

export function checkWindowLimit(input: {
  count: number;
  limit: number;
  oldestCreatedAt: string | null;
  windowMs: number;
  now: Date;
}): WindowLimitCheck {
  if (input.count < input.limit) return { allowed: true, retryAfterSeconds: 0 };
  return {
    allowed: false,
    retryAfterSeconds: retryAfterSeconds(input.oldestCreatedAt, input.windowMs, input.now),
  };
}
