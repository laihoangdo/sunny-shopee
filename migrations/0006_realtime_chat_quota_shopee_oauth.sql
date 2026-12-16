-- V6: Real-Time Chat Unread Counters + Shopee Open Platform OAuth & 2-Way Stock Sync

-- 1. Atomic Unread Counters on conversations
ALTER TABLE conversations ADD COLUMN user_unread_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE conversations ADD COLUMN vendor_unread_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE conversations ADD COLUMN admin_unread_count INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages(conversation_id, is_read);

-- 2. Shop Marketplace OAuth Connections (Shopee Open Platform API v2)
CREATE TABLE IF NOT EXISTS shop_marketplace_connections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  platform_code TEXT NOT NULL DEFAULT 'SHOPEE',
  external_shop_id TEXT NOT NULL,
  external_shop_name TEXT NOT NULL DEFAULT '',
  external_shop_url TEXT NOT NULL DEFAULT '',
  access_token TEXT NOT NULL DEFAULT '',
  refresh_token TEXT NOT NULL DEFAULT '',
  token_expires_at INTEGER NOT NULL DEFAULT 0,
  auto_sync_stock INTEGER NOT NULL DEFAULT 1,
  last_synced_at INTEGER,
  status TEXT NOT NULL DEFAULT 'CONNECTED',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_smc_shop_platform ON shop_marketplace_connections(shop_id, platform_code);
CREATE INDEX IF NOT EXISTS idx_smc_status ON shop_marketplace_connections(status);

-- 3. External Sync Mapping on products & product_variants
ALTER TABLE products ADD COLUMN external_platform TEXT;
ALTER TABLE products ADD COLUMN external_item_id TEXT;
ALTER TABLE products ADD COLUMN last_synced_at INTEGER;
ALTER TABLE products ADD COLUMN sync_status TEXT;

CREATE INDEX IF NOT EXISTS idx_products_ext_item ON products(shop_id, external_platform, external_item_id);

ALTER TABLE product_variants ADD COLUMN external_model_id TEXT;
ALTER TABLE product_variants ADD COLUMN last_synced_at INTEGER;

-- 4. Default Shopee Open API config (MOCK_DEMO mode ready out of the box)
UPDATE market_platforms
SET sync_mode = 'OFFICIAL_API',
    api_config_json = '{"SHOPEE_PARTNER_ID":"","SHOPEE_PARTNER_KEY":"","SHOPEE_ENV":"MOCK_DEMO"}'
WHERE code = 'SHOPEE';
