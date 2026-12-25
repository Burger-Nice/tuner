-- The NBA's own full game highlights on YouTube (src/highlights.js): one row per video, kept 30 days
CREATE TABLE highlights (
  id TEXT PRIMARY KEY, away TEXT NOT NULL, home TEXT NOT NULL, at INTEGER NOT NULL, seconds INTEGER NOT NULL, longer INTEGER NOT NULL DEFAULT 0 );
CREATE INDEX highlights_at ON highlights(at);
