import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { hashPassword } from '../lib/crypto';
import { calculateBaseSeoScore } from '../lib/seo';

function esc(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  return `'${String(val).replace(/'/g, "''")}'`;
}

async function generateSeedSql() {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const passHash = await hashPassword('123456', '0123456789abcdef0123456789abcdef');

  const lines: string[] = [
    '-- Seed data V2 for Chợ Xã Hyper-Local Super Marketplace',
    'PRAGMA foreign_keys = OFF;',
    'DELETE FROM shop_marketplace_connections;',
    'DELETE FROM coin_transactions;',
    'DELETE FROM user_addresses;',
    'DELETE FROM market_sync_logs;',
    'DELETE FROM market_platforms;',
    'DELETE FROM local_services;',
    'DELETE FROM partner_payouts;',
    'DELETE FROM partner_commissions;',
    'DELETE FROM regional_partners;',
    'DELETE FROM shop_loyalty;',
    'DELETE FROM community_posts;',
    'DELETE FROM master_catalog;',
    'DELETE FROM group_buy_participants;',
    'DELETE FROM group_buys;',
    'DELETE FROM debt_records;',
    'DELETE FROM shop_credit_customers;',
    'DELETE FROM shop_staffs;',
    'DELETE FROM wholesale_orders;',
    'DELETE FROM wholesale_products;',
    'DELETE FROM keyword_bids;',
    'DELETE FROM notifications;',
    'DELETE FROM messages;',
    'DELETE FROM conversations;',
    'DELETE FROM reviews;',
    'DELETE FROM order_items;',
    'DELETE FROM orders;',
    'DELETE FROM cart_items;',
    'DELETE FROM carts;',
    'DELETE FROM vouchers;',
    'DELETE FROM product_variants;',
    'DELETE FROM products;',
    'DELETE FROM categories;',
    'DELETE FROM banners;',
    'DELETE FROM plan_transactions;',
    'DELETE FROM shops;',
    'DELETE FROM subscription_plans;',
    'DELETE FROM users;',
    'DELETE FROM wards;',
    'DELETE FROM districts;',
    'DELETE FROM provinces;',
    'PRAGMA foreign_keys = ON;',
    '',
  ];

  // 1. Provinces
  const provinces = [
    { id: 1, code: 'HN', name: 'Thành phố Hà Nội' },
    { id: 2, code: 'HCM', name: 'Thành phố Hồ Chí Minh' },
    { id: 3, code: 'NA', name: 'Tỉnh Nghệ An' },
  ];
  for (const p of provinces) {
    lines.push(`INSERT INTO provinces (id, code, name) VALUES (${p.id}, ${esc(p.code)}, ${esc(p.name)});`);
  }

  // 2. Districts
  const districts = [
    { id: 1, provinceId: 1, code: 'HN-DA', name: 'Huyện Đông Anh' },
    { id: 2, provinceId: 1, code: 'HN-GL', name: 'Huyện Gia Lâm' },
    { id: 3, provinceId: 2, code: 'HCM-CC', name: 'Huyện Củ Chi' },
    { id: 4, provinceId: 3, code: 'NA-DL', name: 'Huyện Đô Lương' },
  ];
  for (const d of districts) {
    lines.push(
      `INSERT INTO districts (id, province_id, code, name) VALUES (${d.id}, ${d.provinceId}, ${esc(d.code)}, ${esc(d.name)});`
    );
  }

  // 3. Wards (with default center GPS coordinates for fallback)
  const wards = [
    { id: 1, districtId: 1, code: 'HN-DA-UH', name: 'Xã Uy Nỗ', lat: 21.1408, lng: 105.8475 },
    { id: 2, districtId: 1, code: 'HN-DA-CL', name: 'Xã Cổ Loa', lat: 21.1132, lng: 105.8731 },
    { id: 3, districtId: 1, code: 'HN-DA-TT', name: 'Thị trấn Đông Anh', lat: 21.1376, lng: 105.8519 },
    { id: 4, districtId: 2, code: 'HN-GL-TQ', name: 'Thị trấn Trâu Quỳ', lat: 21.0195, lng: 105.9369 },
    { id: 5, districtId: 2, code: 'HN-GL-BT', name: 'Xã Bát Tràng', lat: 20.9776, lng: 105.9135 },
    { id: 6, districtId: 3, code: 'HCM-CC-TT', name: 'Thị trấn Củ Chi', lat: 10.9736, lng: 106.4932 },
    { id: 7, districtId: 3, code: 'HCM-CC-TAH', name: 'Xã Tân An Hội', lat: 10.9612, lng: 106.4841 },
    { id: 8, districtId: 4, code: 'NA-DL-TT', name: 'Thị trấn Đô Lương', lat: 18.8965, lng: 105.3018 },
    { id: 9, districtId: 4, code: 'NA-DL-YS', name: 'Xã Yên Sơn', lat: 18.9022, lng: 105.3185 },
  ];
  for (const w of wards) {
    lines.push(
      `INSERT INTO wards (id, district_id, code, name, latitude, longitude) VALUES (${w.id}, ${w.districtId}, ${esc(w.code)}, ${esc(w.name)}, ${w.lat}, ${w.lng});`
    );
  }

  // 4. Users (all password = 123456)
  const users = [
    { id: 1, email: 'admin@san.vn', fullName: 'Quản Trị Viên Sàn Chợ Xã', phone: '0988886666', role: 'ADMIN', p: 1, d: 1, w: 1, addr: 'Số 1 Đường Cao Lỗ, Đông Anh', pts: 0, driver: 'NONE' },
    { id: 2, email: 'daily1@san.vn', fullName: 'Nguyễn Thị Hạnh (Tạp Hóa Hạnh Phúc)', phone: '0912345678', role: 'VENDOR', p: 1, d: 1, w: 1, addr: 'Thôn Phúc Lộc, Xã Uy Nỗ', pts: 0, driver: 'NONE' },
    { id: 3, email: 'daily2@san.vn', fullName: 'Trần Văn Minh (Siêu Thị Mini Cổ Loa)', phone: '0977654321', role: 'VENDOR', p: 1, d: 1, w: 2, addr: 'Chợ Sa, Xã Cổ Loa', pts: 0, driver: 'NONE' },
    { id: 4, email: 'user1@san.vn', fullName: 'Lê Minh Tuấn', phone: '0909112233', role: 'USER', p: 1, d: 1, w: 1, addr: 'Xóm 3, Thôn Đản Dị, Xã Uy Nỗ', pts: 5000, driver: 'NONE' },
    { id: 5, email: 'shipper1@san.vn', fullName: 'Phạm Văn Hùng (Shipper Xã Uy Nỗ)', phone: '0966554433', role: 'DRIVER', p: 1, d: 1, w: 1, addr: 'Đội Xe Ôm Công Nghệ Xã Uy Nỗ', pts: 0, driver: 'APPROVED' },
    { id: 6, email: 'nhanvien1@san.vn', fullName: 'Hoàng Thị Mai (Thu Ngân Tạp Hóa Hạnh Phúc)', phone: '0933221100', role: 'STAFF', p: 1, d: 1, w: 1, addr: 'Thôn Phúc Lộc, Xã Uy Nỗ', pts: 0, driver: 'NONE' },
    { id: 7, email: 'truongtram@san.vn', fullName: 'Nguyễn Quốc Bảo (Trưởng Trạm Huyện Đông Anh)', phone: '0989123456', role: 'SUB_ADMIN', p: 1, d: 1, w: 1, addr: 'Thị trấn Đông Anh, Huyện Đông Anh', pts: 0, driver: 'NONE' },
  ];
  for (const u of users) {
    lines.push(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, province_id, district_id, ward_id, address_detail, loyalty_points, checkin_streak, driver_status, is_active, created_at) VALUES (${u.id}, ${esc(u.email)}, ${esc(passHash)}, ${esc(u.fullName)}, ${esc(u.phone)}, ${esc(u.role)}, ${u.p}, ${u.d}, ${u.w}, ${esc(u.addr)}, ${u.pts}, 2, ${esc(u.driver)}, 1, ${now - 30 * day});`
    );
  }

  // 5. Subscription Plans
  const plans = [
    { id: 1, code: 'FREE', name: 'Gói Cơ Bản (Miễn phí)', description: 'Tối đa 10 sản phẩm, hiển thị mặc định tại Xã/Phường.', price: 0, maxProducts: 10, boostCredits: 0, broadcastCredits: 0, tier: 0, autoPin: 0, banner: 0, flash: 0, badge: null },
    { id: 2, code: 'PRO', name: 'Gói Tạp Hóa Pro', description: 'Tối đa 100 sản phẩm, tặng 10 lượt Đẩy Top, 5 lượt Broadcast toàn Xã, hỗ trợ 3 nhân viên & huy hiệu "Đại lý Uy tín".', price: 199000, maxProducts: 100, boostCredits: 10, broadcastCredits: 5, tier: 1, autoPin: 0, banner: 0, flash: 0, badge: 'Đại lý Uy tín' },
    { id: 3, code: 'EXCLUSIVE', name: 'Gói Độc Quyền Xã/Huyện', description: 'Không giới hạn sản phẩm, tự động ghim Top 1-3, tặng 30 lượt Đẩy Top, 20 lượt Broadcast, banner trang chủ & Flash Sale miễn phí.', price: 499000, maxProducts: -1, boostCredits: 30, broadcastCredits: 20, tier: 2, autoPin: 1, banner: 1, flash: 1, badge: 'Độc Quyền Xã' },
  ];
  for (const pl of plans) {
    lines.push(
      `INSERT INTO subscription_plans (id, code, name, description, price_monthly, max_products, boost_credits_included, broadcast_credits_included, tier_level, auto_pin_top, includes_home_banner, free_flash_sale, badge_text, is_active, created_at) VALUES (${pl.id}, ${esc(pl.code)}, ${esc(pl.name)}, ${esc(pl.description)}, ${pl.price}, ${pl.maxProducts}, ${pl.boostCredits}, ${pl.broadcastCredits}, ${pl.tier}, ${pl.autoPin}, ${pl.banner}, ${pl.flash}, ${esc(pl.badge)}, 1, ${now - 30 * day});`
    );
  }

  // 6. Shops (with GPS coordinates + full_address)
  lines.push(
    `INSERT INTO shops (id, owner_id, name, slug, description, phone, logo_url, province_id, district_id, ward_id, address_detail, plan_id, plan_expires_at, max_products, boost_credits, broadcast_credits, wallet_balance, package_tier, is_pinned, badge_text, shipping_fee_ward, shipping_fee_district, response_rate, rating_avg, kyc_status, bank_id, bank_account, bank_account_name, partner_id, qr_scans_count, qr_orders_count, legal_accepted_at, latitude, longitude, full_address, created_at) VALUES (1, 2, 'Tạp Hóa Hạnh Phúc - Uy Nỗ', 'tap-hoa-hanh-phuc-uy-no', 'Chuyên gạo ngon, nước mắm, sữa tươi, đồ gia dụng thiết yếu giao nhanh 15 phút trong xã Uy Nỗ & Đông Anh.', '0912345678', 'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=200&q=80', 1, 1, 1, 'Số 28 Thôn Phúc Lộc, Xã Uy Nỗ', 2, ${now + 25 * day}, 100, 12, 6, 850000, 1, 0, 'Đại lý Uy tín', 8000, 15000, 99, 4.9, 'APPROVED', 'MB', '0912345678', 'NGUYEN THI HANH', 1, 48, 12, ${now - 20 * day}, 21.1421, 105.8492, 'Số 28 Thôn Phúc Lộc, Xã Uy Nỗ, Huyện Đông Anh, Hà Nội', ${now - 20 * day});`
  );
  lines.push(
    `INSERT INTO shops (id, owner_id, name, slug, description, phone, logo_url, province_id, district_id, ward_id, address_detail, plan_id, plan_expires_at, max_products, boost_credits, broadcast_credits, wallet_balance, package_tier, is_pinned, badge_text, shipping_fee_ward, shipping_fee_district, response_rate, rating_avg, kyc_status, bank_id, bank_account, bank_account_name, partner_id, qr_scans_count, qr_orders_count, legal_accepted_at, latitude, longitude, full_address, created_at) VALUES (2, 3, 'Siêu Thị Mini Cổ Loa Mart', 'sieu-thi-mini-co-loa-mart', 'Đại lý phân phối bia nước ngọt, đồ ăn vặt, hóa mỹ phẩm giá sỉ tận nhà tại Cổ Loa & toàn Huyện Đông Anh.', '0977654321', 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?w=200&q=80', 1, 1, 2, 'Cổng Chợ Sa, Xã Cổ Loa', 3, ${now + 28 * day}, -1, 25, 18, 1200000, 2, 1, 'Độc Quyền Xã', 10000, 18000, 97, 4.8, 'APPROVED', 'VCB', '0977654321', 'TRAN VAN MINH', 1, 74, 19, ${now - 18 * day}, 21.1148, 105.8715, 'Cổng Chợ Sa, Xã Cổ Loa, Huyện Đông Anh, Hà Nội', ${now - 18 * day});`
  );

  // Shop Staff (nhanvien1@san.vn works for Shop 1)
  lines.push(
    `INSERT INTO shop_staffs (id, shop_id, user_id, permissions_json, created_at) VALUES (1, 1, 6, '["ORDER","CHAT"]', ${now - 10 * day});`
  );

  // 7. Plan Transactions
  lines.push(
    `INSERT INTO plan_transactions (id, shop_id, tx_type, plan_id, boost_quantity, broadcast_quantity, duration_days, amount, transfer_content, status, admin_note, created_at, approved_at) VALUES (1, 1, 'SUBSCRIPTION', 2, 10, 5, 30, 199000, 'NAPGOI_1_1', 'PAID', 'Tự động duyệt qua SePay Webhook', ${now - 10 * day}, ${now - 10 * day});`
  );
  lines.push(
    `INSERT INTO plan_transactions (id, shop_id, tx_type, plan_id, boost_quantity, broadcast_quantity, duration_days, amount, transfer_content, status, admin_note, created_at, approved_at) VALUES (2, 2, 'SUBSCRIPTION', 3, 30, 20, 30, 499000, 'NAPGOI_2_2', 'PAID', 'Gói Độc Quyền Xã Cổ Loa', ${now - 5 * day}, ${now - 5 * day});`
  );
  lines.push(
    `INSERT INTO plan_transactions (id, shop_id, tx_type, plan_id, boost_quantity, broadcast_quantity, duration_days, amount, transfer_content, status, admin_note, created_at) VALUES (3, 1, 'BOOST_PACK', NULL, 10, 0, 30, 99000, 'NAPGOI_1_3', 'PENDING', NULL, ${now - 2 * 3600 * 1000});`
  );

  // 8. Categories
  const categories = [
    { id: 1, name: 'Gạo & Lương Thực', slug: 'gao-luong-thuc', icon: 'Wheat', sort: 1 },
    { id: 2, name: 'Dầu Ăn & Gia Vị', slug: 'dau-an-gia-vi', icon: 'Flame', sort: 2 },
    { id: 3, name: 'Sữa & Đồ Uống', slug: 'sua-do-uong', icon: 'Milk', sort: 3 },
    { id: 4, name: 'Bánh Kẹo & Ăn Vặt', slug: 'banh-keo-an-vat', icon: 'Cookie', sort: 4 },
    { id: 5, name: 'Hóa Mỹ Phẩm', slug: 'hoa-my-pham', icon: 'Sparkles', sort: 5 },
    { id: 6, name: 'Đồ Gia Dụng', slug: 'do-gia-dung', icon: 'Home', sort: 6 },
    { id: 7, name: 'Mẹ & Bé', slug: 'me-va-be', icon: 'Baby', sort: 7 },
    { id: 8, name: 'Nông Sản Tươi', slug: 'nong-san-tuoi', icon: 'Apple', sort: 8 },
  ];
  for (const c of categories) {
    lines.push(
      `INSERT INTO categories (id, name, slug, icon, sort_order, is_active) VALUES (${c.id}, ${esc(c.name)}, ${esc(c.slug)}, ${esc(c.icon)}, ${c.sort}, 1);`
    );
  }

  // 9. Banners
  lines.push(
    `INSERT INTO banners (id, shop_id, title, subtitle, image_url, link_url, province_id, district_id, ward_id, status, sort_order, starts_at, ends_at, created_at) VALUES (1, NULL, 'CHỢ XÃ V2 — MUA CHUNG XÓM GIÁ SỈ & FREESHIP', 'Điểm danh nhận Xu mỗi ngày, Giao hỏa tốc 15 phút hoặc Ghé tiệm lấy 0đ ship!', 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=1200&q=80', '/', 1, 1, NULL, 'ACTIVE', 1, ${now - 5 * day}, ${now + 30 * day}, ${now - 5 * day});`
  );
  lines.push(
    `INSERT INTO banners (id, shop_id, title, subtitle, image_url, link_url, province_id, district_id, ward_id, status, sort_order, starts_at, ends_at, created_at) VALUES (2, 2, 'SIÊU THỊ MINI CỔ LOA — SALE ĐỘC QUYỀN', 'Thùng sữa TH True Milk & Nước ngọt giá sỉ rẻ hơn siêu thị lớn', 'https://images.unsplash.com/photo-1583258292688-d0213dc5a3a8?w=1200&q=80', '/shop/2', 1, 1, 2, 'ACTIVE', 2, ${now - 3 * day}, ${now + 25 * day}, ${now - 3 * day});`
  );

  // 10. Products (with barcode + group buy pricing)
  const productSeeds = [
    { id: 1, shopId: 1, catId: 1, wardId: 1, barcode: '8936079120012', gbMin: 5, gbPrice: 155000, name: 'Gạo ST25 Ông Cua Chính Hãng Túi 5kg - Hạt Dài Thơm Dẻo', slug: 'gao-st25-ong-cua-5kg', desc: 'Gạo ST25 lúa tôm chính hãng Sóc Trăng, hạt trắng trong, cơm dẻo ngọt.', img: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80', price: 185000, orig: 215000, stock: 80, sales: 245, flash: 1, flashPrice: 169000, pinned: 0, boost: 2, tier: 1, variants: [{ name: 'Túi 5kg', sku: 'ST25-5KG', price: 185000, stock: 50 }, { name: 'Bao 10kg', sku: 'ST25-10KG', price: 355000, stock: 30 }] },
    { id: 2, shopId: 2, catId: 3, wardId: 2, barcode: '8935217400018', gbMin: 3, gbPrice: 329000, name: 'Thùng 48 Hộp Sữa Tươi Tiệt Trùng TH True Milk Ít Đường 180ml', slug: 'thung-sua-th-true-milk-180ml', desc: 'Date mới nhất tháng này, 100% sữa tươi sạch trang trại TH.', img: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=600&q=80', price: 365000, orig: 410000, stock: 45, sales: 318, flash: 1, flashPrice: 345000, pinned: 1, boost: 1, tier: 2, variants: [{ name: 'Ít đường - Thùng 48 hộp', sku: 'TH-IT-48', price: 365000, stock: 25 }, { name: 'Không đường - Thùng 48 hộp', sku: 'TH-KD-48', price: 365000, stock: 20 }] },
    { id: 3, shopId: 1, catId: 2, wardId: 1, barcode: '8936017360015', gbMin: 0, gbPrice: null, name: 'Nước Mắm Nam Ngư Nhãn Vàng Chai 900ml - Đậm Đà Chuẩn Vị', slug: 'nuoc-mam-nam-ngu-900ml', desc: 'Nước mắm cốt cá cơm thơm ngon, phù hợp chấm sống và kho nấu.', img: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600&q=80', price: 54000, orig: 62000, stock: 120, sales: 189, flash: 1, flashPrice: 48000, pinned: 0, boost: 1, tier: 1, variants: [{ name: 'Chai 900ml', sku: 'NN-900', price: 54000, stock: 80 }] },
    { id: 4, shopId: 1, catId: 2, wardId: 1, barcode: '8934988010011', gbMin: 4, gbPrice: 105000, name: 'Dầu Ăn Thực Vật Neptune Light Can 2 Lít - Tốt Cho Tim Mạch', slug: 'dau-an-neptune-light-2l', desc: 'Công thức Healthy GP giảm hấp thụ cholesterol.', img: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=600&q=80', price: 118000, orig: 132000, stock: 60, sales: 134, flash: 0, flashPrice: null, pinned: 0, boost: 0, tier: 1, variants: [{ name: 'Can 2 Lít', sku: 'NEP-2L', price: 118000, stock: 60 }] },
    { id: 5, shopId: 2, catId: 5, wardId: 2, barcode: '8934868151111', gbMin: 3, gbPrice: 155000, name: 'Nước Giặt OMO Matic Cửa Trên Túi 3.6kg - Bền Đẹp Thơm Lâu', slug: 'nuoc-giat-omo-matic-3-6kg', desc: 'Đánh bay vết bẩn cứng đầu ngay trong 1 lần giặt.', img: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?w=600&q=80', price: 179000, orig: 210000, stock: 55, sales: 210, flash: 1, flashPrice: 159000, pinned: 1, boost: 0, tier: 2, variants: [{ name: 'Cửa trên 3.6kg', sku: 'OMO-CT-36', price: 179000, stock: 55 }] },
    { id: 6, shopId: 2, catId: 3, wardId: 2, barcode: '8934588012112', gbMin: 5, gbPrice: 179000, name: 'Thùng 24 Lon Coca-Cola Vị Nguyên Bản 320ml - Tặng 2 Lon', slug: 'thung-24-lon-coca-cola-320ml', desc: 'Hàng chính hãng date xa, ướp lạnh miễn phí.', img: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&q=80', price: 198000, orig: 225000, stock: 90, sales: 276, flash: 0, flashPrice: null, pinned: 1, boost: 0, tier: 2, variants: [{ name: 'Thùng 24 lon', sku: 'COCA-24', price: 198000, stock: 90 }] },
    { id: 7, shopId: 1, catId: 4, wardId: 1, barcode: '8934563138165', gbMin: 5, gbPrice: 108000, name: 'Thùng 30 Gói Mì Hảo Hảo Tôm Chua Cay 75g - Chính Hãng Acecook', slug: 'thung-30-goi-mi-hao-hao-tom-chua-cay', desc: 'Hương vị quốc dân, sợi mì dai ngon.', img: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=600&q=80', price: 122000, orig: 138000, stock: 150, sales: 412, flash: 1, flashPrice: 112000, pinned: 0, boost: 1, tier: 1, variants: [{ name: 'Thùng 30 gói', sku: 'HH-TCC-30', price: 122000, stock: 150 }] },
    { id: 8, shopId: 1, catId: 8, wardId: 1, barcode: null, gbMin: 5, gbPrice: 82000, name: 'Trứng Gà Ta Thả Vườn Đông Anh Vỉ 30 Quả - Tươi Mới Mỗi Sáng', slug: 'trung-ga-ta-tha-vuon-30-qua', desc: 'Thu gom trực tiếp từ hộ chăn nuôi sạch tại Uy Nỗ mỗi 5h sáng.', img: 'https://images.unsplash.com/photo-1506976785307-8732e854ad03?w=600&q=80', price: 95000, orig: 110000, stock: 40, sales: 168, flash: 0, flashPrice: null, pinned: 0, boost: 0, tier: 1, variants: [{ name: 'Vỉ 30 quả', sku: 'TRUNG-30', price: 95000, stock: 40 }] },
    { id: 9, shopId: 2, catId: 6, wardId: 2, barcode: null, gbMin: 0, gbPrice: null, name: 'Giấy Vệ Sinh Pulppy Cao Cấp 3 Lớp Lốc 10 Cuộn Không Lõi', slug: 'giay-ve-sinh-pulppy-10-cuon', desc: 'Bột giấy nguyên chất 100%, mềm mịn.', img: 'https://images.unsplash.com/photo-1584556812952-905ffd0c611a?w=600&q=80', price: 78000, orig: 92000, stock: 85, sales: 145, flash: 0, flashPrice: null, pinned: 1, boost: 0, tier: 2, variants: [{ name: 'Lốc 10 cuộn', sku: 'PULP-10', price: 78000, stock: 85 }] },
    { id: 10, shopId: 2, catId: 7, wardId: 2, barcode: null, gbMin: 0, gbPrice: null, name: 'Tã Quần Huggies Dry Tràm Trà Tự Nhiên Gói Đại M74 / L68', slug: 'ta-quan-huggies-dry-tram-tra', desc: 'Tinh chất tràm trà ngừa hăm, thấm hút 7 ly chất lỏng.', img: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=600&q=80', price: 315000, orig: 365000, stock: 38, sales: 96, flash: 1, flashPrice: 289000, pinned: 1, boost: 0, tier: 2, variants: [{ name: 'Size L (68 miếng)', sku: 'HUG-L68', price: 315000, stock: 38 }] },
  ];

  let variantId = 1;
  for (const p of productSeeds) {
    const boostExp = p.boost > 0 ? now + 7 * day : null;
    const flashExp = p.flash ? now + 12 * 3600 * 1000 : null;
    const seoScore = calculateBaseSeoScore({
      isPinned: p.pinned,
      boostLevel: p.boost,
      boostExpiresAt: boostExp,
      packageTier: p.tier,
      salesCount: p.sales,
    });
    lines.push(
      `INSERT INTO products (id, shop_id, category_id, province_id, district_id, ward_id, name, slug, barcode, description, images_json, price, original_price, group_buy_min_qty, group_buy_price, stock, sales_count, rating_avg, rating_count, is_flash_sale, flash_sale_price, flash_sale_ends_at, is_pinned, boost_level, boost_expires_at, package_tier, seo_score, is_active, created_at, updated_at) VALUES (${p.id}, ${p.shopId}, ${p.catId}, 1, 1, ${p.wardId}, ${esc(p.name)}, ${esc(p.slug)}, ${esc(p.barcode)}, ${esc(p.desc)}, ${esc(JSON.stringify([p.img]))}, ${p.price}, ${p.orig}, ${p.gbMin}, ${esc(p.gbPrice)}, ${p.stock}, ${p.sales}, 4.9, 12, ${p.flash}, ${esc(p.flashPrice)}, ${esc(flashExp)}, ${p.pinned}, ${p.boost}, ${esc(boostExp)}, ${p.tier}, ${seoScore}, 1, ${now - 10 * day}, ${now});`
    );
    for (const v of p.variants) {
      lines.push(
        `INSERT INTO product_variants (id, product_id, name, sku, price, stock, image_url) VALUES (${variantId++}, ${p.id}, ${esc(v.name)}, ${esc(v.sku)}, ${v.price}, ${v.stock}, ${esc(p.img)});`
      );
    }
  }

  // 11. Vouchers
  lines.push(
    `INSERT INTO vouchers (id, code, title, scope, shop_id, province_id, district_id, discount_type, discount_value, max_discount, min_order_value, usage_limit, used_count, starts_at, ends_at, is_active) VALUES (1, 'CHOXA15K', 'Mã Sàn Đông Anh giảm 15K đơn từ 150K', 'PLATFORM', NULL, 1, 1, 'FIXED', 15000, 15000, 150000, 500, 24, ${now - 5 * day}, ${now + 30 * day}, 1);`
  );
  lines.push(
    `INSERT INTO vouchers (id, code, title, scope, shop_id, province_id, district_id, discount_type, discount_value, max_discount, min_order_value, usage_limit, used_count, starts_at, ends_at, is_active) VALUES (2, 'HANHPHUC10K', 'Tạp Hóa Hạnh Phúc giảm 10K đơn từ 100K', 'SHOP', 1, 1, 1, 'FIXED', 10000, 10000, 100000, 200, 12, ${now - 5 * day}, ${now + 30 * day}, 1);`
  );
  lines.push(
    `INSERT INTO vouchers (id, code, title, scope, shop_id, province_id, district_id, discount_type, discount_value, max_discount, min_order_value, usage_limit, used_count, starts_at, ends_at, is_active) VALUES (3, 'CHAOXOM', 'Quét mã QR tại quầy giảm ngay 12K cho đơn đầu tiên!', 'PLATFORM', NULL, 1, 1, 'FIXED', 12000, 12000, 80000, 1000, 15, ${now - 5 * day}, ${now + 60 * day}, 1);`
  );

  // 12. Sample Orders (1 completed + 1 WAITING_DRIVER for Shipper Xã testing)
  lines.push(
    `INSERT INTO orders (id, order_code, user_id, shop_id, driver_id, status, delivery_method, payment_method, payment_status, subtotal, shipping_fee, shop_voucher_discount, platform_voucher_discount, loyalty_points_used, total_amount, receiver_name, receiver_phone, province_id, district_id, ward_id, address_detail, note, created_at, updated_at) VALUES (1, 'CX20260001', 4, 1, 5, 'COMPLETED', 'LOCAL_DRIVER', 'COD', 'PAID', 297000, 8000, 10000, 15000, 0, 280000, 'Lê Minh Tuấn', '0909112233', 1, 1, 1, 'Xóm 3, Thôn Đản Dị, Xã Uy Nỗ', 'Giao trước 5h chiều', ${now - 3 * day}, ${now - 2 * day});`
  );
  lines.push(
    `INSERT INTO order_items (id, order_id, product_id, variant_id, product_name, variant_name, image_url, unit_price, quantity) VALUES (1, 1, 1, 1, 'Gạo ST25 Ông Cua Chính Hãng Túi 5kg - Hạt Dài Thơm Dẻo', 'Túi 5kg', 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80', 185000, 1);`
  );
  lines.push(
    `INSERT INTO orders (id, order_code, user_id, shop_id, driver_id, status, delivery_method, payment_method, payment_status, subtotal, shipping_fee, shop_voucher_discount, platform_voucher_discount, loyalty_points_used, total_amount, receiver_name, receiver_phone, province_id, district_id, ward_id, address_detail, note, created_at, updated_at) VALUES (2, 'CX20260002', 4, 1, NULL, 'WAITING_DRIVER', 'LOCAL_DRIVER', 'COD', 'UNPAID', 122000, 8000, 0, 0, 0, 130000, 'Lê Minh Tuấn', '0909112233', 1, 1, 1, 'Xóm 3, Thôn Đản Dị, Xã Uy Nỗ', 'Gọi trước khi tới cổng', ${now - 30 * 60 * 1000}, ${now - 10 * 60 * 1000});`
  );
  lines.push(
    `INSERT INTO order_items (id, order_id, product_id, variant_id, product_name, variant_name, image_url, unit_price, quantity) VALUES (2, 2, 7, 10, 'Thùng 30 Gói Mì Hảo Hảo Tôm Chua Cay 75g - Chính Hãng Acecook', 'Thùng 30 gói', 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=600&q=80', 122000, 1);`
  );

  // 13. Reviews & Conversations
  lines.push(
    `INSERT INTO reviews (id, product_id, order_id, user_id, rating, comment, images_json, created_at) VALUES (1, 1, 1, 4, 5, 'Gạo rất thơm dẻo, shipper xã giao siêu nhanh chỉ 15 phút!', '[]', ${now - 2 * day});`
  );
  lines.push(
    `INSERT INTO conversations (id, type, user_id, shop_id, admin_id, user_unread_count, vendor_unread_count, admin_unread_count, last_message_text, last_message_at, created_at) VALUES (1, 'USER_VENDOR', 4, 1, NULL, 1, 0, 0, 'Dạ gạo ST25 mới về sáng nay luôn ạ, anh đặt em giao liền!', ${now - 3600 * 1000}, ${now - 2 * 3600 * 1000});`
  );
  lines.push(
    `INSERT INTO messages (id, conversation_id, sender_id, sender_role, message_type, content, is_read, created_at) VALUES (1, 1, 4, 'USER', 'TEXT', 'Chị ơi gạo ST25 hôm nay có hàng mới không ạ?', 1, ${now - 2 * 3600 * 1000});`
  );
  lines.push(
    `INSERT INTO messages (id, conversation_id, sender_id, sender_role, message_type, content, is_read, created_at) VALUES (2, 1, 2, 'VENDOR', 'TEXT', 'Dạ gạo ST25 mới về sáng nay luôn ạ, anh đặt em giao liền!', 0, ${now - 3600 * 1000});`
  );

  // ==================== V2 SEED DATA ====================

  // 14. Master Catalog (Barcodes for Barcode Scanner)
  const catalog = [
    { barcode: '8934563138165', name: 'Mì Hảo Hảo Tôm Chua Cay Acecook (Thùng 30 gói 75g)', cat: 4, img: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=600&q=80', desc: 'Mì ăn liền Hảo Hảo tôm chua cay quốc dân chính hãng Acecook Việt Nam.', price: 122000 },
    { barcode: '8935217400018', name: 'Sữa Tươi Tiệt Trùng TH True Milk Ít Đường 180ml (Thùng 48 hộp)', cat: 3, img: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=600&q=80', desc: '100% sữa tươi sạch trang trại TH, giàu Canxi và Vitamin D.', price: 365000 },
    { barcode: '8934588012112', name: 'Nước Giải Khát Coca-Cola Nguyên Bản Lon 320ml (Thùng 24 lon)', cat: 3, img: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&q=80', desc: 'Nước ngọt có gas Coca-Cola sảng khoái chính hãng.', price: 198000 },
    { barcode: '8936017360015', name: 'Nước Mắm Nam Ngư Nhãn Vàng Chai 900ml', cat: 2, img: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600&q=80', desc: 'Nước mắm cốt cá cơm đậm đà thơm ngon.', price: 54000 },
    { barcode: '8934868151111', name: 'Nước Giặt OMO Matic Cửa Trên Túi 3.6kg', cat: 5, img: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?w=600&q=80', desc: 'Đánh bay vết bẩn cứng đầu, bền màu quần áo.', price: 179000 },
    { barcode: '8936079120012', name: 'Gạo ST25 Ông Cua Chính Hãng Sóc Trăng Túi 5kg', cat: 1, img: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80', desc: 'Gạo ngon nhất thế giới ST25, cơm dẻo thơm lá dứa.', price: 185000 },
  ];
  for (let i = 0; i < catalog.length; i++) {
    const item = catalog[i];
    lines.push(
      `INSERT INTO master_catalog (id, barcode, name, category_id, image_url, description, suggested_price) VALUES (${i + 1}, ${esc(item.barcode)}, ${esc(item.name)}, ${item.cat}, ${esc(item.img)}, ${esc(item.desc)}, ${item.price});`
    );
  }

  // 15. B2B Wholesale Products & Sample Order
  const wholesale = [
    { id: 1, supplier: 'Tổng Kho Lương Thực Miền Bắc', name: 'Lô 20 Bao Gạo ST25 Ông Cua (Túi 5kg)', unit: 'Bao 5kg', minQty: 10, price: 142000, retail: 185000, img: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80', desc: 'Nhập thẳng nhà máy Sóc Trăng, giao xe tải tận cửa tạp hóa Đông Anh.' },
    { id: 2, supplier: 'NPP Đồ Uống Hà Nội', name: 'Kiện Sữa Tươi TH True Milk 180ml (Thùng 48 hộp)', unit: 'Thùng', minQty: 5, price: 318000, retail: 365000, img: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=600&q=80', desc: 'Chiết khấu đại lý cấp 1, date xa 6 tháng.' },
    { id: 3, supplier: 'Tổng Kho Acecook Đông Anh', name: 'Pallet Mì Hảo Hảo Tôm Chua Cay (Thùng 30 gói)', unit: 'Thùng', minQty: 10, price: 103000, retail: 122000, img: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=600&q=80', desc: 'Giá sỉ tận gốc cho cửa hàng tạp hóa trong Huyện.' },
    { id: 4, supplier: 'NPP Unilever Khu Vực Bắc Sông Hồng', name: 'Thùng 4 Túi Nước Giặt OMO Matic 3.6kg', unit: 'Thùng 4 túi', minQty: 3, price: 585000, retail: 716000, img: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?w=600&q=80', desc: 'Tặng kèm 2 dây nước xả Comfort khi nhập từ 5 thùng.' },
  ];
  for (const w of wholesale) {
    lines.push(
      `INSERT INTO wholesale_products (id, supplier_name, name, unit_label, min_qty, wholesale_price, retail_suggested_price, commission_rate, stock, image_url, description, is_active, created_at) VALUES (${w.id}, ${esc(w.supplier)}, ${esc(w.name)}, ${esc(w.unit)}, ${w.minQty}, ${w.price}, ${w.retail}, 0.03, 200, ${esc(w.img)}, ${esc(w.desc)}, 1, ${now - 5 * day});`
    );
  }
  lines.push(
    `INSERT INTO wholesale_orders (id, order_code, shop_id, wholesale_product_id, product_name, quantity, unit_price, total_amount, commission_amount, status, note, created_at) VALUES (1, 'B2B2026001', 1, 3, 'Pallet Mì Hảo Hảo Tôm Chua Cay (Thùng 30 gói)', 15, 103000, 1545000, 46350, 'DELIVERED', 'Giao buổi sáng trước 9h', ${now - 4 * day});`
  );

  // 16. Keyword Bids (Shop 1 wins "gạo" in Ward 1)
  lines.push(
    `INSERT INTO keyword_bids (id, keyword, shop_id, ward_id, bid_amount, expires_at, created_at) VALUES (1, 'gạo', 1, 1, 50000, ${now + 7 * day}, ${now - day});`
  );

  // 17. Credit Book (User 4 approved at Shop 1 + 1 unpaid debt)
  lines.push(
    `INSERT INTO shop_credit_customers (id, shop_id, customer_id, credit_limit, is_enabled, created_at) VALUES (1, 1, 4, 2000000, 1, ${now - 15 * day});`
  );
  lines.push(
    `INSERT INTO debt_records (id, shop_id, customer_id, order_id, amount, status, due_date, note, created_at) VALUES (1, 1, 4, NULL, 185000, 'UNPAID', ${now + 10 * day}, 'Ghi sổ 1 túi gạo ST25 5kg hôm mùng 10', ${now - 5 * day});`
  );

  // 18. Group Buys (Active in Ward 1)
  lines.push(
    `INSERT INTO group_buys (id, product_id, shop_id, creator_id, ward_id, hamlet_name, target_qty, current_qty, group_price, status, expires_at, created_at) VALUES (1, 1, 1, 4, 1, 'Xóm 3 - Thôn Đản Dị', 5, 3, 155000, 'OPEN', ${now + 18 * 3600 * 1000}, ${now - 3 * 3600 * 1000});`
  );
  lines.push(
    `INSERT INTO group_buy_participants (id, group_buy_id, user_id, quantity, created_at) VALUES (1, 1, 4, 3, ${now - 3 * 3600 * 1000});`
  );

  // 19. Community Posts (Chợ Quê / Rao Vặt Xã)
  lines.push(
    `INSERT INTO community_posts (id, author_id, shop_id, product_id, province_id, district_id, ward_id, post_type, title, content, image_url, status, likes_count, created_at) VALUES (1, 2, 1, 8, 1, 1, 1, 'HANG_MOI_VE', 'Sáng nay về 50 vỉ Trứng Gà Ta thả vườn Uy Nỗ cực ngon!', 'Trứng gà ta ăn thóc lòng đỏ đậm mới thu gom 5h sáng nay tại trang trại nhà bác Ba. Bà con bấm mua ngay bên dưới em giao 15 phút tới tận cổng nhé!', 'https://images.unsplash.com/photo-1506976785307-8732e854ad03?w=600&q=80', 'APPROVED', 18, ${now - 2 * 3600 * 1000});`
  );
  lines.push(
    `INSERT INTO community_posts (id, author_id, shop_id, product_id, province_id, district_id, ward_id, post_type, title, content, image_url, status, likes_count, created_at) VALUES (2, 4, NULL, NULL, 1, 1, 1, 'RAO_VAT', 'Thanh lý xe đạp trẻ em 6-10 tuổi còn mới 90% tại Thôn Đản Dị', 'Bé nhà mình lớn không đi nữa, thanh lý nhanh 450k cho bác nào trong xã qua lấy luôn ạ. Liên hệ 0909112233.', NULL, 'APPROVED', 7, ${now - 6 * 3600 * 1000});`
  );

  // 20. Notifications & Shop Loyalty
  lines.push(
    `INSERT INTO notifications (id, user_id, shop_id, type, title, body, link_url, is_read, created_at) VALUES (1, 4, 1, 'BROADCAST', '🔥 Tạp Hóa Hạnh Phúc xả kho Gạo ST25 mới gặt!', 'Giảm ngay 30k/túi khi tham gia Mua Chung Xóm 3 hôm nay. Bấm xem ngay!', '/product/1', 0, ${now - 3600 * 1000});`
  );
  lines.push(
    `INSERT INTO notifications (id, user_id, shop_id, type, title, body, link_url, is_read, created_at) VALUES (2, 4, NULL, 'LOYALTY', '🎁 Đừng quên Điểm Danh Nhận Xu hôm nay!', 'Bạn đang có 5.000 Xu có thể trừ trực tiếp tiền hàng khi đặt mua.', '/', 0, ${now - 7200 * 1000});`
  );
  lines.push(
    `INSERT INTO shop_loyalty (id, shop_id, user_id, orders_count, total_spent, reward_voucher_code, updated_at) VALUES (1, 1, 4, 3, 650000, 'HANHPHUC10K', ${now - 2 * day});`
  );

  // ==================== V3 SEED DATA ====================

  // 21. Regional Partner (Trưởng Trạm Huyện Đông Anh - 40% commission)
  lines.push(
    `INSERT INTO regional_partners (id, user_id, province_id, district_id, ward_id, commission_rate, wallet_balance, bank_info, status, created_at) VALUES (1, 7, 1, 1, NULL, 0.4, 279200, 'MB - 0989123456 - NGUYEN QUOC BAO', 'ACTIVE', ${now - 25 * day});`
  );
  lines.push(
    `INSERT INTO partner_commissions (id, partner_id, shop_id, transaction_id, gross_amount, commission_amount, status, created_at) VALUES (1, 1, 1, 1, 199000, 79600, 'SETTLED', ${now - 10 * day});`
  );
  lines.push(
    `INSERT INTO partner_commissions (id, partner_id, shop_id, transaction_id, gross_amount, commission_amount, status, created_at) VALUES (2, 1, 2, 2, 499000, 199600, 'SETTLED', ${now - 5 * day});`
  );

  // 22. Local Services ("Gọi Thợ Xã" - with GPS coordinates)
  const services = [
    { id: 1, providerId: 2, wardId: 1, lat: 21.1425, lng: 105.8481, addr: 'Thôn Phúc Lộc, Xã Uy Nỗ', cat: 'SUA_DIEN_NUOC', title: 'Thợ Sửa Điện Nước 24/7 — Có Mặt Sau 15 Phút Tại Uy Nỗ & Đông Anh', desc: 'Chuyên xử lý chập điện, vỡ ống nước âm tường, lắp đặt bình nóng lạnh, máy bơm nước. Bảo hành 12 tháng.', price: 100000, phone: '0987654321', img: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=600&q=80', pro: 1, calls: 42 },
    { id: 2, providerId: 3, wardId: 2, lat: 21.1155, lng: 105.8708, addr: 'Chợ Sa, Xã Cổ Loa', cat: 'DIEN_LANH', title: 'Bảo Dưỡng, Nạp Gas & Sửa Điều Hòa Tận Nhà Giá Bình Dân', desc: 'Vệ sinh điều hòa 120k/máy, sửa tủ lạnh, máy giặt cửa ngang. Thợ tay nghề 10 năm tại Cổ Loa.', price: 120000, phone: '0977112233', img: 'https://images.unsplash.com/photo-1581092921461-eab62e97a780?w=600&q=80', pro: 1, calls: 31 },
    { id: 3, providerId: 5, wardId: 1, lat: 21.1391, lng: 105.8504, addr: 'Ngã tư Uy Nỗ, Đông Anh', cat: 'XE_TAI_CHO_HANG', title: 'Xe Tải 1.25 Tấn Chở Hàng, Chuyển Nhà, Chở Vật Liệu Quanh Huyện', desc: 'Nhận chạy chuyến gần trong xã Uy Nỗ, Đông Anh đi nội thành Hà Nội giá rẻ, có bốc xếp.', price: 250000, phone: '0966554433', img: 'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?w=600&q=80', pro: 0, calls: 15 },
    { id: 4, providerId: 4, wardId: 1, lat: 21.1449, lng: 105.8432, addr: 'Thôn Đản Dị, Xã Uy Nỗ', cat: 'NAU_CO', title: 'Nhận Nấu Cỗ Đám Giỗ, Liên Hoan, Cưới Hỏi Tại Gia Chuẩn Vị Quê', desc: 'Thực đơn từ 850k/mâm 6 người, nguyên liệu tươi sống chọn buổi sáng, phục vụ bát đũa trọn gói.', price: 850000, phone: '0909887766', img: 'https://images.unsplash.com/photo-1555244162-803834f70033?w=600&q=80', pro: 0, calls: 9 },
    { id: 5, providerId: 5, wardId: 2, lat: 21.1189, lng: 105.8682, addr: 'Đường Cổ Loa, Xã Cổ Loa', cat: 'SUA_XE', title: 'Cứu Hộ & Vá Săm Xe Máy Lưu Động Xã Cổ Loa - Uy Nỗ', desc: 'Thủng lốp, chết máy dọc đường gọi là có mặt ngay trong 10 phút, thay ắc quy tận nhà.', price: 50000, phone: '0911223344', img: 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=600&q=80', pro: 0, calls: 23 },
  ];
  for (const sv of services) {
    lines.push(
      `INSERT INTO local_services (id, provider_id, province_id, district_id, ward_id, category, title, description, price_from, phone, images_json, is_verified_pro, plan_expires_at, rating, call_count, latitude, longitude, full_address, status, created_at) VALUES (${sv.id}, ${sv.providerId}, 1, 1, ${sv.wardId}, ${esc(sv.cat)}, ${esc(sv.title)}, ${esc(sv.desc)}, ${sv.price}, ${esc(sv.phone)}, ${esc(JSON.stringify([sv.img]))}, ${sv.pro}, ${sv.pro ? now + 28 * day : 'NULL'}, 4.9, ${sv.calls}, ${sv.lat}, ${sv.lng}, ${esc(sv.addr)}, 'ACTIVE', ${now - 4 * day});`
    );
  }

  // ==================== V4 SEED DATA (MULTI-MARKET PLATFORMS) ====================
  lines.push(
    `INSERT INTO market_platforms (id, code, name, icon_url, is_enabled, requires_pro_plan, sync_mode, api_config_json, updated_at) VALUES (1, 'SHOPEE', 'Shopee Việt Nam', '🟠', 1, 0, 'OFFICIAL_API', '{"SHOPEE_PARTNER_ID":"","SHOPEE_PARTNER_KEY":"","SHOPEE_ENV":"MOCK_DEMO"}', ${now});`
  );
  lines.push(
    `INSERT INTO market_platforms (id, code, name, icon_url, is_enabled, requires_pro_plan, sync_mode, api_config_json, updated_at) VALUES (2, 'TIKTOK', 'TikTok Shop', '⚫', 1, 1, 'LINK_PARSER', '{}', ${now});`
  );
  lines.push(
    `INSERT INTO market_platforms (id, code, name, icon_url, is_enabled, requires_pro_plan, sync_mode, api_config_json, updated_at) VALUES (3, 'LAZADA', 'Lazada Việt Nam', '🔵', 1, 1, 'CSV_IMPORT', '{}', ${now});`
  );
  lines.push(
    `INSERT INTO market_platforms (id, code, name, icon_url, is_enabled, requires_pro_plan, sync_mode, api_config_json, updated_at) VALUES (4, 'ZALO_SHOP', 'Zalo OA Shop', '💬', 0, 1, 'CSV_IMPORT', '{}', ${now});`
  );
  lines.push(
    `INSERT INTO market_sync_logs (id, shop_id, platform_code, source_url, imported_count, status, created_at) VALUES (1, 1, 'SHOPEE', 'https://shopee.vn/gao-st25-chinh-hang', 3, 'SUCCESS', ${now - 2 * day});`
  );

  // ==================== V5 SEED DATA (USER ADDRESSES & COIN HISTORY) ====================
  lines.push(
    `INSERT INTO user_addresses (id, user_id, recipient_name, phone, province_id, district_id, ward_id, street_detail, latitude, longitude, is_default, label, created_at) VALUES (1, 4, 'Lê Minh Tuấn', '0909112233', 1, 1, 1, 'Số 12 Xóm 3, Thôn Đản Dị', 21.1415, 105.8468, 1, 'NHA_RIENG', ${now - 10 * day});`
  );
  lines.push(
    `INSERT INTO user_addresses (id, user_id, recipient_name, phone, province_id, district_id, ward_id, street_detail, latitude, longitude, is_default, label, created_at) VALUES (2, 4, 'Lê Minh Tuấn (Cơ quan)', '0909112233', 1, 1, 3, 'Số 45 Đường Cao Lỗ, Trung tâm Huyện', 21.1376, 105.8519, 0, 'CO_QUAN', ${now - 5 * day});`
  );
  lines.push(
    `INSERT INTO coin_transactions (id, user_id, amount, type, description, created_at) VALUES (1, 4, 500, 'ORDER_REWARD', 'Thưởng hoàn thành đơn hàng #CX20260001', ${now - 2 * day});`
  );
  lines.push(
    `INSERT INTO coin_transactions (id, user_id, amount, type, description, created_at) VALUES (2, 4, 150, 'CHECKIN', 'Điểm danh nhận Xu ngày thứ 2', ${now - day});`
  );

  const scriptsDir = path.resolve(process.cwd(), 'scripts');
  fs.mkdirSync(scriptsDir, { recursive: true });
  const seedSqlPath = path.resolve(scriptsDir, 'seed.sql');
  fs.writeFileSync(seedSqlPath, lines.join('\n'), 'utf8');
  console.log(`Generated ${seedSqlPath}`);

  const isRemote = process.argv.includes('--remote');
  const isLocal = process.argv.includes('--local');

  if (isLocal || isRemote) {
    const flag = isRemote ? '--remote' : '--local';
    const cmd = `npx wrangler d1 execute shopee_hyperlocal_db ${flag} --file=./scripts/seed.sql`;
    console.log(`Executing: ${cmd}`);
    execSync(cmd, { stdio: 'inherit' });
    console.log('Seed V2 completed successfully!');
  }
}

generateSeedSql().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
