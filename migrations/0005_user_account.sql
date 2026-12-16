-- V5 Buyer Account Center: user_addresses, coin_transactions & extended profile fields
PRAGMA defer_foreign_keys = ON;

ALTER TABLE users ADD COLUMN gender TEXT DEFAULT 'OTHER';
ALTER TABLE users ADD COLUMN birthday TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN latitude REAL;
ALTER TABLE users ADD COLUMN longitude REAL;

CREATE TABLE IF NOT EXISTS user_addresses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  province_id INTEGER NOT NULL REFERENCES provinces(id),
  district_id INTEGER NOT NULL REFERENCES districts(id),
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  street_detail TEXT NOT NULL,
  latitude REAL,
  longitude REAL,
  is_default INTEGER NOT NULL DEFAULT 0,
  label TEXT NOT NULL DEFAULT 'NHA_RIENG' CHECK (label IN ('NHA_RIENG', 'CO_QUAN')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_addresses_user_id ON user_addresses(user_id);

CREATE TABLE IF NOT EXISTS coin_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('CHECKIN', 'ORDER_REWARD', 'ORDER_SPEND', 'REFUND')),
  description TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_coin_tx_user_id ON coin_transactions(user_id);

PRAGMA defer_foreign_keys = OFF;
