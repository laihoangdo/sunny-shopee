-- V4 Upgrade: Multi-Market Sync (Shopee, TikTok, Lazada) + GPS Hyper-Local "Near Me"
PRAGMA defer_foreign_keys = ON;

-- 1. Add GPS coordinates & full_address to wards, shops, local_services
ALTER TABLE wards ADD COLUMN latitude REAL DEFAULT 21.1408;
ALTER TABLE wards ADD COLUMN longitude REAL DEFAULT 105.8475;

ALTER TABLE shops ADD COLUMN latitude REAL DEFAULT 21.1408;
ALTER TABLE shops ADD COLUMN longitude REAL DEFAULT 105.8475;
ALTER TABLE shops ADD COLUMN full_address TEXT DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_shops_lat_lng ON shops(latitude, longitude);

ALTER TABLE local_services ADD COLUMN latitude REAL DEFAULT 21.1408;
ALTER TABLE local_services ADD COLUMN longitude REAL DEFAULT 105.8475;
ALTER TABLE local_services ADD COLUMN full_address TEXT DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_local_services_lat_lng ON local_services(latitude, longitude);

-- 2. Track multi-market sync source on products
ALTER TABLE products ADD COLUMN sync_source TEXT;
ALTER TABLE products ADD COLUMN sync_external_url TEXT;

-- 3. Market Platforms (Admin Toggle & Pro-Plan Monetization)
CREATE TABLE IF NOT EXISTS market_platforms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE CHECK (code IN ('SHOPEE', 'TIKTOK', 'LAZADA', 'ZALO_SHOP')),
  name TEXT NOT NULL,
  icon_url TEXT DEFAULT '',
  is_enabled INTEGER NOT NULL DEFAULT 1,
  requires_pro_plan INTEGER NOT NULL DEFAULT 0,
  sync_mode TEXT NOT NULL DEFAULT 'LINK_PARSER' CHECK (sync_mode IN ('LINK_PARSER', 'CSV_IMPORT', 'OFFICIAL_API')),
  api_config_json TEXT DEFAULT '{}',
  updated_at INTEGER NOT NULL
);

-- 4. Market Sync Logs
CREATE TABLE IF NOT EXISTS market_sync_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  platform_code TEXT NOT NULL,
  source_url TEXT DEFAULT '',
  imported_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('SUCCESS', 'FAILED')),
  error_message TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sync_logs_shop ON market_sync_logs(shop_id);
CREATE INDEX IF NOT EXISTS idx_sync_logs_platform ON market_sync_logs(platform_code);

PRAGMA defer_foreign_keys = OFF;
