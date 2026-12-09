import { fileURLToPath } from "node:url";
import { migrate } from "@keeyl/migrate";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Integration test for the _history machinery in migrations/0001.
// Runs the real control migrations into a throwaway schema.
const url = process.env.TEST_DATABASE_URL;
const dir = fileURLToPath(new URL("../migrations", import.meta.url));

describe.skipIf(!url)("control _history", () => {
  let client: pg.Client;
  const schema = `test_history_${Date.now()}`;

  beforeAll(async () => {
    client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query(`CREATE SCHEMA "${schema}"`);
    await migrate({ client, dir, schema });
    await client.query(`SET search_path TO "${schema}"`);
    await client.query(`
      CREATE TABLE accounts (
        id uuid PRIMARY KEY DEFAULT uuidv7(),
        email text NOT NULL,
        password_hash text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TRIGGER set_updated_at BEFORE UPDATE ON accounts
        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
      SELECT keeyl_enable_history('accounts', ARRAY['password_hash']);
    `);
  });

  afterAll(async () => {
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await client.end();
  });

  const history = async (id: string) =>
    (await client.query("SELECT * FROM accounts_history WHERE data->>'id' = $1 ORDER BY id", [id]))
      .rows;

  const insert = async () =>
    (
      await client.query(
        "INSERT INTO accounts (email, password_hash) VALUES ('a@example.com', 'h1') RETURNING id",
      )
    ).rows[0].id as string;

  it("does not record inserts", async () => {
    const id = await insert();
    expect(await history(id)).toEqual([]);
  });

  it("records the old row, changed keys and actor on update", async () => {
    const id = await insert();
    await client.query("BEGIN");
    await client.query("SET LOCAL app.actor_id = 'staff:42'");
    await client.query("UPDATE accounts SET email = 'b@example.com' WHERE id = $1", [id]);
    await client.query("COMMIT");

    const [row] = await history(id);
    expect(row.op).toBe("UPDATE");
    expect(row.data.email).toBe("a@example.com");
    expect(row.changed_keys).toEqual(["email"]);
    expect(row.changed_by).toBe("staff:42");
  });

  it("skips updates that change nothing but updated_at", async () => {
    const id = await insert();
    await client.query("UPDATE accounts SET email = email WHERE id = $1", [id]);
    expect(await history(id)).toEqual([]);
  });

  it("redacts sensitive columns but still lists them as changed", async () => {
    const id = await insert();
    await client.query("UPDATE accounts SET password_hash = 'h2' WHERE id = $1", [id]);

    const [row] = await history(id);
    expect(row.data.password_hash).toBe("[redacted]");
    expect(row.changed_keys).toEqual(["password_hash"]);
  });

  it("records deletes with the full (redacted) row", async () => {
    const id = await insert();
    await client.query("DELETE FROM accounts WHERE id = $1", [id]);

    const [row] = await history(id);
    expect(row.op).toBe("DELETE");
    expect(row.changed_keys).toBeNull();
    expect(row.data.email).toBe("a@example.com");
    expect(row.data.password_hash).toBe("[redacted]");
    expect(row.changed_by).toBeNull();
  });

  it("forbids TRUNCATE", async () => {
    await expect(client.query("TRUNCATE accounts")).rejects.toThrow(/TRUNCATE is not allowed/);
  });

  it("rejects tables whose names end with _history", async () => {
    await client.query("CREATE TABLE bad_history (id int PRIMARY KEY)");
    await expect(client.query("SELECT keeyl_enable_history('bad_history')")).rejects.toThrow(
      /must not end with _history/,
    );
  });
});
