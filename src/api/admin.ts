import { Hono } from 'hono';
import { desc, eq, sql } from 'drizzle-orm';
import type { AppEnv } from '../types';
import {
  banners,
  categories,
  districts,
  getDb,
  localServices,
  orders,
  planTransactions,
  products,
  provinces,
  shops,
  subscriptionPlans,
  users,
  vouchers,
  wards,
  wholesaleOrders,
} from '../db';
import { requireRole } from './middleware';
import { calculateBaseSeoScore, slugify } from '../lib/seo';
import { invalidateWardCache } from '../lib/cache';
import { distributePartnerCommission } from '../lib/revenueShare';

const admin = new Hono<AppEnv>();
admin.use('*', requireRole('ADMIN'));

// DASHBOARD: GMV + ADMIN SAAS REVENUE
admin.get('/dashboard', async (c) => {
  const db = getDb(c.env.DB);
  const [orderRows, txRows, shopRows, userCount, b2bRows] = await Promise.all([
    db.select().from(orders),
    db.select().from(planTransactions),
    db.select().from(shops),
    db.select({ cnt: sql<number>`COUNT(*)` }).from(users),
    db.select().from(wholesaleOrders),
  ]);

  const gmv = orderRows
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((sum, o) => sum + o.totalAmount, 0);

  const approvedTx = txRows.filter((t) => t.status === 'APPROVED' || t.status === 'PAID');
  const b2bCommission = b2bRows
    .filter((w) => w.status !== 'CANCELLED')
    .reduce((sum, w) => sum + w.commissionAmount, 0);
  const saasRevenue = approvedTx.reduce((sum, t) => sum + t.amount, 0) + b2bCommission;
  const pendingTxCount = txRows.filter((t) => t.status === 'PENDING').length;
  const activeShops = shopRows.filter((s) => s.kycStatus === 'APPROVED').length;
  const pendingShops = shopRows.filter((s) => s.kycStatus === 'PENDING').length;
  const disputedOrders = orderRows.filter((o) => o.status === 'DISPUTED').length;

  return c.json({
    stats: {
      gmv,
      saasRevenue,
      b2bCommission,
      totalOrders: orderRows.length,
      activeShops,
      pendingShops,
      pendingTxCount,
      totalUsers: Number(userCount[0]?.cnt || 0),
      disputedOrders,
      webhookSecretPreview: (c.env.PAYMENT_WEBHOOK_SECRET || 'choxa-sepay-webhook-secret-2026').slice(0, 12) + '...',
    },
  });
});

// SUBSCRIPTION PLANS CRUD
admin.get('/plans', async (c) => {
  const db = getDb(c.env.DB);
  const plans = await db.select().from(subscriptionPlans);
  return c.json({ plans });
});

admin.post('/plans', async (c) => {
  const body = await c.req.json<{
    code: string;
    name: string;
    description: string;
    priceMonthly: number;
    maxProducts: number;
    boostCreditsIncluded: number;
    tierLevel: number;
    autoPinTop?: boolean;
    includesHomeBanner?: boolean;
    freeFlashSale?: boolean;
    badgeText?: string;
  }>();
  const db = getDb(c.env.DB);
  const [created] = await db
    .insert(subscriptionPlans)
    .values({
      code: body.code.trim().toUpperCase(),
      name: body.name.trim(),
      description: body.description?.trim() || '',
      priceMonthly: Number(body.priceMonthly || 0),
      maxProducts: Number(body.maxProducts ?? 10),
      boostCreditsIncluded: Number(body.boostCreditsIncluded || 0),
      tierLevel: Number(body.tierLevel || 0),
      autoPinTop: body.autoPinTop ? 1 : 0,
      includesHomeBanner: body.includesHomeBanner ? 1 : 0,
      freeFlashSale: body.freeFlashSale ? 1 : 0,
      badgeText: body.badgeText?.trim() || null,
      isActive: 1,
      createdAt: Date.now(),
    })
    .returning();
  return c.json({ plan: created }, 201);
});

