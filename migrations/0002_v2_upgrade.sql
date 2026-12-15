-- V2 Super Marketplace Migration (Cloudflare D1 / SQLite)
PRAGMA defer_foreign_keys = ON;

-- 1. Recreate users table with DRIVER, STAFF roles + loyalty & checkin fields
CREATE TABLE users_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'VENDOR', 'ADMIN', 'DRIVER', 'STAFF')),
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
INSERT INTO users_v2 (id, email, password_hash, full_name, phone, avatar_url, role, province_id, district_id, ward_id, address_detail, is_active, created_at)
SELECT id, email, password_hash, full_name, phone, avatar_url, role, province_id, district_id, ward_id, address_detail, is_active, created_at FROM users;
DROP TABLE users;
ALTER TABLE users_v2 RENAME TO users;
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_ward_id ON users(ward_id);

-- 2. Extend subscription_plans, shops, products
ALTER TABLE subscription_plans ADD COLUMN broadcast_credits_included INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN broadcast_credits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shops ADD COLUMN wallet_balance INTEGER NOT NULL DEFAULT 500000;
ALTER TABLE products ADD COLUMN barcode TEXT;
ALTER TABLE products ADD COLUMN group_buy_min_qty INTEGER DEFAULT 0;
ALTER TABLE products ADD COLUMN group_buy_price INTEGER;

-- 3. Recreate plan_transactions with BROADCAST_PACK, WALLET_TOPUP, PAID
CREATE TABLE plan_transactions_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('SUBSCRIPTION', 'BOOST_PACK', 'BANNER_AD', 'BROADCAST_PACK', 'WALLET_TOPUP')),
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
INSERT INTO plan_transactions_v2 (id, shop_id, tx_type, plan_id, boost_quantity, duration_days, amount, transfer_content, receipt_image_url, status, admin_note, created_at, approved_at)
SELECT id, shop_id, tx_type, plan_id, boost_quantity, duration_days, amount, transfer_content, receipt_image_url, status, admin_note, created_at, approved_at FROM plan_transactions;
DROP TABLE plan_transactions;
ALTER TABLE plan_transactions_v2 RENAME TO plan_transactions;
CREATE INDEX IF NOT EXISTS idx_plan_tx_shop_id ON plan_transactions(shop_id);
CREATE INDEX IF NOT EXISTS idx_plan_tx_status ON plan_transactions(status);

-- 4. Recreate orders with driver_id, delivery_method, pickup_slot, bus_info_json, CREDIT_BOOK, loyalty_points_used
CREATE TABLE orders_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_code TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  shop_id INTEGER NOT NULL REFERENCES shops(id),
  driver_id INTEGER REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PREPARING', 'WAITING_DRIVER', 'SHIPPING', 'COMPLETED', 'CANCELLED', 'DISPUTED')),
  delivery_method TEXT NOT NULL DEFAULT 'LOCAL_DRIVER' CHECK (delivery_method IN ('LOCAL_DRIVER', 'BUS_STATION', 'PICKUP')),
  pickup_slot TEXT,
  bus_info_json TEXT,
  payment_method TEXT NOT NULL DEFAULT 'COD' CHECK (payment_method IN ('COD', 'VIETQR', 'CREDIT_BOOK')),
  payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID', 'PAID')),
  subtotal INTEGER NOT NULL,
  shipping_fee INTEGER NOT NULL DEFAULT 0,
  shop_voucher_discount INTEGER NOT NULL DEFAULT 0,
  platform_voucher_discount INTEGER NOT NULL DEFAULT 0,
  loyalty_points_used INTEGER NOT NULL DEFAULT 0,
  total_amount INTEGER NOT NULL,
  receiver_name TEXT NOT NULL,
  receiver_phone TEXT NOT NULL,
  province_id INTEGER NOT NULL REFERENCES provinces(id),
  district_id INTEGER NOT NULL REFERENCES districts(id),
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  address_detail TEXT NOT NULL,
  note TEXT,
  dispute_reason TEXT,
  dispute_resolution TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
INSERT INTO orders_v2 (id, order_code, user_id, shop_id, status, payment_method, payment_status, subtotal, shipping_fee, shop_voucher_discount, platform_voucher_discount, total_amount, receiver_name, receiver_phone, province_id, district_id, ward_id, address_detail, note, dispute_reason, dispute_resolution, created_at, updated_at)
SELECT id, order_code, user_id, shop_id, status, payment_method, payment_status, subtotal, shipping_fee, shop_voucher_discount, platform_voucher_discount, total_amount, receiver_name, receiver_phone, province_id, district_id, ward_id, address_detail, note, dispute_reason, dispute_resolution, created_at, updated_at FROM orders;
DROP TABLE orders;
ALTER TABLE orders_v2 RENAME TO orders;
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_shop_id ON orders(shop_id);
CREATE INDEX IF NOT EXISTS idx_orders_driver_id ON orders(driver_id);
CREATE INDEX IF NOT EXISTS idx_orders_ward_id ON orders(ward_id);
CREATE INDEX IF NOT EXISTS idx_orders_district_id ON orders(district_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- 5. Recreate messages with VOICE, DRAFT_ORDER, DEBT_QR and DRIVER/STAFF roles
CREATE TABLE messages_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('USER', 'VENDOR', 'ADMIN', 'DRIVER', 'STAFF')),
  message_type TEXT NOT NULL DEFAULT 'TEXT' CHECK (message_type IN ('TEXT', 'IMAGE', 'VOICE', 'PRODUCT_CARD', 'ORDER_CARD', 'PLAN_CARD', 'DRAFT_ORDER', 'DEBT_QR')),
  content TEXT NOT NULL DEFAULT '',
  attachment_url TEXT,
  metadata_json TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
