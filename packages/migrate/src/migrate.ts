import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * The minimal client surface the tool needs. A `pg.Client` or a `pg.PoolClient`
 * checked out for the whole run satisfies it. The connection must not be shared
 * while migrations run: the tool changes `search_path` and holds an advisory lock.
 */
export interface Queryable {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

export interface MigrateOptions {
  client: Queryable;
  /** Directory holding `0001_name.sql` files. */
  dir: string;
  /** Schema the migrations run in; it must already exist. */
  schema: string;
  log?: (message: string) => void;
}

export interface MigrateResult {
  /** File names applied by this run, in order. */
  applied: string[];
}

export class MigrationError extends Error {
  override name = "MigrationError";
}

interface MigrationFile {
  name: string;
  sql: string;
  checksum: string;
  transactional: boolean;
}

const FILE_PATTERN = /^(\d{4,})_[a-z0-9_-]+\.sql$/;
const NO_TRANSACTION_MARKER = "-- keeyl:no-transaction";

/**
 * Apply every pending migration in `dir` to `schema`.
 *
 * Rules (see contributing/migrations.md):
 * - forward only, files run in name order;
 * - each file runs in its own transaction unless its first line is `-- keeyl:no-transaction`;
 * - files already applied must not change (checked by sha256);
 * - an advisory lock keyed by schema stops two processes migrating the same schema.
 */
export async function migrate(options: MigrateOptions): Promise<MigrateResult> {
  const { client, dir, schema } = options;
  const log = options.log ?? (() => {});
  const files = await loadFiles(dir);
  const schemaIdent = quoteIdent(schema);
  const lockKey = `keeyl:migrate:${schema}`;

  await client.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [lockKey]);
  try {
    await client.query(`SET search_path TO ${schemaIdent}`);
    await client.query(
      `CREATE TABLE IF NOT EXISTS ${schemaIdent}._migrations (
         name text PRIMARY KEY,
         checksum text NOT NULL,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );

    const { rows } = await client.query(
      `SELECT name, checksum FROM ${schemaIdent}._migrations ORDER BY name`,
    );
    const applied = new Map(rows.map((r) => [String(r.name), String(r.checksum)]));
    verifyApplied(applied, files);

    const result: MigrateResult = { applied: [] };
    for (const file of files) {
      if (applied.has(file.name)) continue;
      log(`applying ${schema}/${file.name}`);
      await applyFile(client, schemaIdent, file);
      result.applied.push(file.name);
    }
    return result;
  } finally {
    await client.query("RESET search_path").catch(() => {});
    await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [lockKey]);
  }
}

async function applyFile(client: Queryable, schemaIdent: string, file: MigrationFile) {
  const record = `INSERT INTO ${schemaIdent}._migrations (name, checksum) VALUES ($1, $2)`;
  if (!file.transactional) {
    try {
      await client.query(file.sql);
    } catch (error) {
      throw new MigrationError(`${file.name} failed (ran without a transaction)`, {
        cause: error,
      });
    }
    await client.query(record, [file.name, file.checksum]);
    return;
  }

  await client.query("BEGIN");
  try {
    await client.query(file.sql);
    await client.query(record, [file.name, file.checksum]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw new MigrationError(`${file.name} failed and was rolled back`, { cause: error });
  }
}

function verifyApplied(applied: Map<string, string>, files: MigrationFile[]) {
  const byName = new Map(files.map((f) => [f.name, f]));
  for (const [name, checksum] of applied) {
    const file = byName.get(name);
    if (!file) {
      throw new MigrationError(`${name} was applied but is missing from the migrations directory`);
    }
    if (file.checksum !== checksum) {
      throw new MigrationError(
        `${name} changed after it was applied; write a new migration instead`,
      );
    }
  }
}

async function loadFiles(dir: string): Promise<MigrationFile[]> {
  const entries = (await readdir(dir)).sort();
  const files: MigrationFile[] = [];
  const seenNumbers = new Set<string>();

  for (const name of entries) {
    if (name.endsWith(".ts") || name.endsWith(".js")) {
      throw new MigrationError(`${name}: script migrations are not supported yet`);
    }
    const match = FILE_PATTERN.exec(name);
    if (!match) continue;
    const number = match[1] as string;
    if (seenNumbers.has(number)) {
      throw new MigrationError(`more than one migration is numbered ${number}`);
    }
    seenNumbers.add(number);

    // Normalise line endings so a Windows checkout does not change the checksum.
    const sql = (await readFile(join(dir, name), "utf8")).replace(/\r\n/g, "\n");
    files.push({
      name,
      sql,
      checksum: createHash("sha256").update(sql).digest("hex"),
      transactional: sql.split("\n", 1)[0]?.trim() !== NO_TRANSACTION_MARKER,
    });
  }
  return files;
}

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}
