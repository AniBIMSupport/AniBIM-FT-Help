CREATE TABLE IF NOT EXISTS store_orders (
 id TEXT PRIMARY KEY, receipt TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL,
 access_hash TEXT NOT NULL, items_json TEXT NOT NULL, amount INTEGER NOT NULL,
 currency TEXT NOT NULL CHECK(currency='EUR'), policy_version TEXT NOT NULL, accepted_at INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('created','paid','revoked')),
 payment_id TEXT UNIQUE, paid_at INTEGER, revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS store_orders_created ON store_orders(created_at);
CREATE TABLE IF NOT EXISTS store_webhooks (
 event_id TEXT PRIMARY KEY, received_at INTEGER NOT NULL, kind TEXT NOT NULL
);
