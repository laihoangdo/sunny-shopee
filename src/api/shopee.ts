import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import type { AppEnv } from '../types';
import {
  getDb,
  marketSyncLogs,
  products,
  productVariants,
  shopMarketplaceConnections,
} from '../db';
import { requireRole } from './middleware';
import { checkProductQuotaResponse, ensureFreshShopPlan } from './middlewares/planGuard';
import {
  buildShopeeOAuthUrl,
  exchangeShopeeAuthCode,
  fetchShopeeRemoteProducts,
  getShopeePlatformAndConfig,
  isEffectiveMockMode,
} from './services/shopeeOpenApi';
import { calculateBaseSeoScore, slugify } from '../lib/seo';
import { invalidateWardCache } from '../lib/cache';

const shopeeApi = new Hono<AppEnv>();

// 1. Get current Shopee connection & environment status
shopeeApi.get('/seller/shopee/connection', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const db = getDb(c.env.DB);

  const [planState, { platform, config }, [conn]] = await Promise.all([
    ensureFreshShopPlan(db, user.shopId),
    getShopeePlatformAndConfig(db),
    db
      .select()
      .from(shopMarketplaceConnections)
      .where(
        and(
          eq(shopMarketplaceConnections.shopId, user.shopId),
          eq(shopMarketplaceConnections.platformCode, 'SHOPEE')
        )
      )
      .limit(1),
  ]);

  return c.json({
    platformEnabled: platform?.isEnabled === 1,
    requiresProPlan: platform?.requiresProPlan === 1,
    envMode: isEffectiveMockMode(config) ? 'MOCK_DEMO' : config.SHOPEE_ENV,
    connection: conn && conn.status !== 'DISCONNECTED' ? conn : null,
    quota: planState
      ? {
          used: planState.currentProductCount,
          max: planState.shop.maxProducts,
          packageTier: planState.shop.packageTier,
          planName: planState.plan?.name || 'Gói Cơ bản',
        }
      : null,
  });
});

// 2. Generate signed Shopee OAuth Authorization URL (HMAC-SHA256)
shopeeApi.get('/seller/shopee/auth-url', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const shopUrl = c.req.query('shopUrl')?.trim() || 'https://shopee.vn/taphoadiaphuong';
  const db = getDb(c.env.DB);

  const [planState, { platform, config }] = await Promise.all([
    ensureFreshShopPlan(db, user.shopId),
    getShopeePlatformAndConfig(db),
  ]);

  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  if (!platform || !platform.isEnabled) {
    return c.json({ error: 'Kết nối Shopee đang tạm khóa bảo trì bởi Quản trị viên.' }, 403);
  }
  if (platform.requiresProPlan && planState.shop.packageTier < 1) {
    const msg = 'Kết nối Shopee Open API yêu cầu Gói Tạp Hóa Pro hoặc Độc Quyền Xã!';
    return c.json({ code: 'PRO_REQUIRED', message: msg, error: msg }, 403);
  }

  const origin = new URL(c.req.url).origin;
  const auth = await buildShopeeOAuthUrl({
    config,
    origin,
    localShopId: user.shopId,
    externalShopUrl: shopUrl,
  });

  return c.json(auth);
});

// 3. Shopee OAuth Callback -> Exchange code for tokens & save connection
shopeeApi.get('/shopee/callback', async (c) => {
  const code = c.req.query('code') || '';
  const externalShopId = c.req.query('shop_id') || '';
  const localShopIdParam = Number(c.req.query('local_shop_id') || 0);
  const shopUrl = c.req.query('shop_url') || `https://shopee.vn/shop/${externalShopId}`;
  const user = c.get('user');
  const localShopId = localShopIdParam || user?.shopId || 0;

  if (!code || !externalShopId || !localShopId) {
    return c.redirect('/seller/multi-market?shopee_error=missing_oauth_params', 302);
  }

  const db = getDb(c.env.DB);
  const { config } = await getShopeePlatformAndConfig(db);

  try {
    const tokenRes = await exchangeShopeeAuthCode({
      config,
      code,
      externalShopId,
      externalShopUrl: shopUrl,
    });

    const now = Date.now();
    const [existing] = await db
      .select()
      .from(shopMarketplaceConnections)
      .where(
        and(
          eq(shopMarketplaceConnections.shopId, localShopId),
          eq(shopMarketplaceConnections.platformCode, 'SHOPEE')
        )
      )
      .limit(1);

    if (existing) {
      await db
        .update(shopMarketplaceConnections)
        .set({
          externalShopId,
          externalShopName: tokenRes.externalShopName,
          externalShopUrl: shopUrl,
          accessToken: tokenRes.accessToken,
          refreshToken: tokenRes.refreshToken,
          tokenExpiresAt: tokenRes.tokenExpiresAt,
          status: 'CONNECTED',
          updatedAt: now,
        })
        .where(eq(shopMarketplaceConnections.id, existing.id));
    } else {
      await db.insert(shopMarketplaceConnections).values({
        shopId: localShopId,
        platformCode: 'SHOPEE',
        externalShopId,
        externalShopName: tokenRes.externalShopName,
        externalShopUrl: shopUrl,
        accessToken: tokenRes.accessToken,
        refreshToken: tokenRes.refreshToken,
        tokenExpiresAt: tokenRes.tokenExpiresAt,
        autoSyncStock: 1,
        lastSyncedAt: null,
        status: 'CONNECTED',
        createdAt: now,
        updatedAt: now,
      });
    }

    return c.redirect('/seller/multi-market?connected=shopee', 302);
  } catch (err: any) {
    const msg = encodeURIComponent(err?.message || 'oauth_failed');
    return c.redirect(`/seller/multi-market?shopee_error=${msg}`, 302);
  }
});

