import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;

/**
 * DATABASE_URL set: real Postgres (Neon in production) via postgres-js.
 * DATABASE_URL empty: an embedded Postgres (PGlite) stored in .data/ so the app and demo run with no setup.
 * PGLITE_DIR=memory gives an in-memory database (used by tests).
 */
const g = globalThis as unknown as { __basisDb?: Promise<DB> };

async function create(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    const client = postgres(url, { prepare: false, max: 5 });
    return drizzlePg(client, { schema });
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || ".data/pglite";
  let client;
  if (dir === "memory") client = new PGlite();
  else {
    const full = path.resolve(/*turbopackIgnore: true*/ process.cwd(), dir);
    (await import("node:fs")).mkdirSync(full, { recursive: true });
    client = new PGlite(full);
  }
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder: path.resolve(/*turbopackIgnore: true*/ process.cwd(), "drizzle") });
  // Both drivers expose the same query builder API; the cast keeps one DB type across the app.
  return db as unknown as DB;
}

export function getDb(): Promise<DB> {
  if (!g.__basisDb) {
    // Don't cache a failed start, so the next request can try again.
    g.__basisDb = create().catch((e) => {
      g.__basisDb = undefined;
      throw e;
    });
  }
  return g.__basisDb;
}

/** Tests only: start from an empty in-memory database. */
export function resetDbForTests() {
  g.__basisDb = undefined;
}

export { schema };
