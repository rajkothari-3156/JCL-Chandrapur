// Tiny per-instance cache for hot, read-only fan endpoints. Many phones poll every few seconds;
// sharing a result for a moment keeps database calls flat no matter how many people are watching.

const store = new Map<string, { at: number; value: Promise<any> }>()

export function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = store.get(key)
  if (hit && Date.now() - hit.at < ttlMs) return hit.value
  const value = fn().catch((e) => {
    store.delete(key) // don't keep failures around
    throw e
  })
  store.set(key, { at: Date.now(), value })
  if (store.size > 2000) store.delete(store.keys().next().value as string)
  return value
}
