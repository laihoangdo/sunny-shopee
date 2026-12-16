import { Hono } from 'hono';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { AppEnv } from '../types';
import {
  banners,
  getDb,
  orderItems,
  orders,
  planTransactions,
  products,
  productVariants,
  shops,
  subscriptionPlans,
  vouchers,
} from '../db';
import { requireRole } from './middleware';
import {
  atomicDeductBoostCredits,
  checkFlashSalePrivilegeResponse,
  checkProductQuotaResponse,
  ensureFreshShopPlan,
} from './middlewares/planGuard';
import { buildVietQrUrl, calculateBaseSeoScore, slugify } from '../lib/seo';
import { invalidateWardCache } from '../lib/cache';
import { rewardCompletedOrder } from '../lib/revenueShare';

const seller = new Hono<AppEnv>();
seller.use('*', requireRole('VENDOR', 'STAFF'));

function parseImages(json: string): string[] {
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function getVendorShop(db: ReturnType<typeof getDb>, shopId: number | null | undefined) {
  if (!shopId) return null;
  const [shop] = await db.select().from(shops).where(eq(shops.id, shopId)).limit(1);
  return shop || null;
}

seller.get('/dashboard', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const planState = await ensureFreshShopPlan(db, user.shopId);
  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { shop, plan: currentPlanObj } = planState;

  const now = Date.now();
  const dayStart = now - 24 * 3600 * 1000;
  const weekStart = now - 7 * 24 * 3600 * 1000;
  const monthStart = now - 30 * 24 * 3600 * 1000;

  const [shopOrders, shopProducts] = await Promise.all([
    db.select().from(orders).where(eq(orders.shopId, shop.id)),
    db.select().from(products).where(eq(products.shopId, shop.id)),
  ]);

  const validOrders = shopOrders.filter((o) => o.status !== 'CANCELLED');
  const revenueToday = validOrders
    .filter((o) => o.createdAt >= dayStart)
    .reduce((s, o) => s + o.totalAmount, 0);
  const revenueWeek = validOrders
    .filter((o) => o.createdAt >= weekStart)
    .reduce((s, o) => s + o.totalAmount, 0);
  const revenueMonth = validOrders
    .filter((o) => o.createdAt >= monthStart)
    .reduce((s, o) => s + o.totalAmount, 0);

  const pendingOrdersCount = shopOrders.filter((o) => o.status === 'PENDING').length;
  const lowStockProducts = shopProducts.filter((p) => p.stock <= 10);

  return c.json({
    shop,
    plan: currentPlanObj,
    stats: {
      revenueToday,
      revenueWeek,
      revenueMonth,
      totalOrders: shopOrders.length,
      pendingOrdersCount,
      productCount: shopProducts.length,
      maxProducts: shop.maxProducts,
      boostCredits: shop.boostCredits,
      broadcastCredits: shop.broadcastCredits,
      maxStaff: planState.maxStaff,
      lowStockCount: lowStockProducts.length,
    },
    lowStockProducts: lowStockProducts.slice(0, 5),
  });
});

// PRODUCTS CRUD + QUOTA ENFORCEMENT
seller.get('/products', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const planState = await ensureFreshShopPlan(db, user.shopId);
  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { shop, plan } = planState;

  const prodRows = await db
    .select()
    .from(products)
    .where(eq(products.shopId, shop.id))
    .orderBy(desc(products.seoScore), desc(products.id));

  const prodIds = prodRows.map((p) => p.id);
  const variants = prodIds.length
    ? await db.select().from(productVariants).where(inArray(productVariants.productId, prodIds))
    : [];

  const varMap = new Map<number, typeof variants>();
  for (const v of variants) {
    const arr = varMap.get(v.productId) || [];
    arr.push(v);
    varMap.set(v.productId, arr);
  }

  return c.json({
    products: prodRows.map((p) => ({
      ...p,
      images: parseImages(p.imagesJson),
      variants: varMap.get(p.id) || [],
    })),
    quota: {
      used: prodRows.length,
      max: shop.maxProducts,
      boostCredits: shop.boostCredits,
      broadcastCredits: shop.broadcastCredits,
      planName: plan?.name || 'Gói Cơ bản',
      packageTier: shop.packageTier,
      planExpiresAt: shop.planExpiresAt,
    },
  });
});

