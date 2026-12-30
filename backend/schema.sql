CREATE TABLE IF NOT EXISTS reviews (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL, scope TEXT NOT NULL, event TEXT NOT NULL,
 card TEXT NOT NULL, at INTEGER NOT NULL, score INTEGER NOT NULL, days REAL NOT NULL,
 UNIQUE(owner,scope,event)
);
CREATE INDEX IF NOT EXISTS timeline ON reviews(owner,scope,seq);

CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tickets (digest TEXT PRIMARY KEY, owner TEXT NOT NULL, challenge TEXT NOT NULL, expires INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS vocabulary (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL, scope TEXT NOT NULL, card TEXT NOT NULL, payload TEXT NOT NULL,
 UNIQUE(owner,scope,card)
);
CREATE INDEX IF NOT EXISTS vocabulary_feed ON vocabulary(owner,scope,seq);

CREATE TABLE IF NOT EXISTS intake (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL, label TEXT NOT NULL, input TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'queued', updated INTEGER NOT NULL DEFAULT (unixepoch()),
 cutoff INTEGER NOT NULL DEFAULT 1000, lease TEXT, note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS proposals (
 term TEXT PRIMARY KEY, job TEXT NOT NULL, payload TEXT NOT NULL,
 decision TEXT NOT NULL DEFAULT 'pending', updated INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS proposal_status ON proposals(decision,updated);

CREATE TABLE IF NOT EXISTS study_preferences (
  owner TEXT NOT NULL, scope TEXT NOT NULL,
  retention INTEGER NOT NULL, daily INTEGER NOT NULL, updated INTEGER NOT NULL,
  PRIMARY KEY(owner,scope)
);
