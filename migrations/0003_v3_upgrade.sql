-- V3 Growth & Operations Migration: Regional Partners (SUB_ADMIN), QR Poster Tracking, Local Services, Anti-Leakage & Legal
PRAGMA defer_foreign_keys = ON;

-- 1. Recreate users with SUB_ADMIN role
CREATE TABLE users_v3 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'VENDOR', 'ADMIN', 'DRIVER', 'STAFF', 'SUB_ADMIN')),
  province_id INTEGER REFERENCES provinces(id),
  district_id INTEGER REFERENCES districts(id),
  ward_id INTEGER REFERENCES wards(id),
  address_detail TEXT,
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  checkin_streak INTEGER NOT NULL DEFAULT 0,
  last_checkin_at INTEGER,
  driver_status TEXT NOT NULL DEFAULT 'NONE' CHECK (driver_status IN ('NONE', 'PENDING', 'APPROVED')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
INSERT INTO users_v3 SELECT * FROM users;
DROP TABLE users;
ALTER TABLE users_v3 RENAME TO users;
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_ward_id ON users(ward_id);

-- 2. Extend shops with partner_id, QR poster metrics & legal commitment timestamp
ALTER TABLE shops ADD COLUMN partner_id INTEGER;
ALTER TABLE shops ADD COLUMN qr_scans_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN qr_orders_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN legal_accepted_at INTEGER;

-- 3. Extend orders with referral_source (e.g. 'qr_store')
ALTER TABLE orders ADD COLUMN referral_source TEXT;

-- 4. Recreate plan_transactions to support SERVICE_PRO (99k/month) & service_id
CREATE TABLE plan_transactions_v3 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER REFERENCES shops(id) ON DELETE CASCADE,
  service_id INTEGER,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('SUBSCRIPTION', 'BOOST_PACK', 'BANNER_AD', 'BROADCAST_PACK', 'WALLET_TOPUP', 'SERVICE_PRO')),
  plan_id INTEGER REFERENCES subscription_plans(id),
  boost_quantity INTEGER NOT NULL DEFAULT 0,
  broadcast_quantity INTEGER NOT NULL DEFAULT 0,
  duration_days INTEGER NOT NULL DEFAULT 30,
  amount INTEGER NOT NULL,
  transfer_content TEXT NOT NULL,
  receipt_image_url TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'PAID', 'REJECTED')),
  admin_note TEXT,
  created_at INTEGER NOT NULL,
  approved_at INTEGER
);
INSERT INTO plan_transactions_v3 (id, shop_id, tx_type, plan_id, boost_quantity, broadcast_quantity, duration_days, amount, transfer_content, receipt_image_url, status, admin_note, created_at, approved_at)
SELECT id, shop_id, tx_type, plan_id, boost_quantity, broadcast_quantity, duration_days, amount, transfer_content, receipt_image_url, status, admin_note, created_at, approved_at FROM plan_transactions;
DROP TABLE plan_transactions;
ALTER TABLE plan_transactions_v3 RENAME TO plan_transactions;
CREATE INDEX IF NOT EXISTS idx_plan_tx_shop_id ON plan_transactions(shop_id);
CREATE INDEX IF NOT EXISTS idx_plan_tx_status ON plan_transactions(status);

-- 5. Regional Partners (Trưởng Trạm Xã / Giám Đốc Vùng Huyện)
CREATE TABLE IF NOT EXISTS regional_partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  province_id INTEGER NOT NULL REFERENCES provinces(id),
  district_id INTEGER REFERENCES districts(id),
  ward_id INTEGER REFERENCES wards(id),
  commission_rate REAL NOT NULL DEFAULT 0.4,
  wallet_balance INTEGER NOT NULL DEFAULT 0,
  bank_info TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOCKED')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_regional_partners_district ON regional_partners(district_id);
CREATE INDEX IF NOT EXISTS idx_regional_partners_ward ON regional_partners(ward_id);

-- 6. Partner Commissions
CREATE TABLE IF NOT EXISTS partner_commissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL REFERENCES regional_partners(id) ON DELETE CASCADE,
  shop_id INTEGER REFERENCES shops(id) ON DELETE SET NULL,
  transaction_id INTEGER NOT NULL REFERENCES plan_transactions(id) ON DELETE CASCADE,
  gross_amount INTEGER NOT NULL,
  commission_amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'SETTLED' CHECK (status IN ('PENDING', 'SETTLED')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_partner_commissions_partner ON partner_commissions(partner_id);

-- 7. Partner Payouts
CREATE TABLE IF NOT EXISTS partner_payouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL REFERENCES regional_partners(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  bank_info TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED', 'PAID', 'REJECTED')),
  proof_image TEXT,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_partner_payouts_partner ON partner_payouts(partner_id);

-- 8. Local Services ("Gọi Thợ Xã")
CREATE TABLE IF NOT EXISTS local_services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  province_id INTEGER NOT NULL REFERENCES provinces(id),
  district_id INTEGER NOT NULL REFERENCES districts(id),
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  category TEXT NOT NULL CHECK (category IN ('SUA_DIEN_NUOC', 'DIEN_LANH', 'XE_TAI_CHO_HANG', 'NAU_CO', 'HUT_HAM_CAU', 'SUA_XE', 'KHAC')),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_from INTEGER NOT NULL DEFAULT 100000,
  phone TEXT NOT NULL,
  images_json TEXT NOT NULL DEFAULT '[]',
  is_verified_pro INTEGER NOT NULL DEFAULT 0,
  plan_expires_at INTEGER,
  rating REAL NOT NULL DEFAULT 5.0,
  call_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'HIDDEN')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_local_services_ward ON local_services(ward_id);
CREATE INDEX IF NOT EXISTS idx_local_services_district ON local_services(district_id);
CREATE INDEX IF NOT EXISTS idx_local_services_pro ON local_services(is_verified_pro);

PRAGMA defer_foreign_keys = OFF;
