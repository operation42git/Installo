import "server-only";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { seed } from "./seed";

/**
 * One database interface for the whole app.
 * - DATABASE_URL set   -> real Postgres (Supabase in production)
 * - DATABASE_URL unset -> embedded Postgres (PGlite) in ./.data, zero setup
 * Migrations run on first use; an empty database gets demo data.
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const g = globalThis as unknown as { __installoDb?: Promise<DB> };

async function open(): Promise<DB> {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  let db: DB;
  if (process.env.DATABASE_URL) {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const postgres = (await import("postgres")).default;
    const pg = drizzle(postgres(process.env.DATABASE_URL, { prepare: false }), { schema });
    await migrate(pg, { migrationsFolder });
    db = pg as unknown as DB;
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
    await import("node:fs/promises").then((fs) => fs.mkdir(dir, { recursive: true }));
    const pg = drizzle(new PGlite(dir), { schema });
    await migrate(pg, { migrationsFolder });
    db = pg as unknown as DB;
  }
  await seed(db);
  return db;
}

export function getDb(): Promise<DB> {
  g.__installoDb ??= open().catch((e) => {
    g.__installoDb = undefined;
    throw e;
  });
  return g.__installoDb;
}
