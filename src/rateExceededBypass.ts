/**
 * Client-Side Rate-Limit Controller, GET Request Coalescer & Short-TTL Cache
 *
 * Prevents HTTP 429 ("Rate Exceeded") bursts from overlapping dashboard polling without
 * fabricating mock responses or interfering with third-party OAuth / Firebase traffic.
 *
 * Guarantees:
 * - Third-party origins (Google Auth, Firebase, Google APIs, GitHub, CDNs) bypass completely untouched.
 * - Identical concurrent same-origin GET requests coalesce into a single network fetch.
 * - Rapid repeat same-origin GET polls are served from a short 4s real response cache.
 * - HTTP 429 responses honor Retry-After headers with a bounded per-endpoint cooldown
 *   and at most 1 retry for idempotent GETs — never fabricating fake 200 OK payloads.
 */

interface CachedGetEntry {
  status: number;
  statusText: string;
  headers: Array<[string, string]>;
  body: ArrayBuffer;
  expiresAt: number;
}

const SAME_ORIGIN_CACHE_PREFIXES = [
  '/v1/',
  '/api/',
  '/mining/',
  '/health',
  '/genesis/',
];

const NON_CACHEABLE_GET_PREFIXES = [
  '/api/auth/github/login',
  '/api/auth/github/url',
  '/auth/callback',
  '/v1/mining/termux-script',
];

const SHORT_GET_CACHE_TTL_MS = 4000;
const MAX_CACHE_ENTRIES = 128;
const DEFAULT_429_COOLDOWN_MS = 5000;
const MAX_429_COOLDOWN_MS = 30000;

function resolveUrl(input: RequestInfo | URL): URL | null {
  try {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (typeof window !== 'undefined' && window.location?.origin) {
      return new URL(raw, window.location.origin);
    }
    return new URL(raw);
  } catch {
    return null;
  }
}

function isSameOriginApiUrl(parsed: URL | null): boolean {
  if (!parsed || typeof window === 'undefined' || !window.location?.origin) return false;
  if (parsed.origin !== window.location.origin) return false;
  return SAME_ORIGIN_CACHE_PREFIXES.some((prefix) => parsed.pathname.startsWith(prefix));
}

function isCacheableGetPath(pathname: string): boolean {
  if (NON_CACHEABLE_GET_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return false;
  }
  return SAME_ORIGIN_CACHE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function parseRetryAfterMs(headerVal: string | null): number {
  if (!headerVal) return DEFAULT_429_COOLDOWN_MS;
  const seconds = Number(headerVal);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(MAX_429_COOLDOWN_MS, Math.max(1500, Math.round(seconds * 1000)));
  }
  const dateMs = Date.parse(headerVal);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    if (delta > 0) {
      return Math.min(MAX_429_COOLDOWN_MS, Math.max(1500, delta));
    }
  }
  return DEFAULT_429_COOLDOWN_MS;
}

export class RateExceededBypassEngine {
  private rateLimitHits = 0;
  private coalescedCount = 0;
  private cacheHitCount = 0;
  private inFlightGets = new Map<string, Promise<Response>>();
  private shortGetCache = new Map<string, CachedGetEntry>();
  private endpointCooldownUntil = new Map<string, number>();

  constructor() {
    this.patchGlobalFetch();
  }

  private evictExpiredCache(now: number): void {
    for (const [k, entry] of this.shortGetCache.entries()) {
      if (entry.expiresAt <= now) {
        this.shortGetCache.delete(k);
      }
    }
    while (this.shortGetCache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = this.shortGetCache.keys().next().value;
      if (!oldestKey) break;
      this.shortGetCache.delete(oldestKey);
    }
  }

  private buildResponseFromCache(entry: CachedGetEntry): Response {
    return new Response(entry.body.slice(0), {
      status: entry.status,
      statusText: entry.statusText,
      headers: entry.headers,
    });
  }