seller.post('/products', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const planState = await ensureFreshShopPlan(db, user.shopId);
  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { shop } = planState;

  if (shop.kycStatus === 'LOCKED') {
    return c.json({ error: 'Cửa hàng đang bị tạm khóa. Vui lòng liên hệ Admin.' }, 403);
  }
  if (!shop.legalAcceptedAt) {
    return c.json(
      {
        error: 'Vui lòng xác nhận "Cam kết Nguồn gốc Hàng hóa & Tuân thủ Pháp luật" trước khi đăng sản phẩm.',
        code: 'LEGAL_REQUIRED',
      },
      403
    );
  }

  // Strict Subscription Plan Product Quota Enforcement
  const quotaErr = checkProductQuotaResponse(c, planState, 1);
  if (quotaErr) return quotaErr;

  const body = await c.req.json<{
    name: string;
    categoryId: number;
    barcode?: string;
    description?: string;
    images?: string[];
    price: number;
    originalPrice?: number;
    groupBuyMinQty?: number;
    groupBuyPrice?: number;
    stock: number;
    variants?: Array<{ name: string; sku: string; price: number; stock: number }>;
  }>();

  if (!body.name?.trim() || !body.categoryId || !body.price) {
    return c.json({ error: 'Vui lòng nhập tên sản phẩm, danh mục và giá bán' }, 400);
  }

  const now = Date.now();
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
      categoryId: Number(body.categoryId),
      provinceId: shop.provinceId,
      districtId: shop.districtId,
      wardId: shop.wardId,
      name: body.name.trim(),
      slug: `${slugify(body.name)}-${now.toString().slice(-4)}`,
      barcode: body.barcode?.trim() || null,
      description: body.description?.trim() || '',
      imagesJson: JSON.stringify(body.images || []),
      price: Number(body.price),
      originalPrice: body.originalPrice ? Number(body.originalPrice) : null,
      groupBuyMinQty: body.groupBuyMinQty ? Number(body.groupBuyMinQty) : 0,
      groupBuyPrice: body.groupBuyPrice ? Number(body.groupBuyPrice) : null,
      stock: Number(body.stock || 0),
      isPinned: shop.isPinned,
      packageTier: shop.packageTier,
      seoScore,
      isActive: 1,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  await invalidateWardCache(c.env.CACHE_KV, shop.provinceId, shop.districtId, shop.wardId);

  if (body.variants && body.variants.length > 0) {
    for (const v of body.variants) {
      if (!v.name?.trim()) continue;
      await db.insert(productVariants).values({
        productId: created.id,
        name: v.name.trim(),
        sku: v.sku?.trim() || `SKU-${created.id}-${Math.floor(Math.random() * 999)}`,
        price: Number(v.price || created.price),
        stock: Number(v.stock || 0),
        imageUrl: body.images?.[0] || null,
      });
    }
  }

  return c.json({ product: created }, 201);
});

seller.put('/products/:id', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const [existing] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.shopId, shop.id)))
    .limit(1);
  if (!existing) return c.json({ error: 'Không tìm thấy sản phẩm' }, 404);

  const body = await c.req.json<{
    name?: string;
    categoryId?: number;
    description?: string;
    images?: string[];
    price?: number;
    originalPrice?: number | null;
    stock?: number;
    variants?: Array<{ name: string; sku: string; price: number; stock: number }>;
  }>();

  await db
    .update(products)
    .set({
      name: body.name?.trim() || existing.name,
      categoryId: body.categoryId ? Number(body.categoryId) : existing.categoryId,
      description: body.description !== undefined ? body.description : existing.description,
      imagesJson: body.images ? JSON.stringify(body.images) : existing.imagesJson,
      price: body.price !== undefined ? Number(body.price) : existing.price,
      originalPrice: body.originalPrice !== undefined ? body.originalPrice : existing.originalPrice,
      stock: body.stock !== undefined ? Number(body.stock) : existing.stock,
      updatedAt: Date.now(),
    })
    .where(eq(products.id, id));

  if (body.variants) {
    await db.delete(productVariants).where(eq(productVariants.productId, id));
    for (const v of body.variants) {
      if (!v.name?.trim()) continue;
      await db.insert(productVariants).values({
        productId: id,
        name: v.name.trim(),
        sku: v.sku?.trim() || `SKU-${id}`,
        price: Number(v.price || existing.price),
        stock: Number(v.stock || 0),
        imageUrl: body.images?.[0] || null,
      });
    }
  }

  return c.json({ ok: true });
});

