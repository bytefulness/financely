import type { FinansDB } from "./db";

/**
 * Geri alma. `track` bir yazma işlemini bütün tabloları kilitleyen tek bir transaction içinde
 * çalıştırır ve Dexie kancalarıyla değişen her satırın önceki ve sonraki halini not eder.
 * `undo` satırları önceki haline döndürür; arada satır başka bir işlemle değiştiyse
 * hiçbir şeye dokunmadan reddeder (sonraki işi ezmesin).
 *
 * Kilit bütün tablolarda olduğundan iz tutulurken başka yazma çalışamaz; kancaların
 * gördüğü her değişiklik izlenen işleme aittir.
 */

type Row = Record<string, unknown>;
type Change = { table: string; key: string; before: Row | undefined; after: Row | undefined };

export type UndoToken = { readonly changes: readonly Change[] };

export class UndoConflictError extends Error {
  constructor() {
    super("Kayıt sonradan değiştiği için geri alınamadı.");
    this.name = "UndoConflictError";
  }
}

const clone = (r: unknown) => (r === undefined ? undefined : (structuredClone(r) as Row));

/** Anahtar sırasından bağımsız karşılaştırma. */
function canonical(v: unknown): string {
  if (v === undefined) return "undefined";
  return JSON.stringify(v, (_k, val: unknown) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Row).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : val,
  );
}

/** Dexie'nin `updating` kancasındaki değişiklikleri (anahtar yolu → değer) satıra uygular. */
function applyMods(obj: Row, mods: Record<string, unknown>): Row {
  const out = clone(obj)!;
  for (const [path, value] of Object.entries(mods)) {
    const parts = path.split(".");
    let target: Row = out;
    for (const p of parts.slice(0, -1)) target = (target[p] ??= {}) as Row;
    const last = parts.at(-1)!;
    if (value === undefined) delete target[last];
    else target[last] = structuredClone(value);
  }
  return out;
}

export function createUndo(db: FinansDB) {
  let active: Map<string, Change> | null = null;

  function record(table: string, key: unknown, before: unknown, after: unknown) {
    if (!active) return;
    const id = `${table}\u0000${String(key)}`;
    const prev = active.get(id);
    // Aynı satır bir işlemde birden çok kez değişirse ilk önceki hal ve son hal kalır.
    active.set(id, { table, key: String(key), before: prev ? prev.before : clone(before), after: clone(after) });
  }

  for (const t of db.tables) {
    t.hook("creating", (key, obj) => record(t.name, key ?? (obj as Row).id, undefined, obj));
    t.hook("updating", (mods, key, obj) => record(t.name, key, obj, applyMods(obj as Row, mods as Record<string, unknown>)));
    t.hook("deleting", (key, obj) => record(t.name, key, obj, undefined));
  }

  /** İşlemi çalıştırır; hiçbir satır değişmediyse token null. */
  async function track<T>(fn: () => Promise<T>): Promise<{ result: T; token: UndoToken | null }> {
    const changes = new Map<string, Change>();
    const result = await db.transaction("rw", db.tables, async () => {
      active = changes;
      try {
        return await fn();
      } finally {
        active = null;
      }
    });
    // Değişip aynı hale dönen (ör. eklenip silinen) satırlar iz bırakmaz.
    const list = [...changes.values()].filter((c) => canonical(c.before) !== canonical(c.after));
    return { result, token: list.length ? { changes: list } : null };
  }

  async function undo(token: UndoToken): Promise<void> {
    await db.transaction("rw", db.tables, async () => {
      const current = await Promise.all(token.changes.map((c) => db.table(c.table).get(c.key)));
      if (token.changes.some((c, i) => canonical(current[i]) !== canonical(c.after))) throw new UndoConflictError();
      for (const c of token.changes) {
        if (c.before === undefined) await db.table(c.table).delete(c.key);
        else await db.table(c.table).put(c.before);
      }
    });
  }

  return { track, undo };
}

export type Undo = ReturnType<typeof createUndo>;
