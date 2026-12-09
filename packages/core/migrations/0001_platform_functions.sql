-- Platform-wide helper functions for the control database.
-- See contributing/database-conventions.md.

-- Keeps updated_at current. Attach with:
--   CREATE TRIGGER set_updated_at BEFORE UPDATE ON <table>
--     FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END
$$;

-- Tables with history must never be truncated: TRUNCATE bypasses row triggers.
CREATE FUNCTION prevent_truncate() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'TRUNCATE is not allowed on %.% (it would bypass _history)',
    TG_TABLE_SCHEMA, TG_TABLE_NAME;
END
$$;

-- Generic history trigger. Writes the pre-change row of every UPDATE and DELETE
-- into <table>_history. Trigger arguments name columns whose values are redacted.
-- Contains no table or column names, so tables can change freely.
CREATE FUNCTION record_history() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  old_row jsonb := to_jsonb(OLD);
  new_row jsonb;
  keys text[];
  col text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    new_row := to_jsonb(NEW);
    SELECT coalesce(array_agg(k ORDER BY k), '{}')
      INTO keys
      FROM (
        SELECT jsonb_object_keys(old_row) AS k
        UNION
        SELECT jsonb_object_keys(new_row)
      ) AS all_keys
     WHERE k <> 'updated_at'
       AND (old_row -> k) IS DISTINCT FROM (new_row -> k);

    -- Nothing but updated_at changed: not worth a history row.
    IF cardinality(keys) = 0 THEN
      RETURN NULL;
    END IF;
  END IF;

  IF TG_NARGS > 0 THEN
    FOREACH col IN ARRAY TG_ARGV LOOP
      IF old_row ? col THEN
        old_row := jsonb_set(old_row, ARRAY[col], '"[redacted]"');
      END IF;
    END LOOP;
  END IF;

  EXECUTE format(
    'INSERT INTO %I.%I (op, data, changed_keys, changed_by, txid) VALUES ($1, $2, $3, $4, $5)',
    TG_TABLE_SCHEMA, TG_TABLE_NAME || '_history'
  )
  USING
    TG_OP,
    old_row,
    CASE WHEN TG_OP = 'UPDATE' THEN keys END,
    nullif(current_setting('app.actor_id', true), ''),
    pg_current_xact_id()::text::bigint;

  RETURN NULL;
END
$$;

-- Turns on history for a table: creates <table>_history with its indexes,
-- attaches the history trigger and forbids TRUNCATE. Call it in the same
-- migration that creates the table:
--   SELECT keeyl_enable_history('users', ARRAY['password_hash']);
CREATE FUNCTION keeyl_enable_history(target regclass, redacted text[] DEFAULT '{}')
RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  tbl_schema text;
  tbl_name text;
  hist text;
  trigger_args text;
BEGIN
  SELECT n.nspname, c.relname
    INTO tbl_schema, tbl_name
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
   WHERE c.oid = target;

  IF tbl_name LIKE '%\_history' THEN
    RAISE EXCEPTION 'table names must not end with _history: %', tbl_name;
  END IF;
  IF length(tbl_name) > 55 THEN
    RAISE EXCEPTION 'table name % is too long to add the _history suffix (max 55)', tbl_name;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
     WHERE attrelid = target AND attname = 'id' AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'table % must have an id column', tbl_name;
  END IF;

  hist := tbl_name || '_history';

  EXECUTE format(
    'CREATE TABLE %I.%I (
       id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
       op           text NOT NULL CHECK (op IN (''UPDATE'', ''DELETE'')),
       data         jsonb NOT NULL,
       changed_keys text[],
       changed_at   timestamptz NOT NULL DEFAULT now(),
       changed_by   text,
       txid         bigint NOT NULL
     )', tbl_schema, hist);

  EXECUTE format('CREATE INDEX ON %I.%I (changed_at)', tbl_schema, hist);
  EXECUTE format('CREATE INDEX ON %I.%I ((data ->> ''id''), id)', tbl_schema, hist);
  EXECUTE format('CREATE INDEX ON %I.%I (changed_at) WHERE op = ''DELETE''', tbl_schema, hist);
  EXECUTE format('CREATE INDEX ON %I.%I USING gin (changed_keys)', tbl_schema, hist);

  SELECT coalesce(string_agg(quote_literal(r), ', '), '')
    INTO trigger_args
    FROM unnest(redacted) AS r;

  EXECUTE format(
    'CREATE TRIGGER history AFTER UPDATE OR DELETE ON %I.%I
       FOR EACH ROW EXECUTE FUNCTION record_history(%s)',
    tbl_schema, tbl_name, trigger_args);

  EXECUTE format(
    'CREATE TRIGGER no_truncate BEFORE TRUNCATE ON %I.%I
       FOR EACH STATEMENT EXECUTE FUNCTION prevent_truncate()',
    tbl_schema, tbl_name);
END
$$;
