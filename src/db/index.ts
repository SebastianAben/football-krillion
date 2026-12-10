import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type FootballKrillionDb = NodePgDatabase<typeof schema>;

interface GlobalDbContainer {
  __fkPgPool?: Pool;
  __fkDrizzleDb?: FootballKrillionDb;
}

const globalForDb = globalThis as unknown as GlobalDbContainer;

/**
 * Returns a pooled Drizzle PostgreSQL client when DATABASE_URL is configured
 * (self-hosted home server or cloud), or null in local-first mode.
 */
export function getDb(
  connectionString: string | undefined = process.env.DATABASE_URL
): FootballKrillionDb | null {
  const url = connectionString?.trim();
  if (!url) {
    return null;
  }

  if (!globalForDb.__fkPgPool) {
    globalForDb.__fkPgPool = new Pool({
      connectionString: url,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  if (!globalForDb.__fkDrizzleDb) {
    globalForDb.__fkDrizzleDb = drizzle(globalForDb.__fkPgPool, { schema });
  }

  return globalForDb.__fkDrizzleDb;
}

export async function closeDb(): Promise<void> {
  if (globalForDb.__fkPgPool) {
    await globalForDb.__fkPgPool.end();
    globalForDb.__fkPgPool = undefined;
    globalForDb.__fkDrizzleDb = undefined;
  }
}

export * from "./schema";