admin.put('/plans/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json<{
    name?: string;
    description?: string;
    priceMonthly?: number;
    maxProducts?: number;
    boostCreditsIncluded?: number;
    tierLevel?: number;
    autoPinTop?: boolean;
    includesHomeBanner?: boolean;
    freeFlashSale?: boolean;
    badgeText?: string | null;
  }>();
  const db = getDb(c.env.DB);
  await db
    .update(subscriptionPlans)
    .set({
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.priceMonthly !== undefined ? { priceMonthly: Number(body.priceMonthly) } : {}),
      ...(body.maxProducts !== undefined ? { maxProducts: Number(body.maxProducts) } : {}),
      ...(body.boostCreditsIncluded !== undefined
        ? { boostCreditsIncluded: Number(body.boostCreditsIncluded) }
        : {}),
      ...(body.tierLevel !== undefined ? { tierLevel: Number(body.tierLevel) } : {}),
      ...(body.autoPinTop !== undefined ? { autoPinTop: body.autoPinTop ? 1 : 0 } : {}),
      ...(body.includesHomeBanner !== undefined
        ? { includesHomeBanner: body.includesHomeBanner ? 1 : 0 }
        : {}),
      ...(body.freeFlashSale !== undefined ? { freeFlashSale: body.freeFlashSale ? 1 : 0 } : {}),
      ...(body.badgeText !== undefined ? { badgeText: body.badgeText } : {}),
    })
    .where(eq(subscriptionPlans.id, id));
  return c.json({ ok: true });
});

admin.delete('/plans/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db.update(subscriptionPlans).set({ isActive: 0 }).where(eq(subscriptionPlans.id, id));
  return c.json({ ok: true });
});

// VIETQR PLAN TRANSACTIONS APPROVAL
admin.get('/transactions', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db
    .select({
      tx: planTransactions,
      shopName: shops.name,
      shopPhone: shops.phone,
      planName: subscriptionPlans.name,
    })
    .from(planTransactions)
    .leftJoin(shops, eq(planTransactions.shopId, shops.id))
    .leftJoin(subscriptionPlans, eq(planTransactions.planId, subscriptionPlans.id))
    .orderBy(desc(planTransactions.createdAt));

  return c.json({
    transactions: rows.map((r) => ({
      ...r.tx,
      shopName: r.shopName || (r.tx.txType === 'SERVICE_PRO' ? 'Thợ Dịch Vụ Xã' : 'Đại lý'),
      shopPhone: r.shopPhone || '',
      planName: r.planName,
    })),
  });
});

