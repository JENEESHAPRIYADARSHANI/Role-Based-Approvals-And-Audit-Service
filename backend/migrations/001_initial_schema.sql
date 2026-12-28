-- Users and roles ---------------------------------------------------------
CREATE TABLE roles (
  id   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (name IN ('REQUESTER', 'APPROVER', 'ADMIN'))
);
INSERT INTO roles (name) VALUES ('REQUESTER'), ('APPROVER'), ('ADMIN');

CREATE TABLE users (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash TEXT NOT NULL,
  role_id       INTEGER NOT NULL REFERENCES roles (id)
);

-- Requests ----------------------------------------------------------------
CREATE TABLE requests (
  id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reference       TEXT GENERATED ALWAYS AS
                    ('REQ-' || lpad(id::text, GREATEST(6, length(id::text)), '0')) STORED UNIQUE,
  requester_id    INTEGER NOT NULL REFERENCES users (id),
  category        TEXT NOT NULL CHECK (category IN ('EXPENSE', 'ACCESS')),
  amount          NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  reason          TEXT NOT NULL CHECK (length(btrim(reason)) >= 10),
  state           TEXT NOT NULL DEFAULT 'PENDING_STAGE_1'
                    CHECK (state IN ('PENDING_STAGE_1', 'PENDING_STAGE_2', 'APPROVED', 'REJECTED')),
  current_stage   INTEGER NOT NULL DEFAULT 1,
  required_stages INTEGER NOT NULL CHECK (required_stages IN (1, 2)),
  version         INTEGER NOT NULL DEFAULT 1,   -- goes up by 1 on every state change
  submitted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (current_stage BETWEEN 1 AND required_stages),
  CHECK (state <> 'PENDING_STAGE_1' OR current_stage = 1),
  CHECK (state <> 'PENDING_STAGE_2' OR current_stage = 2),
  UNIQUE (id, requester_id)                     -- lets approval_decisions reference both columns
);
CREATE INDEX requests_requester_idx ON requests (requester_id);
CREATE INDEX requests_state_idx ON requests (state);

-- Decisions ---------------------------------------------------------------
CREATE TABLE approval_decisions (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id   INTEGER NOT NULL,
  requester_id INTEGER NOT NULL,
  approver_id  INTEGER NOT NULL REFERENCES users (id),
  stage        INTEGER NOT NULL CHECK (stage IN (1, 2)),
  decision     TEXT NOT NULL CHECK (decision IN ('APPROVE', 'REJECT')),
  reason       TEXT,
  decided_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (request_id, requester_id) REFERENCES requests (id, requester_id),
  CONSTRAINT no_self_approval       CHECK (approver_id <> requester_id),
  CONSTRAINT rejection_needs_reason CHECK (decision = 'APPROVE' OR length(btrim(coalesce(reason, ''))) >= 10),
  CONSTRAINT one_decision_per_stage UNIQUE (request_id, stage),
  CONSTRAINT distinct_approvers     UNIQUE (request_id, approver_id)
);

-- Audit -------------------------------------------------------------------
CREATE TABLE audit_events (
  id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id     INTEGER NOT NULL REFERENCES requests (id),
  actor_id       INTEGER NOT NULL REFERENCES users (id),
  actor_role     TEXT NOT NULL,                 -- the role at that moment; it can change later
  action         TEXT NOT NULL CHECK (action IN ('SUBMITTED', 'APPROVED', 'REJECTED')),
  previous_state TEXT,                          -- NULL only for SUBMITTED
  new_state      TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((action = 'SUBMITTED') = (previous_state IS NULL))
);
CREATE INDEX audit_events_request_idx ON audit_events (request_id);

-- Append-only: the database itself refuses UPDATE, DELETE and TRUNCATE.
CREATE FUNCTION block_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only: % is not allowed', TG_OP;
END;
$$;
CREATE TRIGGER audit_no_update_or_delete
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION block_audit_change();
CREATE TRIGGER audit_no_truncate
  BEFORE TRUNCATE ON audit_events
  FOR EACH STATEMENT EXECUTE FUNCTION block_audit_change();