seller.patch('/products/:id/toggle', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const [existing] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.shopId, shop.id)))
    .limit(1);
  if (!existing) return c.json({ error: 'Không tìm thấy sản phẩm' }, 404);

  await db
    .update(products)
    .set({ isActive: existing.isActive ? 0 : 1, updatedAt: Date.now() })
    .where(eq(products.id, id));
  return c.json({ isActive: existing.isActive ? 0 : 1 });
});

seller.delete('/products/:id', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  await db.delete(products).where(and(eq(products.id, id), eq(products.shopId, shop.id)));
  return c.json({ ok: true });
});

// DUPLICATE PRODUCT (STRICT QUOTA ENFORCED)
seller.post('/products/:id/duplicate', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const planState = await ensureFreshShopPlan(db, user.shopId);
  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { shop } = planState;

  if (shop.kycStatus === 'LOCKED') {
    return c.json({ error: 'Cửa hàng đang bị tạm khóa.' }, 403);
  }
  const quotaErr = checkProductQuotaResponse(c, planState, 1);
  if (quotaErr) return quotaErr;

  const [source] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.shopId, shop.id)))
    .limit(1);
  if (!source) return c.json({ error: 'Không tìm thấy sản phẩm gốc' }, 404);

  const now = Date.now();
  const seoScore = calculateBaseSeoScore({
    isPinned: shop.isPinned,
    boostLevel: 0,
    packageTier: shop.packageTier,
    salesCount: 0,
  });

  const [cloned] = await db
    .insert(products)
    .values({
      shopId: shop.id,
      categoryId: source.categoryId,
      provinceId: shop.provinceId,
      districtId: shop.districtId,
      wardId: shop.wardId,
      name: `${source.name} (Bản sao)`,
      slug: `${slugify(source.name)}-copy-${now.toString().slice(-4)}`,
      barcode: null,
      description: source.description,
      imagesJson: source.imagesJson,
      price: source.price,
      originalPrice: source.originalPrice,
      groupBuyMinQty: source.groupBuyMinQty,
      groupBuyPrice: source.groupBuyPrice,
      stock: source.stock,
      isPinned: shop.isPinned,
      packageTier: shop.packageTier,
      seoScore,
      isActive: 1,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  const srcVariants = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, source.id));

  for (const v of srcVariants) {
    await db.insert(productVariants).values({
      productId: cloned.id,
      name: v.name,
      sku: `${v.sku}-CP`,
      price: v.price,
      stock: v.stock,
      imageUrl: v.imageUrl,
    });
  }

  await invalidateWardCache(c.env.CACHE_KV, shop.provinceId, shop.districtId, shop.wardId);
  return c.json({ product: cloned }, 201);
});

