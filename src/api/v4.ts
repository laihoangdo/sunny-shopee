import { Hono } from 'hono';
import { and, between, desc, eq, like, or, sql } from 'drizzle-orm';
import type { AppEnv } from '../types';
import {
  districts,
  getDb,
  localServices,
  marketPlatforms,
  marketSyncLogs,
  products,
  productVariants,
  shops,
  users,
  wards,
} from '../db';
import { requireRole } from './middleware';
import { checkProductQuotaResponse, ensureFreshShopPlan } from './middlewares/planGuard';
import { getBoundingBox, haversineKm } from '../lib/geo';
import { calculateBaseSeoScore, slugify } from '../lib/seo';
import { invalidateWardCache } from '../lib/cache';
import { maskPhone } from '../lib/revenueShare';

const v4 = new Hono<AppEnv>();

function parseImages(json: string | null | undefined): string[] {
  try {
    const arr = JSON.parse(json || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

// =========================================================================
// 1. ADMIN MULTI-MARKET PLATFORM INTEGRATIONS (/api/admin/platforms)
// =========================================================================
v4.get('/admin/platforms', requireRole('ADMIN'), async (c) => {
  const db = getDb(c.env.DB);
  const [platforms, logs] = await Promise.all([
    db.select().from(marketPlatforms),
    db
      .select({
        log: marketSyncLogs,
        shopName: shops.name,
      })
      .from(marketSyncLogs)
      .innerJoin(shops, eq(marketSyncLogs.shopId, shops.id))
      .orderBy(desc(marketSyncLogs.createdAt))
      .limit(50),
  ]);

  return c.json({
    platforms,
    logs: logs.map((r) => ({ ...r.log, shopName: r.shopName })),
  });
});

v4.patch('/admin/platforms/:id', requireRole('ADMIN'), async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json<{
    isEnabled?: boolean | number;
    requiresProPlan?: boolean | number;
    syncMode?: 'LINK_PARSER' | 'CSV_IMPORT' | 'OFFICIAL_API';
    apiConfigJson?: string;
  }>();
  const db = getDb(c.env.DB);

  await db
    .update(marketPlatforms)
    .set({
      ...(body.isEnabled !== undefined ? { isEnabled: body.isEnabled ? 1 : 0 } : {}),
      ...(body.requiresProPlan !== undefined
        ? { requiresProPlan: body.requiresProPlan ? 1 : 0 }
        : {}),
      ...(body.syncMode ? { syncMode: body.syncMode } : {}),
      ...(body.apiConfigJson !== undefined ? { apiConfigJson: body.apiConfigJson } : {}),
      updatedAt: Date.now(),
    })
    .where(eq(marketPlatforms.id, id));

  return c.json({ ok: true });
});

// =========================================================================
// 2. SELLER MULTI-MARKET SYNC (LINK PARSER, CSV IMPORT, R2 MIRROR, CONFIRM)
// =========================================================================
v4.get('/seller/sync/platforms', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const db = getDb(c.env.DB);

  const [planState, platforms, logs] = await Promise.all([
    ensureFreshShopPlan(db, user.shopId),
    db.select().from(marketPlatforms),
    db
      .select()
      .from(marketSyncLogs)
      .where(eq(marketSyncLogs.shopId, user.shopId))
      .orderBy(desc(marketSyncLogs.createdAt))
      .limit(20),
  ]);

  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  return c.json({
    shop: planState.shop,
    platforms,
    logs,
    quota: {
      used: planState.currentProductCount,
      max: planState.shop.maxProducts,
      packageTier: planState.shop.packageTier,
      planName: planState.plan?.name || 'Gói Cơ bản',
      planExpiresAt: planState.shop.planExpiresAt,
    },
  });
});

function detectPlatformFromUrl(url: string): 'SHOPEE' | 'TIKTOK' | 'LAZADA' | 'ZALO_SHOP' {
  const lower = url.toLowerCase();
  if (lower.includes('tiktok')) return 'TIKTOK';
  if (lower.includes('lazada')) return 'LAZADA';
  if (lower.includes('zalo')) return 'ZALO_SHOP';
  return 'SHOPEE';
}

function titleFromUrlSlug(url: string, platform: string): string {
  try {
    const u = new URL(url);
    const rawSlug = decodeURIComponent(u.pathname)
      .split('/')
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)[0];
    if (rawSlug) {
      const cleaned = rawSlug
        .replace(/-i\.\d+\.\d+.*$/, '')
        .replace(/\.html$/, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      if (cleaned.length > 4) {
        return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
      }
    }
  } catch {
    // ignore
  }
  return `Sản phẩm nhập từ ${platform}`;
}

async function parseSingleProductUrl(url: string, platformCode: string) {
  const fallbackName = titleFromUrlSlug(url, platformCode);
  let title = fallbackName;
  let description = `Sản phẩm đồng bộ từ ${platformCode} — giao nhanh địa phương 15 phút.`;
  let imageUrl = 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=80';
  let price = 99000;
  let parsedLive = false;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ChoXaBot/1.0; +https://choxa.vn)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);

    if (res.ok) {
      const html = (await res.text()).slice(0, 120000);
      const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1];
      const ogDesc = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1];
      const ogImg = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1];
      const metaPrice = html.match(/<meta[^>]+property=["']product:price:amount["'][^>]+content=["']([\d.]+)["']/i)?.[1];

      if (ogTitle && !ogTitle.toLowerCase().includes('captcha') && !ogTitle.toLowerCase().includes('login')) {
        title = ogTitle.trim();
        parsedLive = true;
      }
      if (ogDesc) description = ogDesc.trim();
      if (ogImg && ogImg.startsWith('http')) imageUrl = ogImg.trim();
      if (metaPrice && Number(metaPrice) > 1000) price = Math.round(Number(metaPrice));
    }
  } catch {
    // Graceful fallback when external platform blocks Edge fetch with anti-bot
  }

  return {
    name: title,
    description,
    price,
    originalPrice: Math.round(price * 1.15),
    stock: 30,
    sku: `${platformCode.slice(0, 3)}-${Math.floor(1000 + Math.random() * 9000)}`,
    variantName: 'Phân loại chuẩn',
    imageUrl,
    sourceUrl: url,
    platformCode,
    parsedLive,
  };
}

