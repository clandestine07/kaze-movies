import type { NextFunction, Request, Response } from 'express';

interface RateBucket {
  timestamps: number[];
}


export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void> | void,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function createRateLimiter(
  maxRequests: number,
  windowMs: number,
  keyOf?: (req: Request, res: Response) => string,
) {
  const buckets = new Map<string, RateBucket>();
  let lastSweep = Date.now();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = keyOf ? keyOf(req, res) : req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    // Drop stale client buckets periodically so a long-running server does not
    // accumulate one entry per IP forever.
    if (now - lastSweep > windowMs) {
      lastSweep = now;
      for (const [key, bucket] of buckets) {
        const kept = bucket.timestamps.filter((ts) => now - ts < windowMs);
        if (kept.length === 0) buckets.delete(key);
        else bucket.timestamps = kept;
      }
    }
    const bucket = buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);
    if (bucket.timestamps.length >= maxRequests) {
      res.setHeader('Retry-After', Math.ceil(windowMs / 1000));
      res.status(429).json({ error: 'Too many requests. Please slow down and try again.' });
      return;
    }
    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    next();
  };
}
