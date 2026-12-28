-- Creates the app's user and database in a locally installed PostgreSQL (no Docker).
-- Run it once as the postgres admin user:
--   "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -p 5432 -f scripts/local-db.sql
-- CREATEDB is needed because the tests create their own approvals_test database.

SELECT 'CREATE ROLE approvals LOGIN CREATEDB PASSWORD ''approvals_local'''
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'approvals') \gexec

SELECT 'CREATE DATABASE approvals OWNER approvals'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'approvals') \gexec
