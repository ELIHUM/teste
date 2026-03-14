import Redis from 'ioredis';
import { env } from './env.js';

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 3,
  retryStrategy: (times) => Math.min(times * 100, 3000),
});

redis.on('connect', () => console.info('[Redis] Connected'));
redis.on('error', (err) => console.error('[Redis] Error:', err.message));

/** Publish a real-time event to a channel. */
export async function publish(channel, payload) {
  await redis.publish(channel, JSON.stringify(payload));
}

/** Cache get with automatic JSON parse. */
export async function cacheGet(key) {
  const val = await redis.get(key);
  return val ? JSON.parse(val) : null;
}

/** Cache set with TTL (seconds) and JSON serialization. */
export async function cacheSet(key, value, ttlSeconds = 300) {
  await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
}

/** Invalidate a cache key. */
export async function cacheInvalidate(key) {
  await redis.del(key);
}
