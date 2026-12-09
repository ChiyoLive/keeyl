import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

/**
 * Table types for the `control` database. Each migration that adds a table
 * adds its row type here. Empty until the first real table lands.
 */
// biome-ignore lint/complexity/noBannedTypes: filled in as tables are added
export type ControlDatabase = {};

export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({ connectionString, max: 10 });
}

export function createDb(pool: pg.Pool): Kysely<ControlDatabase> {
  return new Kysely<ControlDatabase>({ dialect: new PostgresDialect({ pool }) });
}

export async function pingDb(pool: pg.Pool): Promise<void> {
  await pool.query("SELECT 1");
}
