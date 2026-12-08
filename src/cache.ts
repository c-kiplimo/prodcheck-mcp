/**
 * Small TTL cache for GitHub responses. Repeated tool calls inside an
 * assistant session hit the same endpoints, so caching saves rate limit.
 */

import NodeCache from 'node-cache';

export class Cache {
  private readonly store: NodeCache;
  private readonly enabled: boolean;
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(ttlSeconds: number) {
    this.enabled = ttlSeconds > 0;
    this.store = new NodeCache({
      stdTTL: ttlSeconds,
      // checkperiod 0 disables the background timer, so a disabled cache holds no handles.
      checkperiod: this.enabled ? Math.max(60, Math.floor(ttlSeconds / 2)) : 0,
      useClones: false
    });
  }

  /**
   * Returns the cached value for `key`, or computes, stores and returns it.
   * `null` results are cached too, so missing files are not re-requested.
   * Concurrent calls for the same key share one in-flight request.
   * Failures are never cached.
   */
  async getOrSet<T>(key: string, compute: () => Promise<T>): Promise<T> {
    if (!this.enabled) return compute();
    if (this.store.has(key)) return this.store.get<T>(key) as T;

    const pending = this.inFlight.get(key);
    if (pending) return pending as Promise<T>;

    const promise = compute()
      .then(value => {
        this.store.set(key, value);
        return value;
      })
      .finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, promise);
    return promise;
  }

  close(): void {
    this.store.close();
  }
}
