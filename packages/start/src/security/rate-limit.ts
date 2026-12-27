import { ResultAsync } from "evercatch";
import type { Context, MiddlewareHandler } from "hono";
import { isInProcessRequest } from "../api/in-process";
import { AppError } from "../error/error";
import { rateLimitedHandler } from "../error/handlers";
import { redis } from "../redis/redis";
import { getClientAddress } from "./client-address";

const KEY_PREFIX = "rate-limit:";

/** The Upstash client retries for over four seconds before it gives up. */
const REDIS_TIMEOUT_MS = 1000;

/** How long Redis is left alone after a failure. */
const REDIS_PAUSE_MS = 10 * 1000;

const SWEEP_INTERVAL_MS = 60 * 1000;

// Scripts, so that checking and counting are one step and one round trip. A
// refused call is not counted: `release` could not free a slot otherwise.
const TAKE_SCRIPT = `
if tonumber(redis.call("GET", KEYS[1]) or "0") >= tonumber(ARGV[1]) then
  return {0, redis.call("TTL", KEYS[1])}
end
if redis.call("INCR", KEYS[1]) == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[2])
end
return {1, 0}`;

// Checked first, since DECR on an expired key would create one that never
// expires.
const RELEASE_SCRIPT = `
if tonumber(redis.call("GET", KEYS[1]) or "0") > 0 then
  redis.call("DECR", KEYS[1])
end
return 0`;

export interface RateLimiterOptions {
  /**
   * What is being limited. Limiters count apart under different names, and
   * together under the same one.
   */
  name: string;
  /** How many calls a key gets in each window. */
  limit: number;
  /** The window's length in whole seconds, from the key's first call. */
  window: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until the window ends, or 0 when the call is allowed. */
  retryAfter: number;
}

export interface RateLimiter {
  /** Counts a call by `key`, unless its limit is reached. */
  take: (key: string) => Promise<RateLimitResult>;
  /**
   * Gives back a slot `take` allowed, for when what it was taken for failed.
   * Not after a refusal, which took none.
   */
  release: (key: string) => Promise<void>;
}

const ALLOWED: RateLimitResult = { allowed: true, retryAfter: 0 };

const counters = new Map<string, { count: number; expiresAt: number }>();
let nextSweep = 0;

function takeInMemory(
  key: string,
  limit: number,
  window: number,
): RateLimitResult {
  const now = Date.now();

  // Swept on use rather than on a timer, which would keep a serverless
  // instance's event loop alive, and not on every use, which would walk every
  // visitor's counter on every request.
  if (now >= nextSweep) {
    for (const [stale, { expiresAt }] of counters) {
      if (expiresAt <= now) counters.delete(stale);
    }
    nextSweep = now + SWEEP_INTERVAL_MS;
  }

  const counter = counters.get(key);
  if (!counter || counter.expiresAt <= now || counter.count === 0) {
    counters.set(key, { count: 1, expiresAt: now + window * 1000 });
    return ALLOWED;
  }
  if (counter.count >= limit) {
    return {
      allowed: false,
      retryAfter: Math.ceil((counter.expiresAt - now) / 1000),
    };
  }
  counter.count++;
  return ALLOWED;
}

function releaseInMemory(key: string) {
  const counter = counters.get(key);
  if (counter && counter.count > 0) counter.count--;
}

async function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("Redis did not answer in time"));
    }, REDIS_TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

let pausedUntil = 0;

/**
 * Runs a script, or returns `undefined` when Redis fails. After a failure it is
 * not asked again for a while: during an outage every request would otherwise
 * wait out the timeout and report an error of its own.
 */
async function runScript<T>(
  client: NonNullable<typeof redis>,
  script: string,
  key: string,
  args: number[],
): Promise<T | undefined> {
  if (Date.now() < pausedUntil) return undefined;

  const [error, result] = await ResultAsync.from(
    withTimeout(client.eval<number[], T>(script, [key], args)),
    (e) =>
      AppError.from(e, AppError.Type.EXTERNAL, {
        description: "Rate limiting",
        // Degraded, not failed: the caller goes ahead regardless.
        severity: AppError.Severity.WARNING,
      }),
  );
  if (error) {
    pausedUntil = Date.now() + REDIS_PAUSE_MS;
    return undefined;
  }
  return result;
}

function assertPositiveInteger(name: string, value: number) {
  // Redis would refuse the script, and a failing Redis allows every call.
  if (!Number.isInteger(value) || value <= 0) {
    throw new TypeError(`Rate limiter ${name} must be a positive integer`);
  }
}

/**
 * Counts calls per key in fixed windows. Use it where the `rateLimit`
 * middleware does not reach: inside a service, or where a slot is given back
 * when the work fails. Create it once, at module level.
 *
 * Counted in Redis when it is configured, and otherwise in memory, where on
 * Vercel each warm instance counts on its own and the limit is approximate.
 * When Redis fails, calls are allowed. Around the end of a window a key can
 * get up to twice its limit.
 *
 * @example
 * const contactLimit = createRateLimiter({
 *   name: "contact",
 *   limit: 3,
 *   window: 60 * 60,
 * });
 *
 * const { allowed } = await contactLimit.take(address);
 */
export function createRateLimiter({
  name,
  limit,
  window,
}: RateLimiterOptions): RateLimiter {
  assertPositiveInteger("limit", limit);
  assertPositiveInteger("window", window);
  const prefix = `${KEY_PREFIX}${name}:`;

  return {
    async take(key) {
      if (!redis) return takeInMemory(prefix + key, limit, window);

      const result = await runScript<[number, number]>(
        redis,
        TAKE_SCRIPT,
        prefix + key,
        [limit, window],
      );
      if (!result || result[0] === 1) return ALLOWED;
      // The TTL is 0 in the window's last half second.
      return { allowed: false, retryAfter: Math.max(1, result[1]) };
    },

    async release(key) {
      if (!redis) {
        releaseInMemory(prefix + key);
        return;
      }
      await runScript(redis, RELEASE_SCRIPT, prefix + key, []);
    },
  };
}

export interface RateLimitOptions extends RateLimiterOptions {
  /**
   * What to count by. `undefined` falls back to the client's address, which is
   * also the default.
   */
  key?: (c: Context) => string | undefined | Promise<string | undefined>;
}

/**
 * Hono middleware that answers a client over its limit with a `RATE_LIMITED`
 * error (429) and a `Retry-After` header. See `createRateLimiter` for how it
 * counts.
 *
 * Clients whose address cannot be trusted share one count; see
 * `clientAddressFromRequest`. Calls the server makes to its own API while
 * rendering a page are not counted.
 *
 * @example
 * app.use(rateLimit({ name: "api", limit: 300, window: 60 }));
 */
export function rateLimit({
  key,
  ...options
}: RateLimitOptions): MiddlewareHandler {
  const limiter = createRateLimiter(options);

  return async (c, next) => {
    if (isInProcessRequest(c.req.raw)) return next();

    const { allowed, retryAfter } = await limiter.take(
      (await key?.(c)) ?? getClientAddress() ?? "unknown",
    );
    if (allowed) return next();

    c.header("Retry-After", String(retryAfter));
    return rateLimitedHandler(c);
  };
}
