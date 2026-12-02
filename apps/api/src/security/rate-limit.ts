import type { Request, Response, NextFunction } from 'express';

interface Bucket {
  timestamps: number[];
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  const buckets = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const actorKey = req.auth?.tenantId || req.ip || 'anon';
    const key = `${options.keyPrefix}:${actorKey}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { timestamps: [] };
      buckets.set(key, bucket);
    }

    bucket.timestamps = bucket.timestamps.filter((t) => now - t < options.windowMs);
    if (bucket.timestamps.length >= options.maxRequests) {
      const retryAfterSec = Math.ceil((options.windowMs - (now - bucket.timestamps[0])) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      res.status(429).json({
        error: 'Rate limit exceeded. Please retry after the cooldown window.',
        retryAfterSeconds: Math.max(1, retryAfterSec)
      });
      return;
    }

    bucket.timestamps.push(now);
    next();
  };
}