// 4. Toggle Auto 2-Way Stock Sync
shopeeApi.patch('/seller/shopee/auto-sync', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { autoSyncStock } = await c.req.json<{ autoSyncStock: boolean }>();
  const db = getDb(c.env.DB);

  await db
    .update(shopMarketplaceConnections)
    .set({ autoSyncStock: autoSyncStock ? 1 : 0, updatedAt: Date.now() })
    .where(
      and(
        eq(shopMarketplaceConnections.shopId, user.shopId),
        eq(shopMarketplaceConnections.platformCode, 'SHOPEE')
      )
    );
  return c.json({ ok: true, autoSyncStock: !!autoSyncStock });
});

// 5. Disconnect Shopee Shop
shopeeApi.delete('/seller/shopee/connection', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const db = getDb(c.env.DB);

  await db
    .update(shopMarketplaceConnections)
    .set({ status: 'DISCONNECTED', accessToken: '', refreshToken: '', updatedAt: Date.now() })
    .where(
      and(
        eq(shopMarketplaceConnections.shopId, user.shopId),
        eq(shopMarketplaceConnections.platformCode, 'SHOPEE')
      )
    );
  return c.json({ ok: true });
});

// 6. Fetch Remote Products from Connected Shopee Shop + Diff with Local Catalog
shopeeApi.get('/seller/shopee/remote-products', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const db = getDb(c.env.DB);

  const [planState, { platform, config }, [conn]] = await Promise.all([
    ensureFreshShopPlan(db, user.shopId),
    getShopeePlatformAndConfig(db),
    db
      .select()
      .from(shopMarketplaceConnections)
      .where(
        and(
          eq(shopMarketplaceConnections.shopId, user.shopId),
          eq(shopMarketplaceConnections.platformCode, 'SHOPEE'),
          eq(shopMarketplaceConnections.status, 'CONNECTED')
        )
      )
      .limit(1),
  ]);

  if (!platform || !platform.isEnabled) {
    return c.json({ error: 'Kết nối Shopee đang tạm khóa bảo trì.' }, 403);
  }
  if (!conn) {
    return c.json({ error: 'Bạn chưa kết nối Shop Shopee. Vui lòng đăng nhập ủy quyền trước!' }, 400);
  }

  const [remoteProducts, localProducts] = await Promise.all([
    fetchShopeeRemoteProducts({ config, connection: conn }),
    db
      .select()
      .from(products)
      .where(and(eq(products.shopId, user.shopId), eq(products.externalPlatform, 'SHOPEE'))),
  ]);

  const localByExtId = new Map(localProducts.map((p) => [p.externalItemId, p]));

  const items = remoteProducts.map((rp) => {
    const local = localByExtId.get(rp.item_id);
    let syncState: 'NOT_IMPORTED' | 'SYNCED' | 'STOCK_DIFF' = 'NOT_IMPORTED';
    if (local) {
      syncState =
        local.stock !== rp.stock || local.price !== rp.price ? 'STOCK_DIFF' : 'SYNCED';
    }
    return {
      ...rp,
      syncState,
      localProductId: local?.id ?? null,
      localStock: local?.stock ?? null,
      localPrice: local?.price ?? null,
      lastSyncedAt: local?.lastSyncedAt ?? null,
    };
  });

  return c.json({
    connection: conn,
    envMode: isEffectiveMockMode(config) ? 'MOCK_DEMO' : config.SHOPEE_ENV,
    items,
    quota: planState
      ? {
          used: planState.currentProductCount,
          max: planState.shop.maxProducts,
          packageTier: planState.shop.packageTier,
          planName: planState.plan?.name || 'Gói Cơ bản',
        }
      : null,
  });
});

