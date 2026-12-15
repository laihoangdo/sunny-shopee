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
    '-- Seed data for Chợ Xã Hyper-Local Marketplace',
    'PRAGMA foreign_keys = OFF;',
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
    lines.push(
      `INSERT INTO provinces (id, code, name) VALUES (${p.id}, ${esc(p.code)}, ${esc(p.name)});`
    );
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

  // 3. Wards
  const wards = [
    { id: 1, districtId: 1, code: 'HN-DA-UH', name: 'Xã Uy Nỗ' },
    { id: 2, districtId: 1, code: 'HN-DA-CL', name: 'Xã Cổ Loa' },
    { id: 3, districtId: 1, code: 'HN-DA-TT', name: 'Thị trấn Đông Anh' },
    { id: 4, districtId: 2, code: 'HN-GL-TQ', name: 'Thị trấn Trâu Quỳ' },
    { id: 5, districtId: 2, code: 'HN-GL-BT', name: 'Xã Bát Tràng' },
    { id: 6, districtId: 3, code: 'HCM-CC-TT', name: 'Thị trấn Củ Chi' },
    { id: 7, districtId: 3, code: 'HCM-CC-TAH', name: 'Xã Tân An Hội' },
    { id: 8, districtId: 4, code: 'NA-DL-TT', name: 'Thị trấn Đô Lương' },
    { id: 9, districtId: 4, code: 'NA-DL-YS', name: 'Xã Yên Sơn' },
  ];
  for (const w of wards) {
    lines.push(
      `INSERT INTO wards (id, district_id, code, name) VALUES (${w.id}, ${w.districtId}, ${esc(w.code)}, ${esc(w.name)});`
    );
  }

  // 4. Users (all password = 123456)
  const users = [
    {
      id: 1,
      email: 'admin@san.vn',
      fullName: 'Quản Trị Viên Sàn Chợ Xã',
      phone: '0988886666',
      role: 'ADMIN',
      p: 1,
      d: 1,
      w: 1,
      addr: 'Số 1 Đường Cao Lỗ, Đông Anh',
    },
    {
      id: 2,
      email: 'daily1@san.vn',
      fullName: 'Nguyễn Thị Hạnh (Tạp Hóa Hạnh Phúc)',
      phone: '0912345678',
      role: 'VENDOR',
      p: 1,
      d: 1,
      w: 1,
      addr: 'Thôn Phúc Lộc, Xã Uy Nỗ',
    },
    {
      id: 3,
      email: 'daily2@san.vn',
      fullName: 'Trần Văn Minh (Siêu Thị Mini Cổ Loa)',
      phone: '0977654321',
      role: 'VENDOR',
      p: 1,
      d: 1,
      w: 2,
      addr: 'Chợ Sa, Xã Cổ Loa',
    },
    {
      id: 4,
      email: 'user1@san.vn',
      fullName: 'Lê Minh Tuấn',
      phone: '0909112233',
      role: 'USER',
      p: 1,
      d: 1,
      w: 1,
      addr: 'Xóm 3, Thôn Đản Dị, Xã Uy Nỗ',
    },
  ];
  for (const u of users) {
    lines.push(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, province_id, district_id, ward_id, address_detail, is_active, created_at) VALUES (${u.id}, ${esc(u.email)}, ${esc(passHash)}, ${esc(u.fullName)}, ${esc(u.phone)}, ${esc(u.role)}, ${u.p}, ${u.d}, ${u.w}, ${esc(u.addr)}, 1, ${now - 30 * day});`
    );
  }

  // 5. Subscription Plans
  const plans = [
    {
      id: 1,
      code: 'FREE',
      name: 'Gói Cơ Bản (Miễn phí)',
      description: 'Phù hợp tạp hóa mới mở bán online: tối đa 10 sản phẩm, hiển thị mặc định tại Xã/Phường.',
      price: 0,
      maxProducts: 10,
      boostCredits: 0,
      tier: 0,
      autoPin: 0,
      banner: 0,
      flash: 0,
      badge: null,
    },
    {
      id: 2,
      code: 'PRO',
      name: 'Gói Tạp Hóa Pro',
      description: 'Tối đa 100 sản phẩm, tặng 10 lượt Đẩy Top SEO mỗi tuần, gắn huy hiệu "Đại lý Uy tín".',
      price: 199000,
      maxProducts: 100,
      boostCredits: 10,
      tier: 1,
      autoPin: 0,
      banner: 0,
      flash: 0,
      badge: 'Đại lý Uy tín',
    },
    {
      id: 3,
      code: 'EXCLUSIVE',
      name: 'Gói Độc Quyền Xã/Huyện',
      description: 'Không giới hạn sản phẩm, tự động ghim Top 1-3 tại Xã/Huyện, tặng banner trang chủ & miễn phí Flash Sale.',
      price: 499000,
      maxProducts: -1,
      boostCredits: 30,
      tier: 2,
      autoPin: 1,
      banner: 1,
      flash: 1,
      badge: 'Độc Quyền Xã',
    },
  ];
  for (const pl of plans) {
    lines.push(
      `INSERT INTO subscription_plans (id, code, name, description, price_monthly, max_products, boost_credits_included, tier_level, auto_pin_top, includes_home_banner, free_flash_sale, badge_text, is_active, created_at) VALUES (${pl.id}, ${esc(pl.code)}, ${esc(pl.name)}, ${esc(pl.description)}, ${pl.price}, ${pl.maxProducts}, ${pl.boostCredits}, ${pl.tier}, ${pl.autoPin}, ${pl.banner}, ${pl.flash}, ${esc(pl.badge)}, 1, ${now - 30 * day});`
    );
  }

  // 6. Shops (2 local grocery stores)
  lines.push(
    `INSERT INTO shops (id, owner_id, name, slug, description, phone, logo_url, province_id, district_id, ward_id, address_detail, plan_id, plan_expires_at, max_products, boost_credits, package_tier, is_pinned, badge_text, shipping_fee_ward, shipping_fee_district, response_rate, rating_avg, kyc_status, bank_id, bank_account, bank_account_name, created_at) VALUES (1, 2, 'Tạp Hóa Hạnh Phúc - Uy Nỗ', 'tap-hoa-hanh-phuc-uy-no', 'Chuyên gạo ngon, nước mắm, sữa tươi, đồ gia dụng thiết yếu giao nhanh 15 phút trong xã Uy Nỗ & Đông Anh.', '0912345678', 'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=200&q=80', 1, 1, 1, 'Số 28 Thôn Phúc Lộc, Xã Uy Nỗ', 2, ${now + 25 * day}, 100, 12, 1, 0, 'Đại lý Uy tín', 8000, 15000, 99, 4.9, 'APPROVED', 'MB', '0912345678', 'NGUYEN THI HANH', ${now - 20 * day});`
  );
  lines.push(
    `INSERT INTO shops (id, owner_id, name, slug, description, phone, logo_url, province_id, district_id, ward_id, address_detail, plan_id, plan_expires_at, max_products, boost_credits, package_tier, is_pinned, badge_text, shipping_fee_ward, shipping_fee_district, response_rate, rating_avg, kyc_status, bank_id, bank_account, bank_account_name, created_at) VALUES (2, 3, 'Siêu Thị Mini Cổ Loa Mart', 'sieu-thi-mini-co-loa-mart', 'Đại lý phân phối bia nước ngọt, đồ ăn vặt, hóa mỹ phẩm giá sỉ tận nhà tại Cổ Loa & toàn Huyện Đông Anh.', '0977654321', 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?w=200&q=80', 1, 1, 2, 'Cổng Chợ Sa, Xã Cổ Loa', 3, ${now + 28 * day}, -1, 25, 2, 1, 'Độc Quyền Xã', 10000, 18000, 97, 4.8, 'APPROVED', 'VCB', '0977654321', 'TRAN VAN MINH', ${now - 18 * day});`
  );

  // 7. Plan Transactions (Admin SaaS Revenue History + 1 Pending for Demo)
  lines.push(
    `INSERT INTO plan_transactions (id, shop_id, tx_type, plan_id, boost_quantity, duration_days, amount, transfer_content, status, admin_note, created_at, approved_at) VALUES (1, 1, 'SUBSCRIPTION', 2, 10, 30, 199000, 'NAPGOI_1_1', 'APPROVED', 'Đã nhận chuyển khoản VietQR', ${now - 10 * day}, ${now - 10 * day});`
  );
  lines.push(
    `INSERT INTO plan_transactions (id, shop_id, tx_type, plan_id, boost_quantity, duration_days, amount, transfer_content, status, admin_note, created_at, approved_at) VALUES (2, 2, 'SUBSCRIPTION', 3, 30, 30, 499000, 'NAPGOI_2_2', 'APPROVED', 'Gói Độc Quyền Xã Cổ Loa', ${now - 5 * day}, ${now - 5 * day});`
  );
  lines.push(
    `INSERT INTO plan_transactions (id, shop_id, tx_type, plan_id, boost_quantity, duration_days, amount, transfer_content, status, admin_note, created_at) VALUES (3, 1, 'BOOST_PACK', NULL, 10, 30, 99000, 'NAPGOI_1_3', 'PENDING', NULL, ${now - 2 * 3600 * 1000});`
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
    `INSERT INTO banners (id, shop_id, title, subtitle, image_url, link_url, province_id, district_id, ward_id, status, sort_order, starts_at, ends_at, created_at) VALUES (1, NULL, 'CHỢ XÃ FREESHIP TOÀN ĐÔNG ANH', 'Giảm ngay 15.000đ cho đơn tạp hóa từ 150k — Giao hỏa tốc 20 phút', 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=1200&q=80', '/', 1, 1, NULL, 'ACTIVE', 1, ${now - 5 * day}, ${now + 30 * day}, ${now - 5 * day});`
  );
  lines.push(
    `INSERT INTO banners (id, shop_id, title, subtitle, image_url, link_url, province_id, district_id, ward_id, status, sort_order, starts_at, ends_at, created_at) VALUES (2, 2, 'SIÊU THỊ MINI CỔ LOA — SALE ĐỘC QUYỀN', 'Thùng sữa TH True Milk & Nước ngọt giá sỉ rẻ hơn siêu thị lớn', 'https://images.unsplash.com/photo-1583258292688-d0213dc5a3a8?w=1200&q=80', '/shop/2', 1, 1, 2, 'ACTIVE', 2, ${now - 3 * day}, ${now + 25 * day}, ${now - 3 * day});`
  );
  lines.push(
    `INSERT INTO banners (id, shop_id, title, subtitle, image_url, link_url, province_id, district_id, ward_id, status, sort_order, starts_at, ends_at, created_at) VALUES (3, 1, 'TẠP HÓA HẠNH PHÚC — GẠO ST25 MÙA MỚI', 'Tặng chai dầu ăn 400ml khi mua từ 20kg gạo ST25 chuẩn Sóc Trăng', 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=1200&q=80', '/shop/1', 1, 1, 1, 'ACTIVE', 3, ${now - 2 * day}, ${now + 20 * day}, ${now - 2 * day});`
  );

  // 10. Products (10 realistic consumer products)
  const productSeeds = [
    {
      id: 1,
      shopId: 1,
      catId: 1,
      wardId: 1,
      name: 'Gạo ST25 Ông Cua Chính Hãng Túi 5kg - Hạt Dài Thơm Dẻo',
      slug: 'gao-st25-ong-cua-5kg',
      desc: 'Gạo ST25 lúa tôm chính hãng Sóc Trăng, hạt trắng trong, cơm dẻo ngọt, thơm mùi lá dứa. Tạp Hóa Hạnh Phúc giao tận bếp trong 15 phút.',
      img: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80',
      price: 185000,
      orig: 215000,
      stock: 80,
      sales: 245,
      flash: 1,
      flashPrice: 169000,
      pinned: 0,
      boost: 2,
      tier: 1,
      variants: [
        { name: 'Túi 5kg', sku: 'ST25-5KG', price: 185000, stock: 50 },
        { name: 'Bao 10kg (Tiết kiệm)', sku: 'ST25-10KG', price: 355000, stock: 30 },
      ],
    },
    {
      id: 2,
      shopId: 2,
      catId: 3,
      wardId: 2,
      name: 'Thùng 48 Hộp Sữa Tươi Tiệt Trùng TH True Milk Ít Đường 180ml',
      slug: 'thung-sua-th-true-milk-180ml',
      desc: 'Date mới nhất tháng này, làm từ 100% sữa tươi sạch trang trại TH. Miễn phí bưng tận nhà khu vực Cổ Loa & Đông Anh.',
      img: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=600&q=80',
      price: 365000,
      orig: 410000,
      stock: 45,
      sales: 318,
      flash: 1,
      flashPrice: 345000,
      pinned: 1,
      boost: 1,
      tier: 2,
      variants: [
        { name: 'Ít đường - Thùng 48 hộp', sku: 'TH-IT-48', price: 365000, stock: 25 },
        { name: 'Không đường - Thùng 48 hộp', sku: 'TH-KD-48', price: 365000, stock: 20 },
      ],
    },
    {
      id: 3,
      shopId: 1,
      catId: 2,
      wardId: 1,
      name: 'Nước Mắm Nam Ngư Nhãn Vàng Chai 900ml - Đậm Đà Chuẩn Vị',
      slug: 'nuoc-mam-nam-ngu-900ml',
      desc: 'Nước mắm cốt cá cơm thơm ngon, phù hợp chấm sống và kho nấu hàng ngày cho mọi gia đình.',
      img: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600&q=80',
      price: 54000,
      orig: 62000,
      stock: 120,
      sales: 189,
      flash: 1,
      flashPrice: 48000,
      pinned: 0,
      boost: 1,
      tier: 1,
      variants: [
        { name: 'Chai 900ml', sku: 'NN-900', price: 54000, stock: 80 },
        { name: 'Combo 2 Chai 900ml', sku: 'NN-900X2', price: 102000, stock: 40 },
      ],
    },
    {
      id: 4,
      shopId: 1,
      catId: 2,
      wardId: 1,
      name: 'Dầu Ăn Thực Vật Neptune Light Can 2 Lít - Tốt Cho Tim Mạch',
      slug: 'dau-an-neptune-light-2l',
      desc: 'Công thức Healthy GP kết hợp dầu gạo lứt, dầu đậu nành và dầu hướng dương giảm hấp thụ cholesterol.',
      img: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=600&q=80',
      price: 118000,
      orig: 132000,
      stock: 60,
      sales: 134,
      flash: 0,
      flashPrice: null,
      pinned: 0,
      boost: 0,
      tier: 1,
      variants: [
        { name: 'Chai 1 Lít', sku: 'NEP-1L', price: 62000, stock: 30 },
        { name: 'Can 2 Lít', sku: 'NEP-2L', price: 118000, stock: 30 },
      ],
    },
    {
      id: 5,
      shopId: 2,
      catId: 5,
      wardId: 2,
      name: 'Nước Giặt OMO Matic Cửa Trên Túi 3.6kg - Bền Đẹp Thơm Lâu',
      slug: 'nuoc-giat-omo-matic-3-6kg',
      desc: 'Đánh bay vết bẩn cứng đầu ngay trong 1 lần giặt, hương hoa anh đào lưu hương 72 giờ.',
      img: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?w=600&q=80',
      price: 179000,
      orig: 210000,
      stock: 55,
      sales: 210,
      flash: 1,
      flashPrice: 159000,
      pinned: 1,
      boost: 0,
      tier: 2,
      variants: [
        { name: 'Cửa trên 3.6kg', sku: 'OMO-CT-36', price: 179000, stock: 35 },
        { name: 'Cửa trước 3.6kg', sku: 'OMO-CR-36', price: 189000, stock: 20 },
      ],
    },
    {
      id: 6,
      shopId: 2,
      catId: 3,
      wardId: 2,
      name: 'Thùng 24 Lon Coca-Cola Vị Nguyên Bản 320ml - Tặng 2 Lon',
      slug: 'thung-24-lon-coca-cola-320ml',
      desc: 'Hàng chính hãng date xa, ướp lạnh miễn phí theo yêu cầu cho tiệc gia đình trong khu vực Đông Anh.',
      img: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&q=80',
      price: 198000,
      orig: 225000,
      stock: 90,
      sales: 276,
      flash: 0,
      flashPrice: null,
      pinned: 1,
      boost: 0,
      tier: 2,
      variants: [
        { name: 'Thùng 24 lon 320ml', sku: 'COCA-24', price: 198000, stock: 60 },
        { name: 'Lốc 6 lon 320ml', sku: 'COCA-6', price: 54000, stock: 30 },
      ],
    },
    {
      id: 7,
      shopId: 1,
      catId: 4,
      wardId: 1,
      name: 'Thùng 30 Gói Mì Hảo Hảo Tôm Chua Cay 75g - Chính Hãng Acecook',
      slug: 'thung-30-goi-mi-hao-hao-tom-chua-cay',
      desc: 'Hương vị quốc dân, sợi mì dai ngon, nước súp tôm chua cay đậm đà. Hàng về mới mỗi tuần.',
      img: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=600&q=80',
      price: 122000,
      orig: 138000,
      stock: 150,
      sales: 412,
      flash: 1,
      flashPrice: 112000,
      pinned: 0,
      boost: 1,
      tier: 1,
      variants: [
        { name: 'Thùng 30 gói Tôm Chua Cay', sku: 'HH-TCC-30', price: 122000, stock: 100 },
        { name: 'Thùng 30 gói Sa Tế Hành Tím', sku: 'HH-ST-30', price: 125000, stock: 50 },
      ],
    },
    {
      id: 8,
      shopId: 1,
      catId: 8,
      wardId: 1,
      name: 'Trứng Gà Ta Thả Vườn Đông Anh Vỉ 30 Quả - Tươi Mới Mỗi Sáng',
      slug: 'trung-ga-ta-tha-vuon-30-qua',
      desc: 'Trứng gà ta lòng đỏ đậm, thu gom trực tiếp từ hộ chăn nuôi sạch tại Uy Nỗ mỗi 5h sáng.',
      img: 'https://images.unsplash.com/photo-1506976785307-8732e854ad03?w=600&q=80',
      price: 95000,
      orig: 110000,
      stock: 40,
      sales: 168,
      flash: 0,
      flashPrice: null,
      pinned: 0,
      boost: 0,
      tier: 1,
      variants: [
        { name: 'Vỉ 10 quả', sku: 'TRUNG-10', price: 35000, stock: 20 },
        { name: 'Vỉ 30 quả', sku: 'TRUNG-30', price: 95000, stock: 20 },
      ],
    },
    {
      id: 9,
      shopId: 2,
      catId: 6,
      wardId: 2,
      name: 'Giấy Vệ Sinh Pulppy Cao Cấp 3 Lớp Lốc 10 Cuộn Không Lõi',
      slug: 'giay-ve-sinh-pulppy-10-cuon',
      desc: 'Bột giấy nguyên chất 100%, mềm mịn, dai tự nhiên, an toàn cho làn da nhạy cảm.',
      img: 'https://images.unsplash.com/photo-1584556812952-905ffd0c611a?w=600&q=80',
      price: 78000,
      orig: 92000,
      stock: 85,
      sales: 145,
      flash: 0,
      flashPrice: null,
      pinned: 1,
      boost: 0,
      tier: 2,
      variants: [
        { name: 'Lốc 10 cuộn', sku: 'PULP-10', price: 78000, stock: 50 },
        { name: 'Combo 2 Lốc (20 cuộn)', sku: 'PULP-20', price: 149000, stock: 35 },
      ],
    },
    {
      id: 10,
      shopId: 2,
      catId: 7,
      wardId: 2,
      name: 'Tã Quần Huggies Dry Tràm Trà Tự Nhiên Gói Đại M74 / L68 / XL62',
      slug: 'ta-quan-huggies-dry-tram-tra',
      desc: 'Bề mặt tinh chất tràm trà ngừa hăm, thấm hút 7 ly chất lỏng giữ bé khô thoáng suốt đêm.',
      img: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=600&q=80',
      price: 315000,
      orig: 365000,
      stock: 38,
      sales: 96,
      flash: 1,
      flashPrice: 289000,
      pinned: 1,
      boost: 0,
      tier: 2,
      variants: [
        { name: 'Size M (74 miếng)', sku: 'HUG-M74', price: 315000, stock: 15 },
        { name: 'Size L (68 miếng)', sku: 'HUG-L68', price: 315000, stock: 13 },
        { name: 'Size XL (62 miếng)', sku: 'HUG-XL62', price: 325000, stock: 10 },
      ],
    },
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
    const imgs = JSON.stringify([p.img]);
    lines.push(
      `INSERT INTO products (id, shop_id, category_id, province_id, district_id, ward_id, name, slug, description, images_json, price, original_price, stock, sales_count, rating_avg, rating_count, is_flash_sale, flash_sale_price, flash_sale_ends_at, is_pinned, boost_level, boost_expires_at, package_tier, seo_score, is_active, created_at, updated_at) VALUES (${p.id}, ${p.shopId}, ${p.catId}, 1, 1, ${p.wardId}, ${esc(p.name)}, ${esc(p.slug)}, ${esc(p.desc)}, ${esc(imgs)}, ${p.price}, ${p.orig}, ${p.stock}, ${p.sales}, 4.9, 12, ${p.flash}, ${esc(p.flashPrice)}, ${esc(flashExp)}, ${p.pinned}, ${p.boost}, ${esc(boostExp)}, ${p.tier}, ${seoScore}, 1, ${now - 10 * day}, ${now});`
    );
    for (const v of p.variants) {
      lines.push(
        `INSERT INTO product_variants (id, product_id, name, sku, price, stock, image_url) VALUES (${variantId++}, ${p.id}, ${esc(v.name)}, ${esc(v.sku)}, ${v.price}, ${v.stock}, ${esc(p.img)});`
      );
    }
  }

  // 11. Vouchers (Shop + Platform)
  lines.push(
    `INSERT INTO vouchers (id, code, title, scope, shop_id, province_id, district_id, discount_type, discount_value, max_discount, min_order_value, usage_limit, used_count, starts_at, ends_at, is_active) VALUES (1, 'CHOXA15K', 'Mã Sàn Đông Anh giảm 15K đơn từ 150K', 'PLATFORM', NULL, 1, 1, 'FIXED', 15000, 15000, 150000, 500, 24, ${now - 5 * day}, ${now + 30 * day}, 1);`
  );
  lines.push(
    `INSERT INTO vouchers (id, code, title, scope, shop_id, province_id, district_id, discount_type, discount_value, max_discount, min_order_value, usage_limit, used_count, starts_at, ends_at, is_active) VALUES (2, 'HANHPHUC10K', 'Tạp Hóa Hạnh Phúc giảm 10K đơn từ 100K', 'SHOP', 1, 1, 1, 'FIXED', 10000, 10000, 100000, 200, 12, ${now - 5 * day}, ${now + 30 * day}, 1);`
  );
  lines.push(
    `INSERT INTO vouchers (id, code, title, scope, shop_id, province_id, district_id, discount_type, discount_value, max_discount, min_order_value, usage_limit, used_count, starts_at, ends_at, is_active) VALUES (3, 'COLOA5PT', 'Cổ Loa Mart giảm 5% tối đa 25K', 'SHOP', 2, 1, 1, 'PERCENT', 5, 25000, 200000, 200, 8, ${now - 5 * day}, ${now + 30 * day}, 1);`
  );

  // 12. Sample Completed Order & Review
  lines.push(
    `INSERT INTO orders (id, order_code, user_id, shop_id, status, payment_method, payment_status, subtotal, shipping_fee, shop_voucher_discount, platform_voucher_discount, total_amount, receiver_name, receiver_phone, province_id, district_id, ward_id, address_detail, note, created_at, updated_at) VALUES (1, 'CX20260001', 4, 1, 'COMPLETED', 'COD', 'PAID', 297000, 8000, 10000, 15000, 280000, 'Lê Minh Tuấn', '0909112233', 1, 1, 1, 'Xóm 3, Thôn Đản Dị, Xã Uy Nỗ', 'Giao trước 5h chiều giúp mình', ${now - 3 * day}, ${now - 2 * day});`
  );
  lines.push(
    `INSERT INTO order_items (id, order_id, product_id, variant_id, product_name, variant_name, image_url, unit_price, quantity) VALUES (1, 1, 1, 1, 'Gạo ST25 Ông Cua Chính Hãng Túi 5kg - Hạt Dài Thơm Dẻo', 'Túi 5kg', 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80', 185000, 1);`
  );
  lines.push(
    `INSERT INTO order_items (id, order_id, product_id, variant_id, product_name, variant_name, image_url, unit_price, quantity) VALUES (2, 1, 7, 13, 'Thùng 30 Gói Mì Hảo Hảo Tôm Chua Cay 75g - Chính Hãng Acecook', 'Thùng 30 gói Tôm Chua Cay', 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=600&q=80', 112000, 1);`
  );
  lines.push(
    `INSERT INTO reviews (id, product_id, order_id, user_id, rating, comment, images_json, created_at) VALUES (1, 1, 1, 4, 5, 'Gạo rất thơm dẻo, cô chủ tạp hóa giao siêu nhanh chỉ 15 phút tới tận cổng!', '["https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&q=80"]', ${now - 2 * day});`
  );

  // 13. Sample Conversations & Messages (USER <-> VENDOR & VENDOR <-> ADMIN)
  lines.push(
    `INSERT INTO conversations (id, type, user_id, shop_id, admin_id, last_message_text, last_message_at, created_at) VALUES (1, 'USER_VENDOR', 4, 1, NULL, 'Dạ gạo ST25 mới về sáng nay luôn ạ, anh đặt em giao liền!', ${now - 3600 * 1000}, ${now - 2 * 3600 * 1000});`
  );
  lines.push(
    `INSERT INTO messages (id, conversation_id, sender_id, sender_role, message_type, content, is_read, created_at) VALUES (1, 1, 4, 'USER', 'TEXT', 'Chị ơi gạo ST25 hôm nay có hàng mới không ạ?', 1, ${now - 2 * 3600 * 1000});`
  );
  lines.push(
    `INSERT INTO messages (id, conversation_id, sender_id, sender_role, message_type, content, is_read, created_at) VALUES (2, 1, 2, 'VENDOR', 'TEXT', 'Dạ gạo ST25 mới về sáng nay luôn ạ, anh đặt em giao liền!', 0, ${now - 3600 * 1000});`
  );

  lines.push(
    `INSERT INTO conversations (id, type, user_id, shop_id, admin_id, last_message_text, last_message_at, created_at) VALUES (2, 'VENDOR_ADMIN', NULL, 1, 1, 'Chào shop! Nếu nâng cấp lên Gói Độc Quyền Xã sẽ được ghim Top 1-3 và tặng banner trang chủ nhé.', ${now - 1800 * 1000}, ${now - 4 * 3600 * 1000});`
  );
  lines.push(
    `INSERT INTO messages (id, conversation_id, sender_id, sender_role, message_type, content, is_read, created_at) VALUES (3, 2, 2, 'VENDOR', 'TEXT', 'Admin ơi mình vừa chuyển khoản mua thêm 10 lượt Đẩy Top SEO, nhờ duyệt giúp nhé!', 1, ${now - 4 * 3600 * 1000});`
  );
  lines.push(
    `INSERT INTO messages (id, conversation_id, sender_id, sender_role, message_type, content, is_read, created_at) VALUES (4, 2, 1, 'ADMIN', 'TEXT', 'Chào shop! Nếu nâng cấp lên Gói Độc Quyền Xã sẽ được ghim Top 1-3 và tặng banner trang chủ nhé.', 0, ${now - 1800 * 1000});`
  );

  const seedSqlPath = path.resolve(process.cwd(), 'migrations', 'seed.sql');
  fs.writeFileSync(seedSqlPath, lines.join('\n'), 'utf8');
  console.log(`Generated ${seedSqlPath}`);

  const isRemote = process.argv.includes('--remote');
  const isLocal = process.argv.includes('--local');

  if (isLocal || isRemote) {
    const flag = isRemote ? '--remote' : '--local';
    const cmd = `npx wrangler d1 execute shopee_hyperlocal_db ${flag} --file=./migrations/seed.sql`;
    console.log(`Executing: ${cmd}`);
    execSync(cmd, { stdio: 'inherit' });
    console.log('Seed completed successfully!');
  }
}

generateSeedSql().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