// BOOST SEO TOP (24H = 1 credit, 7D = 3 credits - ATOMIC CREDIT DEDUCTION)
seller.post('/products/:id/boost', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const { duration } = await c.req.json<{ duration: '24h' | '7d' }>();
  const db = getDb(c.env.DB);
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const planState = await ensureFreshShopPlan(db, user.shopId);
  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { shop } = planState;

  const cost = duration === '7d' ? 3 : 1;
  const boostLevel = duration === '7d' ? 2 : 1;
  const ms = duration === '7d' ? 7 * 24 * 3600 * 1000 : 24 * 3600 * 1000;

  const [prod] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.shopId, shop.id)))
    .limit(1);
  if (!prod) return c.json({ error: 'Không tìm thấy sản phẩm' }, 404);

  const deduct = await atomicDeductBoostCredits(db, shop.id, cost);
  if (!deduct.ok) {
    const msg = `Bạn cần ${cost} lượt Đẩy Top SEO (hiện có ${shop.boostCredits}). Vui lòng mua thêm lượt Đẩy Top hoặc nâng cấp gói!`;
    return c.json({ code: 'INSUFFICIENT_BOOST_CREDITS', message: msg, error: msg }, 403);
  }

  const now = Date.now();
  const boostExpiresAt = now + ms;
  const newSeoScore = calculateBaseSeoScore({
    isPinned: prod.isPinned,
    boostLevel,
    boostExpiresAt,
    packageTier: shop.packageTier,
    salesCount: prod.salesCount,
  });

  await db
    .update(products)
    .set({
      boostLevel,
      boostExpiresAt,
      seoScore: newSeoScore,
      updatedAt: now,
    })
    .where(eq(products.id, id));

  await invalidateWardCache(c.env.CACHE_KV, shop.provinceId, shop.districtId, shop.wardId);

  return c.json({
    ok: true,
    remainingCredits: deduct.remaining,
    boostExpiresAt,
    seoScore: newSeoScore,
  });
});

// FLASH SALE REGISTRATION (REQUIRES PRO / VIP PLAN)
seller.post('/products/:id/flash-sale', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const { flashSalePrice, hours } = await c.req.json<{ flashSalePrice: number; hours?: number }>();
  const db = getDb(c.env.DB);
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const planState = await ensureFreshShopPlan(db, user.shopId);
  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const flashErr = checkFlashSalePrivilegeResponse(c, planState);
  if (flashErr) return flashErr;
  const { shop } = planState;

  const [prod] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.shopId, shop.id)))
    .limit(1);
  if (!prod) return c.json({ error: 'Không tìm thấy sản phẩm' }, 404);

  const endsAt = Date.now() + (hours || 12) * 3600 * 1000;
  await db
    .update(products)
    .set({
      isFlashSale: 1,
      flashSalePrice: Number(flashSalePrice),
      flashSaleEndsAt: endsAt,
      updatedAt: Date.now(),
    })
    .where(eq(products.id, id));

  return c.json({ ok: true, flashSaleEndsAt: endsAt });
});

// ORDERS MANAGEMENT
seller.get('/orders', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const shopOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.shopId, shop.id))
    .orderBy(desc(orders.createdAt));

  if (shopOrders.length === 0) return c.json({ orders: [] });

  const items = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, shopOrders.map((o) => o.id)));

  const itemsMap = new Map<number, typeof items>();
  for (const it of items) {
    const arr = itemsMap.get(it.orderId) || [];
    arr.push(it);
    itemsMap.set(it.orderId, arr);
  }

  return c.json({
    orders: shopOrders.map((o) => ({
      ...o,
      items: itemsMap.get(o.id) || [],
    })),
  });
});

seller.patch('/orders/:id/status', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const { status } = await c.req.json<{ status: 'PREPARING' | 'SHIPPING' | 'COMPLETED' | 'CANCELLED' }>();
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const [existing] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.shopId, shop.id)))
    .limit(1);
  if (!existing) return c.json({ error: 'Không tìm thấy đơn hàng' }, 404);

  await db
    .update(orders)
    .set({
      status,
      paymentStatus: status === 'COMPLETED' ? 'PAID' : existing.paymentStatus,
      updatedAt: Date.now(),
    })
    .where(eq(orders.id, id));

  if (status === 'COMPLETED' && existing.status !== 'COMPLETED') {
    await rewardCompletedOrder(db, id);
  }

  return c.json({ ok: true });
});

// SHOP VOUCHERS
seller.get('/vouchers', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const rows = await db
    .select()
    .from(vouchers)
    .where(eq(vouchers.shopId, shop.id))
    .orderBy(desc(vouchers.id));
  return c.json({ vouchers: rows });
});