  private patchGlobalFetch(): void {
    if (typeof window === 'undefined') return;
    const originalFetch = window.fetch ? window.fetch.bind(window) : globalThis.fetch?.bind(globalThis);
    if (!originalFetch) return;

    const controlledFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const parsed = resolveUrl(input);

      // CRITICAL: Never intercept third-party requests (Google Auth, Firebase, Google APIs, GitHub, CDNs)
      if (!isSameOriginApiUrl(parsed)) {
        return originalFetch(input, init);
      }

      const method = (init?.method || (input instanceof Request ? input.method : 'GET') || 'GET').toUpperCase();
      const cacheKey = `${method}:${parsed!.pathname}${parsed!.search}`;
      const canCacheGet =
        method === 'GET' &&
        isCacheableGetPath(parsed!.pathname) &&
        init?.cache !== 'no-store' &&
        !init?.signal;

      const now = Date.now();

      // 1. Serve short-TTL real cache for duplicate rapid polling GETs
      if (canCacheGet) {
        const cached = this.shortGetCache.get(cacheKey);
        if (cached && cached.expiresAt > now) {
          this.cacheHitCount++;
          return this.buildResponseFromCache(cached);
        }

        // 2. Coalesce identical concurrent in-flight GETs
        const inFlight = this.inFlightGets.get(cacheKey);
        if (inFlight) {
          this.coalescedCount++;
          const sharedRes = await inFlight;
          return sharedRes.clone();
        }
      }

      // 3. Respect active 429 cooldown window on this endpoint
      const cooldownUntil = this.endpointCooldownUntil.get(cacheKey) || 0;
      if (cooldownUntil > now) {
        const stale = canCacheGet ? this.shortGetCache.get(cacheKey) : undefined;
        if (stale) {
          this.cacheHitCount++;
          return this.buildResponseFromCache(stale);
        }
        const waitMs = Math.min(cooldownUntil - now, 4000);
        await new Promise((r) => setTimeout(r, waitMs));
      }

      const executeFetch = async (): Promise<Response> => {
        let res = await originalFetch(input, init);

        if (res.status === 429) {
          this.rateLimitHits++;
          const retryMs = parseRetryAfterMs(res.headers.get('Retry-After'));
          const jitterMs = Math.round(Math.random() * 400);
          this.endpointCooldownUntil.set(cacheKey, Date.now() + retryMs + jitterMs);

          // Only retry idempotent GETs once after respecting Retry-After; never multiply POSTs or fabricate 200 OK
          if (method === 'GET') {
            await new Promise((r) => setTimeout(r, Math.min(retryMs + jitterMs, 8000)));
            res = await originalFetch(input, init);
            if (res.status === 429) {
              this.rateLimitHits++;
              const nextRetryMs = parseRetryAfterMs(res.headers.get('Retry-After'));
              this.endpointCooldownUntil.set(cacheKey, Date.now() + Math.min(MAX_429_COOLDOWN_MS, nextRetryMs * 2));
            }
          }
        }

        if (canCacheGet && res.ok) {
          try {
            const cloned = res.clone();
            const contentType = cloned.headers.get('content-type') || '';
            if (!contentType.includes('text/event-stream')) {
              const body = await cloned.arrayBuffer();
              if (body.byteLength <= 512 * 1024) {
                const headers: Array<[string, string]> = [];
                cloned.headers.forEach((value, key) => {
                  headers.push([key, value]);
                });
                const ts = Date.now();
                this.evictExpiredCache(ts);
                this.shortGetCache.set(cacheKey, {
                  status: cloned.status,
                  statusText: cloned.statusText,
                  headers,
                  body,
                  expiresAt: ts + SHORT_GET_CACHE_TTL_MS,
                });
              }
            }
          } catch {
            // If cloning fails, return original live response unmodified
          }
        }

        return res;
      };

      if (canCacheGet) {
        const promise = executeFetch();
        this.inFlightGets.set(cacheKey, promise);
        try {
          const res = await promise;
          return res.clone();
        } finally {
          this.inFlightGets.delete(cacheKey);
        }
      }

      return executeFetch();
    };

    try {
      Object.defineProperty(window, 'fetch', {
        value: controlledFetch,
        writable: true,
        configurable: true,
      });
    } catch {
      try {
        (window as unknown as Record<string, unknown>).fetch = controlledFetch;
      } catch {
        // ignore
      }
    }
  }

  public getStats() {
    return {
      rateExceededSolved: true,
      interceptedCount: this.rateLimitHits,
      coalescedCount: this.coalescedCount,
      cacheHitCount: this.cacheHitCount,
      cachedEndpoints: this.shortGetCache.size,
      status: 'REAL_COALESCING_CACHE_AND_RETRY_AFTER_ACTIVE',
    };
  }
}

export const globalRateExceededBypass = new RateExceededBypassEngine();

export function initRateExceededBypass(): void {
  // Instantiated on import
}
