# Chợ Xã — Nền Tảng TMĐT Bản Địa Hóa + B2B SaaS (Cloudflare Free Tier)

Hệ thống thương mại điện tử đa vai trò (`USER` / `VENDOR` / `ADMIN`) tối ưu 100% cho **Cloudflare Free Tier**:
- **Backend:** Hono trên Cloudflare Workers
- **Frontend:** React 19 + Vite + TypeScript + React Router v7 + Tailwind CSS v4 (phục vụ tĩnh qua Workers Assets)
- **Database:** Cloudflare D1 (SQLite) + Drizzle ORM
- **Storage:** Cloudflare R2 (nén ảnh WebP phía client trước khi upload)
- **Auth:** JWT `HttpOnly` Cookie + Web Crypto API (`PBKDF2-SHA256`)

---

## Tài Khoản Test Có Sẵn (Mật khẩu chung: `123456`)
- **Chủ Sàn (ADMIN):** `admin@san.vn` → Tự động vào `/admin`
- **Đại Lý 1 (VENDOR - Gói Pro):** `daily1@san.vn` → Tự động vào `/seller`
- **Đại Lý 2 (VENDOR - Gói Độc Quyền Xã):** `daily2@san.vn` → Tự động vào `/seller`
- **Người Mua (USER):** `user1@san.vn` → Tự động vào `/`

---

## Chạy Local Development

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy migration & seed dữ liệu vào D1 local
npm run db:migrate:local
npm run db:seed:local

# 3. Build frontend & chạy Cloudflare Worker local (http://127.0.0.1:8787)
npm run build
npm run dev:worker
```

---

## Hướng Dẫn Deploy 1-Click Lên Cloudflare Free Tier

```bash
# Bước 1: Đăng nhập Cloudflare CLI
npx wrangler login

# Bước 2: Tạo Database Cloudflare D1
npx wrangler d1 create shopee_hyperlocal_db
# -> Copy `database_id` trả về và dán vào `wrangler.toml` (dòng `database_id = "..."`)

# Bước 3: Tạo Bucket lưu trữ ảnh Cloudflare R2
npx wrangler r2 bucket create shopee-hyperlocal-media

# Bước 4: Đặt JWT_SECRET bảo mật trên Production
npx wrangler secret put JWT_SECRET

# Bước 5: Chạy Migration & Seed dữ liệu mẫu lên D1 Production
npm run db:migrate:remote
npm run db:seed:remote

# Bước 6: Build & Deploy 1 lệnh duy nhất
npm run deploy
```