seller.post('/vouchers', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const body = await c.req.json<{
    code: string;
    title: string;
    discountType: 'FIXED' | 'PERCENT';
    discountValue: number;
    maxDiscount?: number;
    minOrderValue?: number;
    usageLimit?: number;
    durationDays?: number;
  }>();

  if (!body.code?.trim() || !body.title?.trim() || !body.discountValue) {
    return c.json({ error: 'Vui lòng điền đủ thông tin voucher' }, 400);
  }

  const now = Date.now();
  const [created] = await db
    .insert(vouchers)
    .values({
      code: body.code.trim().toUpperCase(),
      title: body.title.trim(),
      scope: 'SHOP',
      shopId: shop.id,
      provinceId: shop.provinceId,
      districtId: shop.districtId,
      discountType: body.discountType,
      discountValue: Number(body.discountValue),
      maxDiscount: body.maxDiscount ? Number(body.maxDiscount) : null,
      minOrderValue: Number(body.minOrderValue || 0),
      usageLimit: Number(body.usageLimit || 100),
      startsAt: now,
      endsAt: now + (body.durationDays || 30) * 24 * 3600 * 1000,
      isActive: 1,
    })
    .returning();

  return c.json({ voucher: created }, 201);
});

seller.delete('/vouchers/:id', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  await db.delete(vouchers).where(and(eq(vouchers.id, id), eq(vouchers.shopId, shop.id)));
  return c.json({ ok: true });
});

// MONETIZATION: PLANS, BOOST PACKS & VIETQR TRANSACTIONS
seller.get('/plans', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const [plans, transactions, shopBanners] = await Promise.all([
    db.select().from(subscriptionPlans).where(eq(subscriptionPlans.isActive, 1)),
    db
      .select()
      .from(planTransactions)
      .where(eq(planTransactions.shopId, shop.id))
      .orderBy(desc(planTransactions.createdAt)),
    db.select().from(banners).where(eq(banners.shopId, shop.id)).orderBy(desc(banners.createdAt)),
  ]);

  const boostPacks = [
    { id: 'BOOST_5', name: 'Gói 5 lượt Đẩy Top SEO', credits: 5, price: 59000 },
    { id: 'BOOST_15', name: 'Gói 15 lượt Đẩy Top SEO (Phổ biến)', credits: 15, price: 149000 },
    { id: 'BOOST_50', name: 'Gói 50 lượt Đẩy Top SEO (Tiết kiệm)', credits: 50, price: 399000 },
  ];

  return c.json({
    shop,
    plans,
    boostPacks,
    transactions,
    banners: shopBanners,
    bankInfo: {
      bankId: c.env.ADMIN_BANK_ID || 'MB',
      accountNo: c.env.ADMIN_BANK_ACCOUNT || '0988886666',
      accountName: c.env.ADMIN_BANK_NAME || 'CONG TY TNHH CHO XA VIET NAM',
    },
  });
});

