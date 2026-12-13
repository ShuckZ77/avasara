// Where the local tables physically live. Dexie (IndexedDB) in real browsers; a JSON document in
// localStorage as a fallback (no IndexedDB) and for fast unit tests. Both expose whole-table snapshots
// and an atomic read-modify-write, which is all LocalStore needs at demo scale.
import Dexie, { type Table } from 'dexie'
import { emptyTables, TABLE_NAMES, type Tables } from './rows'

export interface Backend {
  readonly kind: 'indexeddb' | 'localstorage'
  read(): Promise<Tables>
  /** Atomic: reads the latest tables, lets `fn` change them, writes them back. Concurrent writers queue. */
  write<T>(fn: (t: Tables) => T | Promise<T>): Promise<T>
  reset(): Promise<void>
}

// ---------------- JSON in localStorage ----------------
export const JSON_KEY = 'avasara-db'

export class JsonBackend implements Backend {
  readonly kind = 'localstorage' as const
  private readonly storage: Storage
  constructor(storage: Storage = localStorage) {
    this.storage = storage
  }
  async read(): Promise<Tables> {
    try {
      const raw = JSON.parse(this.storage.getItem(JSON_KEY) ?? 'null')
      if (raw && raw.version === 2) return { ...emptyTables(), ...raw.tables }
    } catch { /* corrupted: start fresh */ }
    return emptyTables()
  }
  async write<T>(fn: (t: Tables) => T | Promise<T>): Promise<T> {
    const t = await this.read()
    const out = await fn(t)
    this.storage.setItem(JSON_KEY, JSON.stringify({ version: 2, tables: t }))
    return out
  }
  async reset() { this.storage.removeItem(JSON_KEY) }
}

// ---------------- Dexie (IndexedDB) ----------------
// Schema versions: bump the number and add an upgrade() step when tables or indexes change.
// https://dexie.org/docs/Tutorial/Design#database-versioning
class AvasaraDexie extends Dexie {
  profiles!: Table
  event_types!: Table
  availability_weekly!: Table
  availability_overrides!: Table
  bookings!: Table
  constructor() {
    super('avasara')
    this.version(1).stores({
      profiles: 'id, &handle',
      event_types: 'id, host_id, [host_id+slug]',
      availability_weekly: '++id, host_id',
      availability_overrides: '++id, host_id, day',
      bookings: 'id, host_id, [host_id+start_utc], status',
    })
  }
}

export class DexieBackend implements Backend {
  readonly kind = 'indexeddb' as const
  readonly db = new AvasaraDexie()
  private tables() { return TABLE_NAMES.map((n) => this.db.table(n)) }
  async read(): Promise<Tables> {
    const t = emptyTables() as unknown as Record<string, unknown[]>
    for (const n of TABLE_NAMES) t[n] = await this.db.table(n).toArray()
    return t as unknown as Tables
  }
  async write<T>(fn: (t: Tables) => T | Promise<T>): Promise<T> {
    // One IndexedDB transaction over all tables: other tabs' writes wait, so re-checks can't race.
    return this.db.transaction('rw', this.tables(), async () => {
      const t = await this.read()
      const out = await fn(t)
      for (const n of TABLE_NAMES) {
        await this.db.table(n).clear()
        if (t[n].length) await this.db.table(n).bulkAdd(t[n] as never[])
      }
      return out
    })
  }
  async reset() { await this.db.delete(); await this.db.open() }
}

/** Real browsers get IndexedDB; anything without it falls back to localStorage. */
export function defaultBackend(): Backend {
  return typeof indexedDB !== 'undefined' ? new DexieBackend() : new JsonBackend()
}
