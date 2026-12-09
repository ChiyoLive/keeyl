-- Runs once, when the data volume is first created.
-- `control` is created by POSTGRES_DB; tenant data lives in its own database
-- (see contributing/architecture.md).
CREATE DATABASE tenants;