seller.post('/transactions', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const body = await c.req.json<{
    txType: 'SUBSCRIPTION' | 'BOOST_PACK' | 'BANNER_AD' | 'BROADCAST_PACK' | 'WALLET_TOPUP';
    planId?: number;
    boostQuantity?: number;
    broadcastQuantity?: number;
    amount?: number;
    bannerTitle?: string;
    bannerSubtitle?: string;
    bannerImageUrl?: string;
  }>();

  let amount = Number(body.amount || 0);
  let boostQuantity = Number(body.boostQuantity || 0);
  let broadcastQuantity = Number(body.broadcastQuantity || 0);
  let planId: number | null = null;

  if (body.txType === 'SUBSCRIPTION') {
    const [plan] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.id, Number(body.planId)))
      .limit(1);
    if (!plan) return c.json({ error: 'Không tìm thấy gói cước' }, 404);
    amount = plan.priceMonthly;
    boostQuantity = plan.boostCreditsIncluded;
    broadcastQuantity = plan.broadcastCreditsIncluded;
    planId = plan.id;
  } else if (body.txType === 'BANNER_AD') {
    amount = amount || 299000;
    if (body.bannerImageUrl) {
      await db.insert(banners).values({
        shopId: shop.id,
        title: body.bannerTitle?.trim() || `Quảng cáo ${shop.name}`,
        subtitle: body.bannerSubtitle?.trim() || 'Ưu đãi cực sốc tại địa phương',
        imageUrl: body.bannerImageUrl,
        linkUrl: `/shop/${shop.id}`,
        provinceId: shop.provinceId,
        districtId: shop.districtId,
        wardId: shop.wardId,
        status: 'PENDING',
        sortOrder: 10,
        createdAt: Date.now(),
      });
    }
  }

  const now = Date.now();
  const [tx] = await db
    .insert(planTransactions)
    .values({
      shopId: shop.id,
      txType: body.txType,
      planId,
      boostQuantity,
      broadcastQuantity,
      durationDays: 30,
      amount,
      transferContent: `NAPGOI_${shop.id}_TMP`,
      status: 'PENDING',
      createdAt: now,
    })
    .returning();

  const transferContent = `NAPGOI_${shop.id}_${tx.id}`;
  await db
    .update(planTransactions)
    .set({ transferContent })
    .where(eq(planTransactions.id, tx.id));

  const vietQrUrl = buildVietQrUrl({
    bankId: c.env.ADMIN_BANK_ID || 'MB',
    accountNo: c.env.ADMIN_BANK_ACCOUNT || '0988886666',
    accountName: c.env.ADMIN_BANK_NAME || 'CONG TY TNHH CHO XA VIET NAM',
    amount,
    addInfo: transferContent,
  });

  return c.json(
    {
      transaction: { ...tx, transferContent },
      vietQrUrl,
    },
    201
  );
});

seller.patch('/transactions/:id/receipt', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const { receiptImageUrl } = await c.req.json<{ receiptImageUrl: string }>();
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  await db
    .update(planTransactions)
    .set({ receiptImageUrl })
    .where(and(eq(planTransactions.id, id), eq(planTransactions.shopId, shop.id)));

  return c.json({ ok: true });
});

// SHOP SETTINGS
seller.get('/shop', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  return c.json({ shop });
});

seller.put('/shop', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const shop = await getVendorShop(db, user.shopId);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const body = await c.req.json<{
    name?: string;
    description?: string;
    phone?: string;
    logoUrl?: string;
    provinceId?: number;
    districtId?: number;
    wardId?: number;
    addressDetail?: string;
    shippingFeeWard?: number;
    shippingFeeDistrict?: number;
    bankId?: string;
    bankAccount?: string;
    bankAccountName?: string;
    latitude?: number;
    longitude?: number;
    fullAddress?: string;
  }>();

  const [updated] = await db
    .update(shops)
    .set({
      name: body.name?.trim() || shop.name,
      description: body.description !== undefined ? body.description : shop.description,
      phone: body.phone?.trim() || shop.phone,
      logoUrl: body.logoUrl !== undefined ? body.logoUrl : shop.logoUrl,
      provinceId: body.provinceId ? Number(body.provinceId) : shop.provinceId,
      districtId: body.districtId ? Number(body.districtId) : shop.districtId,
      wardId: body.wardId ? Number(body.wardId) : shop.wardId,
      addressDetail: body.addressDetail?.trim() || shop.addressDetail,
      shippingFeeWard:
        body.shippingFeeWard !== undefined ? Number(body.shippingFeeWard) : shop.shippingFeeWard,
      shippingFeeDistrict:
        body.shippingFeeDistrict !== undefined
          ? Number(body.shippingFeeDistrict)
          : shop.shippingFeeDistrict,
      bankId: body.bankId !== undefined ? body.bankId : shop.bankId,
      bankAccount: body.bankAccount !== undefined ? body.bankAccount : shop.bankAccount,
      bankAccountName:
        body.bankAccountName !== undefined ? body.bankAccountName : shop.bankAccountName,
      latitude: body.latitude !== undefined ? Number(body.latitude) : shop.latitude,
      longitude: body.longitude !== undefined ? Number(body.longitude) : shop.longitude,
      fullAddress: body.fullAddress !== undefined ? body.fullAddress : shop.fullAddress,
    })
    .where(eq(shops.id, shop.id))
    .returning();

  return c.json({ shop: updated });
});

export default seller;