INSERT INTO messages_v2 (id, conversation_id, sender_id, sender_role, message_type, content, attachment_url, metadata_json, is_read, created_at)
SELECT id, conversation_id, sender_id, sender_role, message_type, content, attachment_url, metadata_json, is_read, created_at FROM messages;
DROP TABLE messages;
ALTER TABLE messages_v2 RENAME TO messages;
CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);

-- 6. New V2 Tables
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shop_id INTEGER REFERENCES shops(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'BROADCAST' CHECK (type IN ('BROADCAST', 'ORDER', 'LOYALTY', 'SYSTEM')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  image_url TEXT,
  link_url TEXT DEFAULT '/',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);

CREATE TABLE IF NOT EXISTS keyword_bids (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  keyword TEXT NOT NULL,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  ward_id INTEGER NOT NULL REFERENCES wards(id) ON DELETE CASCADE,
  bid_amount INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_keyword_bids_ward_kw ON keyword_bids(ward_id, keyword);
CREATE INDEX IF NOT EXISTS idx_keyword_bids_expires ON keyword_bids(expires_at);

CREATE TABLE IF NOT EXISTS wholesale_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_name TEXT NOT NULL,
  name TEXT NOT NULL,
  unit_label TEXT NOT NULL DEFAULT 'Thùng',
  min_qty INTEGER NOT NULL DEFAULT 5,
  wholesale_price INTEGER NOT NULL,
  retail_suggested_price INTEGER NOT NULL,
  commission_rate REAL NOT NULL DEFAULT 0.03,
  stock INTEGER NOT NULL DEFAULT 100,
  image_url TEXT,
  description TEXT DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS wholesale_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_code TEXT NOT NULL UNIQUE,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  wholesale_product_id INTEGER NOT NULL REFERENCES wholesale_products(id),
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  total_amount INTEGER NOT NULL,
  commission_amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'DELIVERED', 'CANCELLED')),
  note TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wholesale_orders_shop ON wholesale_orders(shop_id);

CREATE TABLE IF NOT EXISTS shop_staffs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  permissions_json TEXT NOT NULL DEFAULT '["ORDER","CHAT"]',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shop_staffs_shop ON shop_staffs(shop_id);

CREATE TABLE IF NOT EXISTS shop_credit_customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credit_limit INTEGER NOT NULL DEFAULT 2000000,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_credit_cust_shop ON shop_credit_customers(shop_id, customer_id);

CREATE TABLE IF NOT EXISTS debt_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('UNPAID', 'PAID')),
  due_date INTEGER,
  note TEXT DEFAULT '',
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_debt_shop_id ON debt_records(shop_id);
CREATE INDEX IF NOT EXISTS idx_debt_customer_id ON debt_records(customer_id);

CREATE TABLE IF NOT EXISTS group_buys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  hamlet_name TEXT NOT NULL DEFAULT 'Xóm 1',
  target_qty INTEGER NOT NULL DEFAULT 5,
  current_qty INTEGER NOT NULL DEFAULT 1,
  group_price INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'COMPLETED', 'EXPIRED')),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_group_buys_ward ON group_buys(ward_id);
CREATE INDEX IF NOT EXISTS idx_group_buys_status ON group_buys(status);

CREATE TABLE IF NOT EXISTS group_buy_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_buy_id INTEGER NOT NULL REFERENCES group_buys(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gb_part_group ON group_buy_participants(group_buy_id);

CREATE TABLE IF NOT EXISTS master_catalog (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  barcode TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id),
  image_url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  suggested_price INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS community_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shop_id INTEGER REFERENCES shops(id) ON DELETE SET NULL,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  province_id INTEGER NOT NULL REFERENCES provinces(id),
  district_id INTEGER NOT NULL REFERENCES districts(id),
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  post_type TEXT NOT NULL DEFAULT 'RAO_VAT' CHECK (post_type IN ('RAO_VAT', 'HANG_MOI_VE', 'TIM_DO')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT,
  status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (status IN ('APPROVED', 'HIDDEN')),
  likes_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_community_ward ON community_posts(ward_id);
CREATE INDEX IF NOT EXISTS idx_community_district ON community_posts(district_id);

CREATE TABLE IF NOT EXISTS shop_loyalty (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  orders_count INTEGER NOT NULL DEFAULT 0,
  total_spent INTEGER NOT NULL DEFAULT 0,
  reward_voucher_code TEXT,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shop_loyalty_pair ON shop_loyalty(shop_id, user_id);

PRAGMA defer_foreign_keys = OFF;
