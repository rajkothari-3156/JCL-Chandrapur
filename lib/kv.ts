// Lightweight KV with dynamic Redis import and in-memory fallback
// Supports both Upstash REST API and standard Redis protocol
// Used by API routes (e.g., auction state) via kv.get/kv.set

import { promises as fs } from 'fs'
import path from 'path'

type KV = {
  get: (key: string) => Promise<any>
  set: (key: string, value: any) => Promise<void>
  // Hash ops are atomic per field, so many fans can write at once without overwriting each other.
  hset: (key: string, field: string, value: any) => Promise<void>
  hget: (key: string, field: string) => Promise<any>
  hgetall: (key: string) => Promise<Record<string, any>>
  hdel: (key: string, field: string) => Promise<void>
  hincrby: (key: string, field: string, by: number) => Promise<number>
}

const parse = (v: any) => {
  if (typeof v !== 'string') return v
  try {
    return JSON.parse(v)
  } catch {
    return v
  }
}
const parseAll = (o: Record<string, any> | null | undefined) =>
  Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, parse(v)]))

// Shared in-process hash implementation for the memory and file fallbacks
abstract class ObjectHashKV {
  abstract get(key: string): Promise<any>
  abstract set(key: string, value: any): Promise<void>
  async hset(key: string, field: string, value: any) {
    const h = (await this.get(key)) || {}
    h[field] = value
    await this.set(key, h)
  }
  async hget(key: string, field: string) {
    return ((await this.get(key)) || {})[field] ?? null
  }
  async hgetall(key: string) {
    return (await this.get(key)) || {}
  }
  async hdel(key: string, field: string) {
    const h = (await this.get(key)) || {}
    delete h[field]
    await this.set(key, h)
  }
  async hincrby(key: string, field: string, by: number) {
    const h = (await this.get(key)) || {}
    h[field] = (Number(h[field]) || 0) + by
    await this.set(key, h)
    return h[field]
  }
}

class MemoryKV extends ObjectHashKV implements KV {
  private store = new Map<string, any>()
  async get(key: string) {
    return this.store.get(key)
  }
  async set(key: string, value: any) {
    this.store.set(key, value)
  }
}

class IORedisKV implements KV {
  private client: any
  constructor(client: any) {
    this.client = client
  }
  async get(key: string) {
    const val = await this.client.get(key)
    if (!val) return null
    try {
      return JSON.parse(val)
    } catch {
      return val
    }
  }
  async set(key: string, value: any) {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value)
    await this.client.set(key, serialized)
  }
  async hset(key: string, field: string, value: any) {
    await this.client.hset(key, field, JSON.stringify(value))
  }
  async hget(key: string, field: string) {
    return parse(await this.client.hget(key, field))
  }
  async hgetall(key: string) {
    return parseAll(await this.client.hgetall(key))
  }
  async hdel(key: string, field: string) {
    await this.client.hdel(key, field)
  }
  async hincrby(key: string, field: string, by: number) {
    return Number(await this.client.hincrby(key, field, by))
  }
}

class UpstashKV implements KV {
  constructor(private r: any) {}
  get(key: string) {
    return this.r.get(key)
  }
  async set(key: string, value: any) {
    await this.r.set(key, value)
  }
  async hset(key: string, field: string, value: any) {
    await this.r.hset(key, { [field]: JSON.stringify(value) })
  }
  async hget(key: string, field: string) {
    return parse(await this.r.hget(key, field))
  }
  async hgetall(key: string) {
    return parseAll(await this.r.hgetall(key))
  }
  async hdel(key: string, field: string) {
    await this.r.hdel(key, field)
  }
  async hincrby(key: string, field: string, by: number) {
    return Number(await this.r.hincrby(key, field, by))
  }
}

class FileKV extends ObjectHashKV implements KV {
  private filePath: string
  private cache: Record<string, any> | null = null
  private loaded = false
  constructor(filePath: string) {
    super()
    this.filePath = filePath
  }
  private async ensureLoaded() {
    if (this.loaded) return
    try {
      const txt = await fs.readFile(this.filePath, 'utf8')
      this.cache = JSON.parse(txt || '{}')
    } catch {
      this.cache = {}
      await fs.mkdir(path.dirname(this.filePath), { recursive: true })
      await fs.writeFile(this.filePath, JSON.stringify(this.cache), 'utf8')
    }
    this.loaded = true
  }
  async get(key: string) {
    await this.ensureLoaded()
    return (this.cache as any)[key]
  }
  async set(key: string, value: any) {
    await this.ensureLoaded()
    ;(this.cache as any)[key] = value
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    await fs.writeFile(this.filePath, JSON.stringify(this.cache), 'utf8')
  }
}

