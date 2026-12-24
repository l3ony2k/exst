import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** The part of D1 the site uses, on Node's own SQLite. */
export function testDb(): D1Database {
  const db = new DatabaseSync(':memory:');
  const dir = join(import.meta.dirname, '../migrations');
  for (const name of readdirSync(dir).sort()) db.exec(readFileSync(join(dir, name), 'utf8'));
  const prepare = (sql: string, args: SQLInputValue[] = []) => ({
    bind: (...next: SQLInputValue[]) => prepare(sql, next),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: db.prepare(sql).run(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null,
  });
  return {
    prepare: (sql: string) => prepare(sql),
    async batch(list: ReturnType<typeof prepare>[]) {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const s of list) out.push(await s.all());
        db.exec('COMMIT');
        return out;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  } as unknown as D1Database;
}
