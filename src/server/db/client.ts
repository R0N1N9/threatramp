import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "./schema";

/**
 * One local SQLite file. Migrations in /drizzle run automatically on first use,
 * so `npm run dev` is the only command needed.
 */
function makeDb() {
  const url = process.env.DATABASE_URL ?? "file:./data/threatramp.db";
  if (url.startsWith("file:")) mkdirSync(path.dirname(url.slice("file:".length)), { recursive: true });
  const client = createClient({ url });
  return drizzle(client, { schema });
}

export type Db = ReturnType<typeof makeDb>;

// Keep one connection across Next.js dev hot reloads.
const g = globalThis as unknown as { __trDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!g.__trDb) {
    g.__trDb = (async () => {
      const db = makeDb();
      await db.run("PRAGMA foreign_keys = ON");
      await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
      return db;
    })();
  }
  return g.__trDb;
}