admin.post('/transactions/:id/approve', async (c) => {
  const id = Number(c.req.param('id'));
  const { adminNote } = await c.req.json<{ adminNote?: string }>().catch(() => ({ adminNote: '' }));
  const db = getDb(c.env.DB);

  const [tx] = await db
    .select()
    .from(planTransactions)
    .where(eq(planTransactions.id, id))
    .limit(1);
  if (!tx) return c.json({ error: 'Không tìm thấy giao dịch' }, 404);
  if (tx.status !== 'PENDING') return c.json({ error: 'Giao dịch đã được xử lý' }, 400);

  const now = Date.now();
  await db
    .update(planTransactions)
    .set({
      status: 'APPROVED',
      adminNote: adminNote || 'Đã duyệt',
      approvedAt: now,
    })
    .where(eq(planTransactions.id, id));

  if (tx.txType === 'SERVICE_PRO' && tx.serviceId) {
    const [sv] = await db
      .select()
      .from(localServices)
      .where(eq(localServices.id, tx.serviceId))
      .limit(1);
    if (sv) {
      const baseExp = sv.planExpiresAt && sv.planExpiresAt > now ? sv.planExpiresAt : now;
      await db
        .update(localServices)
        .set({ isVerifiedPro: 1, planExpiresAt: baseExp + tx.durationDays * 24 * 3600 * 1000 })
        .where(eq(localServices.id, sv.id));
      await distributePartnerCommission(db, {
        transactionId: tx.id,
        grossAmount: tx.amount,
        wardId: sv.wardId,
        districtId: sv.districtId,
      });
    }
    return c.json({ ok: true });
  }

  if (!tx.shopId) return c.json({ ok: true });
  const [shop] = await db.select().from(shops).where(eq(shops.id, tx.shopId)).limit(1);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  // Auto-apply benefits to shop
  if (tx.txType === 'SUBSCRIPTION' && tx.planId) {
    const [plan] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.id, tx.planId))
      .limit(1);
    if (plan) {
      const baseExpiry =
        shop.planExpiresAt && shop.planExpiresAt > now ? shop.planExpiresAt : now;
      const newExpiry = baseExpiry + tx.durationDays * 24 * 3600 * 1000;

      await db
        .update(shops)
        .set({
          planId: plan.id,
          planExpiresAt: newExpiry,
          maxProducts: plan.maxProducts,
          boostCredits: shop.boostCredits + plan.boostCreditsIncluded,
          broadcastCredits: shop.broadcastCredits + plan.broadcastCreditsIncluded,
          packageTier: plan.tierLevel,
          isPinned: plan.autoPinTop,
          badgeText: plan.badgeText,
        })
        .where(eq(shops.id, shop.id));

      // Recalculate SEO scores for all products of this shop
      const shopProds = await db
        .select()
        .from(products)
        .where(eq(products.shopId, shop.id));
      for (const p of shopProds) {
        const seoScore = calculateBaseSeoScore({
          isPinned: plan.autoPinTop,
          boostLevel: p.boostLevel,
          boostExpiresAt: p.boostExpiresAt,
          packageTier: plan.tierLevel,
          salesCount: p.salesCount,
        });
        await db
          .update(products)
          .set({ isPinned: plan.autoPinTop, packageTier: plan.tierLevel, seoScore })
          .where(eq(products.id, p.id));
      }
    }
  } else if (tx.txType === 'BOOST_PACK') {
    await db
      .update(shops)
      .set({ boostCredits: shop.boostCredits + tx.boostQuantity })
      .where(eq(shops.id, shop.id));
  } else if (tx.txType === 'BROADCAST_PACK') {
    await db
      .update(shops)
      .set({ broadcastCredits: shop.broadcastCredits + tx.broadcastQuantity })
      .where(eq(shops.id, shop.id));
  } else if (tx.txType === 'WALLET_TOPUP') {
    await db
      .update(shops)
      .set({ walletBalance: shop.walletBalance + tx.amount })
      .where(eq(shops.id, shop.id));
  } else if (tx.txType === 'BANNER_AD') {
    await db
      .update(banners)
      .set({ status: 'ACTIVE', startsAt: now, endsAt: now + tx.durationDays * 24 * 3600 * 1000 })
      .where(eq(banners.shopId, shop.id));
  }

  await distributePartnerCommission(db, {
    transactionId: tx.id,
    grossAmount: tx.amount,
    shopId: shop.id,
    wardId: shop.wardId,
    districtId: shop.districtId,
  });
  await invalidateWardCache(c.env.CACHE_KV, shop.provinceId, shop.districtId, shop.wardId);
  return c.json({ ok: true });
});

admin.post('/transactions/:id/reject', async (c) => {
  const id = Number(c.req.param('id'));
  const { adminNote } = await c.req.json<{ adminNote?: string }>().catch(() => ({ adminNote: '' }));
  const db = getDb(c.env.DB);
  await db
    .update(planTransactions)
    .set({ status: 'REJECTED', adminNote: adminNote || 'Chưa nhận được tiền' })
    .where(eq(planTransactions.id, id));
  return c.json({ ok: true });
});

