import { afterEach, describe, expect, it, vi } from 'vitest';
import { Cache } from '../../src/cache.js';

const caches: Cache[] = [];
const make = (ttl: number) => {
  const cache = new Cache(ttl);
  caches.push(cache);
  return cache;
};
afterEach(() => caches.splice(0).forEach(c => c.close()));

describe('Cache', () => {
  it('[GH-002] computes once per key while the entry is fresh, including null values', async () => {
    const cache = make(60);
    const compute = vi.fn(async () => null);
    expect(await cache.getOrSet('k', compute)).toBeNull();
    expect(await cache.getOrSet('k', compute)).toBeNull();
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('[GH-002] computes every time when the TTL is 0', async () => {
    const cache = make(0);
    const compute = vi.fn(async () => 1);
    await cache.getOrSet('k', compute);
    await cache.getOrSet('k', compute);
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('[GH-003] shares one in-flight computation between concurrent callers', async () => {
    const cache = make(60);
    let resolve: (value: number) => void = () => {};
    const compute = vi.fn(() => new Promise<number>(r => (resolve = r)));
    const first = cache.getOrSet('k', compute);
    const second = cache.getOrSet('k', compute);
    resolve(7);
    expect(await Promise.all([first, second])).toEqual([7, 7]);
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('[GH-004] does not cache failures', async () => {
    const cache = make(60);
    const compute = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('ok');
    await expect(cache.getOrSet('k', compute)).rejects.toThrow('boom');
    expect(await cache.getOrSet('k', compute)).toBe('ok');
    expect(compute).toHaveBeenCalledTimes(2);
  });
});
