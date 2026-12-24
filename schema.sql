CREATE TABLE IF NOT EXISTS declarations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participant TEXT NOT NULL UNIQUE,
  codename TEXT NOT NULL CHECK(length(codename) BETWEEN 1 AND 40),
  message TEXT NOT NULL DEFAULT '' CHECK(length(message)<=500),
  wish TEXT NOT NULL DEFAULT '' CHECK(length(wish)<=240),
  country TEXT NOT NULL DEFAULT '' CHECK(country IN ('','BE','NL','OTHER')),
  city TEXT NOT NULL DEFAULT '' CHECK(length(city)<=60),
  vote TEXT NOT NULL DEFAULT '' CHECK(vote IN ('','not-guilty','guilty','silent')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reactions (
  declaration_id INTEGER NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
  participant TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('knal','secret','wish')),
  PRIMARY KEY(declaration_id,participant)
);
CREATE INDEX IF NOT EXISTS declarations_recent ON declarations(updated_at DESC);
CREATE INDEX IF NOT EXISTS reactions_declaration ON reactions(declaration_id);