// SHOPS KYC & LOCK MANAGEMENT
admin.get('/shops', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db
    .select({
      shop: shops,
      ownerEmail: users.email,
      ownerName: users.fullName,
      planName: subscriptionPlans.name,
      wardName: wards.name,
      districtName: districts.name,
    })
    .from(shops)
    .innerJoin(users, eq(shops.ownerId, users.id))
    .innerJoin(subscriptionPlans, eq(shops.planId, subscriptionPlans.id))
    .innerJoin(wards, eq(shops.wardId, wards.id))
    .innerJoin(districts, eq(shops.districtId, districts.id))
    .orderBy(desc(shops.createdAt));

  return c.json({
    shops: rows.map((r) => ({
      ...r.shop,
      ownerEmail: r.ownerEmail,
      ownerName: r.ownerName,
      planName: r.planName,
      areaName: `${r.wardName}, ${r.districtName}`,
    })),
  });
});

admin.patch('/shops/:id/kyc', async (c) => {
  const id = Number(c.req.param('id'));
  const { kycStatus } = await c.req.json<{ kycStatus: 'APPROVED' | 'REJECTED' | 'LOCKED' }>();
  const db = getDb(c.env.DB);
  await db.update(shops).set({ kycStatus }).where(eq(shops.id, id));
  return c.json({ ok: true });
});

// CATEGORIES CRUD
admin.get('/categories', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db.select().from(categories);
  return c.json({ categories: rows });
});

admin.post('/categories', async (c) => {
  const body = await c.req.json<{ name: string; icon?: string; sortOrder?: number }>();
  const db = getDb(c.env.DB);
  const [created] = await db
    .insert(categories)
    .values({
      name: body.name.trim(),
      slug: `${slugify(body.name)}-${Date.now().toString().slice(-3)}`,
      icon: body.icon || 'ShoppingBag',
      sortOrder: Number(body.sortOrder || 10),
      isActive: 1,
    })
    .returning();
  return c.json({ category: created }, 201);
});

admin.delete('/categories/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db.update(categories).set({ isActive: 0 }).where(eq(categories.id, id));
  return c.json({ ok: true });
});

// BANNERS MANAGEMENT
admin.get('/banners', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db
    .select({
      banner: banners,
      shopName: shops.name,
    })
    .from(banners)
    .leftJoin(shops, eq(banners.shopId, shops.id))
    .orderBy(desc(banners.createdAt));

  return c.json({
    banners: rows.map((r) => ({ ...r.banner, shopName: r.shopName || 'Banner Sàn' })),
  });
});

admin.post('/banners', async (c) => {
  const body = await c.req.json<{
    title: string;
    subtitle?: string;
    imageUrl: string;
    linkUrl?: string;
    provinceId?: number;
    districtId?: number;
  }>();
  const db = getDb(c.env.DB);
  const [created] = await db
    .insert(banners)
    .values({
      title: body.title.trim(),
      subtitle: body.subtitle?.trim() || '',
      imageUrl: body.imageUrl.trim(),
      linkUrl: body.linkUrl?.trim() || '/',
      provinceId: body.provinceId || null,
      districtId: body.districtId || null,
      status: 'ACTIVE',
      sortOrder: 1,
      createdAt: Date.now(),
    })
    .returning();
  return c.json({ banner: created }, 201);
});

admin.patch('/banners/:id/status', async (c) => {
  const id = Number(c.req.param('id'));
  const { status } = await c.req.json<{ status: 'ACTIVE' | 'REJECTED' | 'EXPIRED' }>();
  const db = getDb(c.env.DB);
  const [b] = await db.select().from(banners).where(eq(banners.id, id)).limit(1);
  await db.update(banners).set({ status }).where(eq(banners.id, id));
  if (b) {
    await invalidateWardCache(c.env.CACHE_KV, b.provinceId, b.districtId, b.wardId);
  }
  return c.json({ ok: true });
});

admin.delete('/banners/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db.delete(banners).where(eq(banners.id, id));
  return c.json({ ok: true });
});