// 7. Import Selected Remote Shopee Products (STRICT PLAN QUOTA ENFORCED)
shopeeApi.post('/seller/shopee/import', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const body = await c.req.json<{
    itemIds: string[];
    categoryId?: number;
    priceAdjustPct?: number;
    mirrorToR2?: boolean;
  }>();

  const selectedIds = Array.from(new Set((body.itemIds || []).map(String))).filter(Boolean);
  if (selectedIds.length === 0) {
    return c.json({ error: 'Vui lòng chọn ít nhất 1 sản phẩm từ Shopee để kéo về.' }, 400);
  }

  const db = getDb(c.env.DB);
  const [planState, { platform, config }, [conn]] = await Promise.all([
    ensureFreshShopPlan(db, user.shopId),
    getShopeePlatformAndConfig(db),
    db
      .select()
      .from(shopMarketplaceConnections)
      .where(
        and(
          eq(shopMarketplaceConnections.shopId, user.shopId),
          eq(shopMarketplaceConnections.platformCode, 'SHOPEE'),
          eq(shopMarketplaceConnections.status, 'CONNECTED')
        )
      )
      .limit(1),
  ]);

  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { shop } = planState;

  if (!platform || !platform.isEnabled) {
    return c.json({ error: 'Nền tảng Shopee đang bảo trì bởi Quản trị viên.' }, 403);
  }
  if (platform.requiresProPlan && shop.packageTier < 1) {
    const msg = 'Đồng bộ từ Shopee yêu cầu Gói Tạp Hóa Pro hoặc Độc Quyền Xã!';
    return c.json({ code: 'PRO_REQUIRED', message: msg, error: msg }, 403);
  }
  if (!shop.legalAcceptedAt) {
    return c.json(
      { error: 'Vui lòng xác nhận Cam kết Pháp lý tại Dashboard Đại lý trước khi đăng sản phẩm.' },
      403
    );
  }
  if (!conn) {
    return c.json({ error: 'Chưa kết nối Shop Shopee.' }, 400);
  }

  const [remoteProducts, existingLocal] = await Promise.all([
    fetchShopeeRemoteProducts({ config, connection: conn }),
    db
      .select()
      .from(products)
      .where(and(eq(products.shopId, shop.id), eq(products.externalPlatform, 'SHOPEE'))),
  ]);

  const existingByExtId = new Map(existingLocal.map((p) => [p.externalItemId, p]));
  const chosenRemote = remoteProducts.filter((rp) => selectedIds.includes(rp.item_id));
  const brandNewItems = chosenRemote.filter((rp) => !existingByExtId.has(rp.item_id));

  // STRICT QUOTA CHECK for newly created products
  const quotaErr = checkProductQuotaResponse(c, planState, brandNewItems.length);
  if (quotaErr) return quotaErr;

  const pct = Number(body.priceAdjustPct || 0);
  const adjustPrice = (raw: number) => Math.max(1000, Math.round(raw * (1 + pct / 100)));
  const now = Date.now();
  let importedCount = 0;
  let updatedCount = 0;

  for (const rp of chosenRemote) {
    const existing = existingByExtId.get(rp.item_id);
    const finalPrice = adjustPrice(rp.price);

    if (existing) {
      await db
        .update(products)
        .set({
          name: rp.item_name,
          price: finalPrice,
          originalPrice: rp.original_price,
          stock: rp.stock,
          lastSyncedAt: now,
          syncStatus: 'SYNCED',
          updatedAt: now,
        })
        .where(eq(products.id, existing.id));
      updatedCount++;
      continue;
    }

    let finalImg = rp.image_url;
    if (body.mirrorToR2 && finalImg.startsWith('http')) {
      try {
        const imgRes = await fetch(finalImg);
        if (imgRes.ok) {
          const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
          if (contentType.startsWith('image/')) {
            const ext = contentType.includes('webp')
              ? 'webp'
              : contentType.includes('png')
                ? 'png'
                : 'jpg';
            const key = `shopee-sync/${shop.id}-${rp.item_id}-${now.toString(36)}.${ext}`;
            await c.env.BUCKET.put(key, await imgRes.arrayBuffer(), {
              httpMetadata: { contentType, cacheControl: 'public, max-age=31536000' },
            });
            finalImg = `/api/media/${key}`;
          }
        }
      } catch {
        // fallback to remote image URL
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
        categoryId: Number(body.categoryId || 1),
        provinceId: shop.provinceId,
        districtId: shop.districtId,
        wardId: shop.wardId,
        name: rp.item_name,
        slug: `${slugify(rp.item_name)}-${now.toString().slice(-4)}-${importedCount}`,
        description: rp.description,
        imagesJson: JSON.stringify([finalImg]),
        price: finalPrice,
        originalPrice: rp.original_price,
        stock: rp.stock,
        isPinned: shop.isPinned,
        packageTier: shop.packageTier,
        seoScore,
        syncSource: 'SHOPEE',
        syncExternalUrl: `${conn.externalShopUrl}/item/${rp.item_id}`,
        externalPlatform: 'SHOPEE',
        externalItemId: rp.item_id,
        lastSyncedAt: now,
        syncStatus: 'SYNCED',
        isActive: 1,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    for (const m of rp.models) {
      await db.insert(productVariants).values({
        productId: created.id,
        name: m.model_name,
        sku: m.model_sku,
        price: adjustPrice(m.price),
        stock: m.stock,
        imageUrl: finalImg,
        externalModelId: m.model_id,
        lastSyncedAt: now,
      });
    }

    importedCount++;
  }

  await Promise.all([
    db
      .update(shopMarketplaceConnections)
      .set({ lastSyncedAt: now, updatedAt: now })
      .where(eq(shopMarketplaceConnections.id, conn.id)),
    db.insert(marketSyncLogs).values({
      shopId: shop.id,
      platformCode: 'SHOPEE',
      sourceUrl: conn.externalShopUrl || `shopee://${conn.externalShopId}`,
      importedCount: importedCount + updatedCount,
      status: 'SUCCESS',
      createdAt: now,
    }),
    invalidateWardCache(c.env.CACHE_KV, shop.provinceId, shop.districtId, shop.wardId),
  ]);

  return c.json({ ok: true, importedCount, updatedCount }, 201);
});

// 8. Sync Stock & Price Now (Single Product or All Synced Shopee Products)
shopeeApi.post('/seller/shopee/sync-stock', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const body = await c.req.json<{ productId?: number }>().catch(() => ({} as { productId?: number }));
  const db = getDb(c.env.DB);

  const [{ platform, config }, [conn]] = await Promise.all([
    getShopeePlatformAndConfig(db),
    db
      .select()
      .from(shopMarketplaceConnections)
      .where(
        and(
          eq(shopMarketplaceConnections.shopId, user.shopId),
          eq(shopMarketplaceConnections.platformCode, 'SHOPEE'),
          eq(shopMarketplaceConnections.status, 'CONNECTED')
        )
      )
      .limit(1),
  ]);

  if (!platform || !platform.isEnabled) {
    return c.json({ error: 'Nền tảng Shopee đang bảo trì.' }, 403);
  }
  if (!conn) return c.json({ error: 'Chưa kết nối Shop Shopee.' }, 400);

  const remoteList = await fetchShopeeRemoteProducts({ config, connection: conn });
  const remoteMap = new Map(remoteList.map((r) => [r.item_id, r]));

  const localQueryFilters = [
    eq(products.shopId, user.shopId),
    eq(products.externalPlatform, 'SHOPEE'),
  ];
  if (body.productId) {
    localQueryFilters.push(eq(products.id, Number(body.productId)));
  }

  const localProds = await db
    .select()
    .from(products)
    .where(and(...localQueryFilters));

  const now = Date.now();
  let updatedCount = 0;

  for (const lp of localProds) {
    if (!lp.externalItemId) continue;
    const remote = remoteMap.get(lp.externalItemId);
    if (!remote) continue;

    await db
      .update(products)
      .set({
        price: remote.price,
        stock: remote.stock,
        lastSyncedAt: now,
        syncStatus: 'SYNCED',
        updatedAt: now,
      })
      .where(eq(products.id, lp.id));

    const localVars = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, lp.id));

    for (const lv of localVars) {
      const rm = remote.models.find((m) => m.model_id === lv.externalModelId);
      if (rm) {
        await db
          .update(productVariants)
          .set({ price: rm.price, stock: rm.stock, lastSyncedAt: now })
          .where(eq(productVariants.id, lv.id));
      }
    }
    updatedCount++;
  }

  await db
    .update(shopMarketplaceConnections)
    .set({ lastSyncedAt: now, updatedAt: now })
    .where(eq(shopMarketplaceConnections.id, conn.id));

  return c.json({ ok: true, updatedCount, syncedAt: now });
});

export default shopeeApi;
