/**
 * Cache Service for storing GitHub API responses
 * Reduces API rate limit consumption and improves performance
 */

import NodeCache from 'node-cache';

export class CacheService {
  private cache: NodeCache;
  private defaultTTL: number;

  constructor(ttlSeconds: number = 3600, checkPeriod: number = 600) {
    this.cache = new NodeCache({
      stdTTL: ttlSeconds,
      checkperiod: checkPeriod,
      useClones: false
    });
    this.defaultTTL = ttlSeconds;
  }

  /**
   * Get value from cache
   */
  get<T>(key: string): T | null {
    const value = this.cache.get<T>(key);
    return value !== undefined ? value : null;
  }

  /**
   * Set value in cache with optional TTL
   */
  set<T>(key: string, value: T, ttl?: number): boolean {
    return this.cache.set(key, value, ttl || this.defaultTTL);
  }

  /**
   * Check if key exists in cache
   */
  has(key: string): boolean {
    return this.cache.has(key);
  }

  /**
   * Delete key from cache
   */
  delete(key: string): number {
    return this.cache.del(key);
  }

  /**
   * Clear all cache entries
   */
  flush(): void {
    this.cache.flushAll();
  }

  /**
   * Get cache statistics
   */
  getStats() {
    return this.cache.getStats();
  }

  /**
   * Generate cache key for repository
   */
  static repoKey(owner: string, repo: string, suffix?: string): string {
    const base = `repo:${owner}:${repo}`;
    return suffix ? `${base}:${suffix}` : base;
  }

  /**
   * Generate cache key for search
   */
  static searchKey(criteria: Record<string, any>): string {
    const sorted = Object.keys(criteria)
      .sort()
      .reduce((acc, key) => {
        acc[key] = criteria[key];
        return acc;
      }, {} as Record<string, any>);
    return `search:${JSON.stringify(sorted)}`;
  }

  /**
   * Generate cache key for user
   */
  static userKey(username: string, suffix?: string): string {
    const base = `user:${username}`;
    return suffix ? `${base}:${suffix}` : base;
  }
}