// PLATFORM VOUCHERS
admin.get('/vouchers', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db
    .select()
    .from(vouchers)
    .where(eq(vouchers.scope, 'PLATFORM'))
    .orderBy(desc(vouchers.id));
  return c.json({ vouchers: rows });
});

admin.post('/vouchers', async (c) => {
  const body = await c.req.json<{
    code: string;
    title: string;
    discountType: 'FIXED' | 'PERCENT';
    discountValue: number;
    maxDiscount?: number;
    minOrderValue?: number;
    usageLimit?: number;
    provinceId?: number;
    districtId?: number;
  }>();
  const db = getDb(c.env.DB);
  const now = Date.now();
  const [created] = await db
    .insert(vouchers)
    .values({
      code: body.code.trim().toUpperCase(),
      title: body.title.trim(),
      scope: 'PLATFORM',
      shopId: null,
      provinceId: body.provinceId || null,
      districtId: body.districtId || null,
      discountType: body.discountType,
      discountValue: Number(body.discountValue),
      maxDiscount: body.maxDiscount ? Number(body.maxDiscount) : null,
      minOrderValue: Number(body.minOrderValue || 0),
      usageLimit: Number(body.usageLimit || 500),
      startsAt: now,
      endsAt: now + 30 * 24 * 3600 * 1000,
      isActive: 1,
    })
    .returning();
  return c.json({ voucher: created }, 201);
});

admin.delete('/vouchers/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db.delete(vouchers).where(eq(vouchers.id, id));
  return c.json({ ok: true });
});

// LOCATIONS MANAGEMENT
admin.post('/locations/provinces', async (c) => {
  const { code, name } = await c.req.json<{ code: string; name: string }>();
  const db = getDb(c.env.DB);
  const [created] = await db
    .insert(provinces)
    .values({ code: code.trim().toUpperCase(), name: name.trim() })
    .returning();
  return c.json({ province: created }, 201);
});

admin.post('/locations/districts', async (c) => {
  const { provinceId, code, name } = await c.req.json<{
    provinceId: number;
    code: string;
    name: string;
  }>();
  const db = getDb(c.env.DB);
  const [created] = await db
    .insert(districts)
    .values({
      provinceId: Number(provinceId),
      code: code.trim().toUpperCase(),
      name: name.trim(),
    })
    .returning();
  return c.json({ district: created }, 201);
});

admin.post('/locations/wards', async (c) => {
  const { districtId, code, name } = await c.req.json<{
    districtId: number;
    code: string;
    name: string;
  }>();
  const db = getDb(c.env.DB);
  const [created] = await db
    .insert(wards)
    .values({
      districtId: Number(districtId),
      code: code.trim().toUpperCase(),
      name: name.trim(),
    })
    .returning();
  return c.json({ ward: created }, 201);
});

// DISPUTES RESOLUTION
admin.get('/disputes', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db
    .select({
      order: orders,
      shopName: shops.name,
      buyerName: users.fullName,
    })
    .from(orders)
    .innerJoin(shops, eq(orders.shopId, shops.id))
    .innerJoin(users, eq(orders.userId, users.id))
    .where(eq(orders.status, 'DISPUTED'))
    .orderBy(desc(orders.updatedAt));

  return c.json({
    disputes: rows.map((r) => ({
      ...r.order,
      shopName: r.shopName,
      buyerName: r.buyerName,
    })),
  });
});

admin.post('/disputes/:id/resolve', async (c) => {
  const id = Number(c.req.param('id'));
  const { resolution, finalStatus } = await c.req.json<{
    resolution: string;
    finalStatus: 'COMPLETED' | 'CANCELLED';
  }>();
  const db = getDb(c.env.DB);
  await db
    .update(orders)
    .set({
      status: finalStatus,
      disputeResolution: resolution.trim(),
      updatedAt: Date.now(),
    })
    .where(eq(orders.id, id));
  return c.json({ ok: true });
});

export default admin;