v4.post('/seller/sync/parse-links', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { platformCode, urls } = await c.req.json<{ platformCode: string; urls: string[] }>();

  const db = getDb(c.env.DB);
  const [planState, [platform]] = await Promise.all([
    ensureFreshShopPlan(db, user.shopId),
    db
      .select()
      .from(marketPlatforms)
      .where(eq(marketPlatforms.code, platformCode as any))
      .limit(1),
  ]);
  const shop = planState?.shop;

  if (!platform || !platform.isEnabled) {
    return c.json({ error: 'Nền tảng này đang bảo trì hoặc bị tắt bởi Quản trị viên.' }, 403);
  }
  if (platform.requiresProPlan && (shop?.packageTier || 0) < 1) {
    const msg = `Đồng bộ từ ${platform.name} yêu cầu Gói Tạp Hóa Pro hoặc Độc Quyền Xã. Vui lòng nâng cấp!`;
    return c.json({ error: msg, message: msg, code: 'PRO_REQUIRED' }, 403);
  }

  const cleanUrls = (urls || [])
    .map((u) => u.trim())
    .filter((u) => u.startsWith('http://') || u.startsWith('https://'))
    .slice(0, 15);

  if (cleanUrls.length === 0) {
    return c.json({ error: 'Vui lòng dán ít nhất 1 đường link sản phẩm hợp lệ (https://...)' }, 400);
  }

  const items = await Promise.all(
    cleanUrls.map((u) => parseSingleProductUrl(u, platformCode || detectPlatformFromUrl(u)))
  );

  return c.json({ items });
});

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

