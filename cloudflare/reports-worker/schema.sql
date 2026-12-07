CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY,type TEXT NOT NULL,lat REAL NOT NULL,lon REAL NOT NULL,description TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,upvotes INTEGER NOT NULL DEFAULT 0,downvotes INTEGER NOT NULL DEFAULT 0,source TEXT NOT NULL DEFAULT 'community',reporter_hash TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS reports_expiry_idx ON reports(expires_at);
CREATE INDEX IF NOT EXISTS reports_location_idx ON reports(lat,lon,expires_at);
CREATE INDEX IF NOT EXISTS reports_reporter_day_idx ON reports(reporter_hash,created_at);
CREATE TABLE IF NOT EXISTS report_votes (report_id TEXT NOT NULL,voter_hash TEXT NOT NULL,vote INTEGER NOT NULL CHECK(vote IN (-1,1)),created_at INTEGER NOT NULL,PRIMARY KEY(report_id,voter_hash),FOREIGN KEY(report_id) REFERENCES reports(id) ON DELETE CASCADE);

CREATE INDEX IF NOT EXISTS report_votes_voter_day_idx ON report_votes(voter_hash,created_at);
CREATE INDEX IF NOT EXISTS reports_type_recent_idx ON reports(type,created_at,expires_at,lat,lon);
