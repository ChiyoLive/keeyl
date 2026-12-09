import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MigrationError, migrate } from "../src/index.ts";

// Integration tests: they need a real PostgreSQL.
// `pnpm dev` exposes one; see CONTRIBUTING.md.
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("migrate", () => {
  let client: pg.Client;
  let dir: string;
  let schema: string;

  beforeEach(async () => {
    client = new pg.Client({ connectionString: url });
    await client.connect();
    schema = `test_migrate_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    await client.query(`CREATE SCHEMA "${schema}"`);
    dir = await mkdtemp(join(tmpdir(), "keeyl-migrate-"));
  });

  afterEach(async () => {
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await client.end();
    await rm(dir, { recursive: true, force: true });
  });

  const write = (name: string, sql: string) => writeFile(join(dir, name), sql);
  const tableExists = async (table: string) => {
    const { rows } = await client.query("SELECT to_regclass($1) AS t", [`"${schema}".${table}`]);
    return rows[0].t !== null;
  };

  it("applies pending files in order and only once", async () => {
    await write("0001_a.sql", "CREATE TABLE a (id int PRIMARY KEY);");
    await write("0002_b.sql", "CREATE TABLE b (a_id int REFERENCES a (id));");

    const first = await migrate({ client, dir, schema });
    expect(first.applied).toEqual(["0001_a.sql", "0002_b.sql"]);
    expect(await tableExists("b")).toBe(true);

    const second = await migrate({ client, dir, schema });
    expect(second.applied).toEqual([]);
  });

  it("rolls back a failing file and keeps earlier ones", async () => {
    await write("0001_ok.sql", "CREATE TABLE ok (id int);");
    await write("0002_bad.sql", "CREATE TABLE half (id int);\nSELECT * FROM no_such_table;");

    await expect(migrate({ client, dir, schema })).rejects.toThrow(MigrationError);
    expect(await tableExists("ok")).toBe(true);
    expect(await tableExists("half")).toBe(false);

    const { rows } = await client.query(`SELECT name FROM "${schema}"._migrations`);
    expect(rows.map((r) => r.name)).toEqual(["0001_ok.sql"]);
  });

  it("refuses to run when an applied file was edited", async () => {
    await write("0001_a.sql", "CREATE TABLE a (id int);");
    await migrate({ client, dir, schema });

    await write("0001_a.sql", "CREATE TABLE a (id bigint);");
    await expect(migrate({ client, dir, schema })).rejects.toThrow(/changed after it was applied/);
  });

  it("ignores CRLF line endings when comparing checksums", async () => {
    await write("0001_a.sql", "CREATE TABLE a (id int);\nCOMMENT ON TABLE a IS 'x';\n");
    await migrate({ client, dir, schema });

    await write("0001_a.sql", "CREATE TABLE a (id int);\r\nCOMMENT ON TABLE a IS 'x';\r\n");
    await expect(migrate({ client, dir, schema })).resolves.toEqual({ applied: [] });
  });

  it("runs files marked no-transaction outside a transaction", async () => {
    await write("0001_t.sql", "CREATE TABLE t (id int);");
    await write(
      "0002_idx.sql",
      "-- keeyl:no-transaction\nCREATE INDEX CONCURRENTLY t_id ON t (id);",
    );

    const result = await migrate({ client, dir, schema });
    expect(result.applied).toEqual(["0001_t.sql", "0002_idx.sql"]);
  });

  it("rejects duplicate numbers", async () => {
    await write("0001_a.sql", "SELECT 1;");
    await write("0001_b.sql", "SELECT 1;");
    await expect(migrate({ client, dir, schema })).rejects.toThrow(/more than one migration/);
  });
});