v4.post('/seller/sync/import-csv', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { platformCode, csvText } = await c.req.json<{ platformCode: string; csvText: string }>();

  const db = getDb(c.env.DB);
  const [planState, [platform]] = await Promise.all([
    ensureFreshShopPlan(db, user.shopId),
    db
      .select()
      .from(marketPlatforms)
      .where(eq(marketPlatforms.code, platformCode as any))
      .limit(1),
  ]);
  const shop = planState?.shop;

  if (!platform || !platform.isEnabled) {
    return c.json({ error: 'Nền tảng này đang bảo trì bởi Quản trị viên.' }, 403);
  }
  if (platform.requiresProPlan && (shop?.packageTier || 0) < 1) {
    const msg = `Import CSV từ ${platform.name} yêu cầu Gói Pro/VIP.`;
    return c.json({ error: msg, message: msg, code: 'PRO_REQUIRED' }, 403);
  }

  const lines = (csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return c.json({ error: 'File CSV cần có dòng tiêu đề và ít nhất 1 dòng sản phẩm' }, 400);
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (keywords: string[]) =>
    headers.findIndex((h) => keywords.some((k) => h.includes(k)));

  const nameIdx = Math.max(0, findCol(['name', 'tên', 'product', 'san pham']));
  const priceIdx = findCol(['price', 'giá', 'gia']);
  const stockIdx = findCol(['stock', 'kho', 'tồn', 'ton', 'qty']);
  const skuIdx = findCol(['sku', 'mã', 'ma']);
  const imgIdx = findCol(['image', 'ảnh', 'anh', 'img', 'photo']);
  const descIdx = findCol(['desc', 'mô tả', 'mo ta']);

  const items = [];
  for (let i = 1; i < Math.min(lines.length, 51); i++) {
    const cols = parseCsvLine(lines[i]);
    const name = cols[nameIdx];
    if (!name) continue;
    const rawPrice = Number(String(cols[priceIdx] || '99000').replace(/[^\d]/g, '')) || 99000;
    const stock = Number(String(cols[stockIdx] || '20').replace(/[^\d]/g, '')) || 20;
    const sku = cols[skuIdx] || `${platformCode.slice(0, 3)}-${i}`;
    const imageUrl =
      cols[imgIdx] && cols[imgIdx].startsWith('http')
        ? cols[imgIdx]
        : 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=80';
    const description =
      cols[descIdx] || `Sản phẩm đồng bộ từ file ${platform.name} Seller Center.`;

    items.push({
      name,
      description,
      price: rawPrice,
      originalPrice: Math.round(rawPrice * 1.15),
      stock,
      sku,
      variantName: 'Tiêu chuẩn',
      imageUrl,
      sourceUrl: `csv://${platformCode.toLowerCase()}/${sku}`,
      platformCode,
    });
  }

  return c.json({ items });
});

