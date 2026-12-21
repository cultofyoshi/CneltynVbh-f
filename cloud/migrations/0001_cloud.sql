CREATE TABLE invites (
  digest TEXT PRIMARY KEY, expires INTEGER NOT NULL,
  probe TEXT CHECK(probe IN ('gemma','oss','llama'))
);
CREATE TABLE devices (
  id TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL, invitation TEXT UNIQUE NOT NULL,
  created INTEGER NOT NULL, revoked INTEGER DEFAULT 0 NOT NULL
);
CREATE TABLE attempts (bucket TEXT PRIMARY KEY, tries INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE jobs (
  device TEXT NOT NULL, request TEXT NOT NULL, kind TEXT NOT NULL, started INTEGER NOT NULL,
  reserved INTEGER NOT NULL, estimate REAL, state TEXT NOT NULL, model TEXT NOT NULL,
  PRIMARY KEY(device, request)
);
CREATE INDEX recent ON jobs(started);
CREATE INDEX own ON jobs(device,started);
CREATE INDEX active ON jobs(device, state);
