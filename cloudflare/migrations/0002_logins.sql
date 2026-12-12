CREATE TABLE accounts (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT UNIQUE NOT NULL,
  verifier TEXT NOT NULL,
  active INTEGER NOT NULL CHECK (active IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE sessions (
  digest TEXT PRIMARY KEY NOT NULL,
  account TEXT NOT NULL REFERENCES accounts(id),
  revision INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE INDEX sessions_account ON sessions(account);