// Confirm Staging Preview -> Mirror images to R2 + Bulk Create Products + Log Sync
v4.post('/seller/sync/confirm', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { platformCode, categoryId, mirrorToR2, items } = await c.req.json<{
    platformCode: string;
    categoryId: number;
    mirrorToR2?: boolean;
    items: Array<{
      name: string;
      description?: string;
      price: number;
      originalPrice?: number;
      stock: number;
      sku?: string;
      variantName?: string;
      imageUrl?: string;
      sourceUrl?: string;
    }>;
  }>();

  const db = getDb(c.env.DB);
  const [planState, [platform]] = await Promise.all([
    ensureFreshShopPlan(db, user.shopId),
    db
      .select()
      .from(marketPlatforms)
      .where(eq(marketPlatforms.code, platformCode as any))
      .limit(1),
  ]);

  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { shop } = planState;

  if (platform && !platform.isEnabled) {
    return c.json({ error: 'Nền tảng này đang bảo trì bởi Quản trị viên.' }, 403);
  }
  if (platform && platform.requiresProPlan && shop.packageTier < 1) {
    const msg = `Đồng bộ từ ${platform.name} yêu cầu Gói Tạp Hóa Pro hoặc VIP.`;
    return c.json({ error: msg, message: msg, code: 'PRO_REQUIRED' }, 403);
  }
  if (!shop.legalAcceptedAt) {
    return c.json(
      { error: 'Vui lòng xác nhận Cam kết Pháp lý tại Dashboard Đại lý trước khi đăng sản phẩm.' },
      403
    );
  }

  const quotaErr = checkProductQuotaResponse(c, planState, items.length);
  if (quotaErr) return quotaErr;

  const now = Date.now();
  let importedCount = 0;

  for (const item of items) {
    if (!item.name?.trim()) continue;
    let finalImageUrl =
      item.imageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=80';

    // Mirror external image into Cloudflare R2 when requested
    if (mirrorToR2 && finalImageUrl.startsWith('http')) {
      try {
        const imgRes = await fetch(finalImageUrl);
        if (imgRes.ok) {
          const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
          if (contentType.startsWith('image/')) {
            const ext = contentType.includes('webp')
              ? 'webp'
              : contentType.includes('png')
                ? 'png'
                : 'jpg';
            const key = `sync/${shop.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
            await c.env.BUCKET.put(key, await imgRes.arrayBuffer(), {
              httpMetadata: { contentType, cacheControl: 'public, max-age=31536000' },
            });
            finalImageUrl = `/api/media/${key}`;
          }
        }
      } catch {
        // fallback to external URL
      }
    }

    const seoScore = calculateBaseSeoScore({
      isPinned: shop.isPinned,
      boostLevel: 0,
      packageTier: shop.packageTier,
      salesCount: 0,
    });

    const [created] = await db
      .insert(products)
      .values({
        shopId: shop.id,
        categoryId: Number(categoryId || 1),
        provinceId: shop.provinceId,
        districtId: shop.districtId,
        wardId: shop.wardId,
        name: item.name.trim(),
        slug: `${slugify(item.name)}-${now.toString().slice(-4)}-${importedCount}`,
        description: item.description?.trim() || '',
        imagesJson: JSON.stringify([finalImageUrl]),
        price: Number(item.price || 50000),
        originalPrice: item.originalPrice ? Number(item.originalPrice) : null,
        stock: Number(item.stock || 20),
        isPinned: shop.isPinned,
        packageTier: shop.packageTier,
        seoScore,
        syncSource: platformCode,
        syncExternalUrl: item.sourceUrl || null,
        isActive: 1,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await db.insert(productVariants).values({
      productId: created.id,
      name: item.variantName || 'Tiêu chuẩn',
      sku: item.sku || `SYNC-${created.id}`,
      price: created.price,
      stock: created.stock,
      imageUrl: finalImageUrl,
    });

    importedCount++;
  }

  await db.insert(marketSyncLogs).values({
    shopId: shop.id,
    platformCode,
    sourceUrl: items[0]?.sourceUrl || 'batch-sync',
    importedCount,
    status: 'SUCCESS',
    createdAt: now,
  });

  await invalidateWardCache(c.env.CACHE_KV, shop.provinceId, shop.districtId, shop.wardId);
  return c.json({ ok: true, importedCount }, 201);
});

// =========================================================================
// 3. GPS "NEAR ME" APIs (BOUNDING BOX D1 FILTER + HAVERSINE SORT)
// =========================================================================
v4.get('/products/nearby', async (c) => {
  const lat = Number(c.req.query('lat') || 21.1408);
  const lng = Number(c.req.query('lng') || 105.8475);
  const radiusKm = Math.min(50, Math.max(0.5, Number(c.req.query('radius_km') || 10)));
  const q = c.req.query('q')?.trim() || '';
  const categoryId = Number(c.req.query('categoryId') || 0);
  const freeshipOnly = c.req.query('freeship') === '1';
  const sort = c.req.query('sort') || 'nearest';
  const now = Date.now();
  const db = getDb(c.env.DB);

  const box = getBoundingBox(lat, lng, radiusKm);
  const filters = [
    eq(products.isActive, 1),
    eq(shops.kycStatus, 'APPROVED'),
    between(shops.latitude, box.minLat, box.maxLat),
    between(shops.longitude, box.minLng, box.maxLng),
  ];
  if (q) filters.push(or(like(products.name, `%${q}%`), like(products.description, `%${q}%`))!);
  if (categoryId) filters.push(eq(products.categoryId, categoryId));

  const rows = await db
    .select({
      id: products.id,
      shopId: products.shopId,
      categoryId: products.categoryId,
      name: products.name,
      slug: products.slug,
      imagesJson: products.imagesJson,
      price: products.price,
      originalPrice: products.originalPrice,
      stock: products.stock,
      salesCount: products.salesCount,
      ratingAvg: products.ratingAvg,
      ratingCount: products.ratingCount,
      isFlashSale: products.isFlashSale,
      flashSalePrice: products.flashSalePrice,
      isPinned: products.isPinned,
      boostLevel: products.boostLevel,
      boostExpiresAt: products.boostExpiresAt,
      seoScore: products.seoScore,
      syncSource: products.syncSource,
      shopName: shops.name,
      shopBadge: shops.badgeText,
      shopLat: shops.latitude,
      shopLng: shops.longitude,
      shippingFeeWard: shops.shippingFeeWard,
      wardName: wards.name,
      districtName: districts.name,
    })
    .from(products)
    .innerJoin(shops, eq(products.shopId, shops.id))
    .innerJoin(wards, eq(products.wardId, wards.id))
    .innerJoin(districts, eq(products.districtId, districts.id))
    .where(and(...filters))
    .limit(80);

  let results = rows
    .map((p) => {
      const distanceKm = haversineKm(lat, lng, p.shopLat || lat, p.shopLng || lng);
      return {
        ...p,
        images: parseImages(p.imagesJson),
        distanceKm,
        isSponsored:
          p.isPinned === 1 ||
          (p.boostLevel > 0 && (!p.boostExpiresAt || p.boostExpiresAt > now)),
      };
    })
    .filter((p) => p.distanceKm <= radiusKm);

  if (freeshipOnly) {
    results = results.filter((p) => p.shippingFeeWard <= 10000);
  }

  if (sort === 'sales') {
    results.sort((a, b) => b.salesCount - a.salesCount);
  } else if (sort === 'seo') {
    results.sort((a, b) => b.seoScore - a.seoScore || a.distanceKm - b.distanceKm);
  } else {
    results.sort((a, b) => a.distanceKm - b.distanceKm);
  }

  return c.json({
    origin: { lat, lng, radiusKm },
    products: results,
    total: results.length,
  });
});

v4.get('/shops/nearby', async (c) => {
  const lat = Number(c.req.query('lat') || 21.1408);
  const lng = Number(c.req.query('lng') || 105.8475);
  const radiusKm = Math.min(50, Math.max(0.5, Number(c.req.query('radius_km') || 10)));
  const db = getDb(c.env.DB);
  const box = getBoundingBox(lat, lng, radiusKm);

  const rows = await db
    .select({
      shop: shops,
      wardName: wards.name,
      districtName: districts.name,
    })
    .from(shops)
    .innerJoin(wards, eq(shops.wardId, wards.id))
    .innerJoin(districts, eq(shops.districtId, districts.id))
    .where(
      and(
        eq(shops.kycStatus, 'APPROVED'),
        between(shops.latitude, box.minLat, box.maxLat),
        between(shops.longitude, box.minLng, box.maxLng)
      )
    )
    .limit(50);

  const results = rows
    .map((r) => ({
      ...r.shop,
      wardName: r.wardName,
      districtName: r.districtName,
      distanceKm: haversineKm(lat, lng, r.shop.latitude || lat, r.shop.longitude || lng),
    }))
    .filter((s) => s.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return c.json({ shops: results });
});

v4.get('/services/nearby', async (c) => {
  const lat = Number(c.req.query('lat') || 21.1408);
  const lng = Number(c.req.query('lng') || 105.8475);
  const radiusKm = Math.min(50, Math.max(0.5, Number(c.req.query('radius_km') || 15)));
  const category = c.req.query('category') || 'ALL';
  const now = Date.now();
  const db = getDb(c.env.DB);
  const box = getBoundingBox(lat, lng, radiusKm);

  const filters = [
    eq(localServices.status, 'ACTIVE'),
    between(localServices.latitude, box.minLat, box.maxLat),
    between(localServices.longitude, box.minLng, box.maxLng),
  ];
  if (category && category !== 'ALL') {
    filters.push(eq(localServices.category, category as any));
  }

  const rows = await db
    .select({
      sv: localServices,
      providerName: users.fullName,
      wardName: wards.name,
      districtName: districts.name,
    })
    .from(localServices)
    .innerJoin(users, eq(localServices.providerId, users.id))
    .innerJoin(wards, eq(localServices.wardId, wards.id))
    .innerJoin(districts, eq(localServices.districtId, districts.id))
    .where(and(...filters))
    .limit(50);

  const results = rows
    .map((r) => {
      const activePro =
        r.sv.isVerifiedPro === 1 && (!r.sv.planExpiresAt || r.sv.planExpiresAt > now);
      const distanceKm = haversineKm(lat, lng, r.sv.latitude || lat, r.sv.longitude || lng);
      return {
        ...r.sv,
        isVerifiedPro: activePro ? 1 : 0,
        phone: activePro ? r.sv.phone : maskPhone(r.sv.phone),
        phoneUnlocked: activePro,
        images: parseImages(r.sv.imagesJson),
        providerName: r.providerName,
        wardName: r.wardName,
        districtName: r.districtName,
        distanceKm,
      };
    })
    .filter((s) => s.distanceKm <= radiusKm)
    .sort((a, b) => b.isVerifiedPro - a.isVerifiedPro || a.distanceKm - b.distanceKm);

  return c.json({ services: results });
});

export default v4;
