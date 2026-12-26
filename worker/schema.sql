CREATE TABLE IF NOT EXISTS links (
  code TEXT PRIMARY KEY NOT NULL COLLATE NOCASE,
  long_url TEXT NOT NULL CHECK(length(long_url) BETWEEN 1 AND 2000),
  clicks INTEGER NOT NULL DEFAULT 0 CHECK(clicks >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_clicked_at TEXT
);