const isServerless = () => Boolean(process.env.VERCEL || process.env.NETLIFY || process.env.AWS_REGION || process.env.LAMBDA_TASK_ROOT)

async function createKV(): Promise<KV> {
  // Try standard Redis URL first (redis://)
  const redisUrl = process.env.REDIS_URL
  if (redisUrl && redisUrl.startsWith('redis://')) {
    try {
      const IORedis = (await import('ioredis')).default
      const client = new IORedis(redisUrl, {
        maxRetriesPerRequest: 3,
        connectTimeout: 5000,
        enableReadyCheck: true,
        lazyConnect: false,
      })
      // Test connection (a cold start can be slow, so give it a few tries)
      let lastErr: unknown
      for (let i = 0; i < 3; i++) {
        try {
          await client.ping()
          console.log('[KV] Using ioredis with standard Redis URL')
          return new IORedisKV(client)
        } catch (e) {
          lastErr = e
          await new Promise((r) => setTimeout(r, 300 * (i + 1)))
        }
      }
      client.disconnect()
      throw lastErr
    } catch (e) {
      console.log('[KV] Failed to connect to Redis via ioredis:', e)
      // On a server, never fall back to a per-instance temp file when Redis is configured: each
      // instance would keep its own copy of the auction and writes would silently go missing.
      if (isServerless()) throw new Error(`Storage is unavailable right now — please try again (${String((e as any)?.message || e).replace(/redis(s)?:\/\/[^\s]*/g, 'redis://…').slice(0, 160)})`)
    }
  }

  // Try Upstash REST API
  try {
    const { Redis } = await import('@upstash/redis')
    if (Redis) {
      const u1 = process.env.UPSTASH_REDIS_REST_URL
      const t1 = process.env.UPSTASH_REDIS_REST_TOKEN
      const u2 = process.env.KV_REST_API_URL
      const t2 = process.env.KV_REST_API_TOKEN
      
      if (typeof Redis.fromEnv === 'function' && u1 && t1) {
        console.log('[KV] Using Upstash Redis REST API (fromEnv)')
        return new UpstashKV(Redis.fromEnv())
      }
      const url = u1 || u2
      const token = t1 || t2
      if (url && token) {
        console.log('[KV] Using Upstash Redis REST API (manual config)')
        return new UpstashKV(new Redis({ url, token }))
      }
    }
  } catch (e) {
    console.log('[KV] Failed to initialize Upstash Redis:', e)
  }

  // File-backed fallback for local/dev so data persists across hard refreshes and hot reloads
  try {
    if (isServerless() && (process.env.REDIS_URL || process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL)) {
      throw new Error('Storage is unavailable right now — please try again')
    }
    const baseDir = process.env.KV_FILE_PATH
      ? path.dirname(process.env.KV_FILE_PATH)
      : (isServerless() ? (process.env.TMPDIR || '/tmp') : path.join(process.cwd(), '.data'))
    const defaultPath = process.env.KV_FILE_PATH || path.join(baseDir, 'kv.json')
    console.log('[KV] Using FileKV fallback at:', defaultPath, 'isServerless:', isServerless())
    return new FileKV(defaultPath)
  } catch (e) {
    console.log('[KV] FileKV failed, using MemoryKV:', e)
    return new MemoryKV()
  }
}

// Reuse a singleton across hot reloads
const g = globalThis as any
// If connecting fails, forget the failed attempt so the next request tries again.
const connect = (): Promise<KV> =>
  g.__kvPromise ||
  (g.__kvPromise = createKV().catch((e) => {
    g.__kvPromise = null
    throw e
  }))
export const kvPromise: Promise<KV> = connect()
kvPromise.catch(() => {})

// Helper to provide .get/.set directly for existing code expecting a KV instance
// This proxies to the resolved kvPromise, so callers can just use await kv.get(..)
export const kv: KV = new Proxy({} as KV, {
  get: (_t, prop: keyof KV) => async (...args: any[]) => {
    const client = await connect()
    // @ts-ignore
    return client[prop](...args)
  },
})
