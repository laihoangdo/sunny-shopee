import { Hono } from 'hono';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import type { AppEnv } from '../types';
import {
  districts,
  getDb,
  localServices,
  partnerCommissions,
  partnerPayouts,
  planTransactions,
  provinces,
  regionalPartners,
  shops,
  subscriptionPlans,
  users,
  wards,
} from '../db';
import { requireAuth, requireRole } from './middleware';
import { hashPassword } from '../lib/crypto';
import { buildVietQrUrl, slugify } from '../lib/seo';
import { maskPhone } from '../lib/revenueShare';

const v3 = new Hono<AppEnv>();

// =========================================================================
// 1. REGIONAL PARTNER (SUB_ADMIN - TRƯỞNG TRẠM XÃ / GIÁM ĐỐC VÙNG HUYỆN)
// =========================================================================
v3.get('/partner/dashboard', requireRole('SUB_ADMIN'), async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const [partner] = await db
    .select({
      partner: regionalPartners,
      provinceName: provinces.name,
      districtName: districts.name,
      wardName: wards.name,
    })
    .from(regionalPartners)
    .innerJoin(provinces, eq(regionalPartners.provinceId, provinces.id))
    .leftJoin(districts, eq(regionalPartners.districtId, districts.id))
    .leftJoin(wards, eq(regionalPartners.wardId, wards.id))
    .where(eq(regionalPartners.userId, user.id))
    .limit(1);

  if (!partner) return c.json({ error: 'Chưa được phân vùng Trưởng Trạm' }, 404);
  const p = partner.partner;

  const regionShops = await db
    .select({
      shop: shops,
      planName: subscriptionPlans.name,
      wardName: wards.name,
    })
    .from(shops)
    .innerJoin(subscriptionPlans, eq(shops.planId, subscriptionPlans.id))
    .innerJoin(wards, eq(shops.wardId, wards.id))
    .where(
      or(
        eq(shops.partnerId, p.id),
        p.wardId
          ? eq(shops.wardId, p.wardId)
          : p.districtId
            ? eq(shops.districtId, p.districtId)
            : eq(shops.provinceId, p.provinceId)
      )
    )
    .orderBy(desc(shops.createdAt));

  const [commissions, payouts] = await Promise.all([
    db
      .select({ comm: partnerCommissions, shopName: shops.name })
      .from(partnerCommissions)
      .leftJoin(shops, eq(partnerCommissions.shopId, shops.id))
      .where(eq(partnerCommissions.partnerId, p.id))
      .orderBy(desc(partnerCommissions.createdAt)),
    db
      .select()
      .from(partnerPayouts)
      .where(eq(partnerPayouts.partnerId, p.id))
      .orderBy(desc(partnerPayouts.createdAt)),
  ]);

  const totalEarned = commissions.reduce((s, r) => s + r.comm.commissionAmount, 0);
  const paidShopsCount = regionShops.filter((s) => s.shop.packageTier > 0).length;

  return c.json({
    partner: {
      ...p,
      regionLabel: [partner.wardName, partner.districtName, partner.provinceName]
        .filter(Boolean)
        .join(', '),
    },
    stats: {
      totalShops: regionShops.length,
      paidShopsCount,
      totalEarned,
      walletBalance: p.walletBalance,
      commissionRatePercent: Math.round(p.commissionRate * 100),
    },
    shops: regionShops.map((r) => ({ ...r.shop, planName: r.planName, wardName: r.wardName })),
    commissions: commissions.map((r) => ({ ...r.comm, shopName: r.shopName || 'Dịch vụ Thợ' })),
    payouts,
  });
});

// Quick-Create Local Grocery Shop on mobile + 14-day Pro Trial + 2 Free Broadcast Credits
v3.post('/partner/quick-shop', requireRole('SUB_ADMIN'), async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const [partner] = await db
    .select()
    .from(regionalPartners)
    .where(eq(regionalPartners.userId, user.id))
    .limit(1);
  if (!partner) return c.json({ error: 'Không tìm thấy thông tin Trưởng Trạm' }, 404);

  const body = await c.req.json<{
    ownerName: string;
    email: string;
    password?: string;
    phone: string;
    shopName: string;
    wardId?: number;
    addressDetail?: string;
  }>();

  const cleanEmail = body.email?.trim().toLowerCase();
  if (!cleanEmail || !body.ownerName?.trim() || !body.shopName?.trim() || !body.phone?.trim()) {
    return c.json({ error: 'Vui lòng nhập đầy đủ họ tên, SĐT, email và tên tạp hóa' }, 400);
  }

  const [dup] = await db.select({ id: users.id }).from(users).where(eq(users.email, cleanEmail)).limit(1);
  if (dup) return c.json({ error: 'Email này đã tồn tại trên hệ thống' }, 409);

  const now = Date.now();
  const trialExpiresAt = now + 14 * 24 * 3600 * 1000;
  const passwordHash = await hashPassword(body.password || '123456');

  const provinceId = partner.provinceId;
  const districtId = partner.districtId || 1;
  const wardId = body.wardId || partner.wardId || 1;

  const [createdUser] = await db
    .insert(users)
    .values({
      email: cleanEmail,
      passwordHash,
      fullName: body.ownerName.trim(),
      phone: body.phone.trim(),
      role: 'VENDOR',
      provinceId,
      districtId,
      wardId,
      addressDetail: body.addressDetail?.trim() || 'Trung tâm Xã',
      isActive: 1,
      createdAt: now,
    })
    .returning();

  const [proPlan] = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.code, 'PRO'))
    .limit(1);

  const [createdShop] = await db
    .insert(shops)
    .values({
      ownerId: createdUser.id,
      name: body.shopName.trim(),
      slug: `${slugify(body.shopName)}-${createdUser.id}`,
      description: 'Đại lý tạp hóa địa phương kích hoạt dùng thử Pro 14 ngày.',
      phone: body.phone.trim(),
      provinceId,
      districtId,
      wardId,
      addressDetail: body.addressDetail?.trim() || 'Trung tâm Xã',
      planId: proPlan?.id || 2,
      planExpiresAt: trialExpiresAt,
      maxProducts: proPlan?.maxProducts || 100,
      boostCredits: 5,
      broadcastCredits: 2, // +2 Free Broadcast Credits
      packageTier: 1,
      badgeText: 'Đại lý Uy tín (Dùng thử)',
      partnerId: partner.id,
      kycStatus: 'APPROVED',
      createdAt: now,
    })
    .returning();

  return c.json(
    {
      ok: true,
      shop: createdShop,
      credentials: { email: cleanEmail, password: body.password || '123456' },
    },
    201
  );
});

v3.post('/partner/payouts', requireRole('SUB_ADMIN'), async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const [partner] = await db
    .select()
    .from(regionalPartners)
    .where(eq(regionalPartners.userId, user.id))
    .limit(1);
  if (!partner) return c.json({ error: 'Không tìm thấy Trưởng Trạm' }, 404);

  const { amount, bankInfo } = await c.req.json<{ amount: number; bankInfo?: string }>();
  const reqAmount = Number(amount || 0);
  if (reqAmount < 50000) return c.json({ error: 'Số tiền rút tối thiểu là 50.000đ' }, 400);
  if (reqAmount > partner.walletBalance) {
    return c.json({ error: 'Số dư hoa hồng không đủ' }, 400);
  }

  await db
    .update(regionalPartners)
    .set({
      walletBalance: partner.walletBalance - reqAmount,
      bankInfo: bankInfo?.trim() || partner.bankInfo,
    })
    .where(eq(regionalPartners.id, partner.id));

  const [payout] = await db
    .insert(partnerPayouts)
    .values({
      partnerId: partner.id,
      amount: reqAmount,
      bankInfo: bankInfo?.trim() || partner.bankInfo || '',
      status: 'REQUESTED',
      createdAt: Date.now(),
    })
    .returning();

  return c.json({ payout }, 201);
});

// =========================================================================
// 2. ADMIN PARTNER MANAGEMENT (/api/admin/partners & payouts)
// =========================================================================
v3.get('/admin/partners', requireRole('ADMIN'), async (c) => {
  const db = getDb(c.env.DB);
  const [partners, payouts] = await Promise.all([
    db
      .select({
        partner: regionalPartners,
        userName: users.fullName,
        userEmail: users.email,
        userPhone: users.phone,
        provinceName: provinces.name,
        districtName: districts.name,
        wardName: wards.name,
      })
      .from(regionalPartners)
      .innerJoin(users, eq(regionalPartners.userId, users.id))
      .innerJoin(provinces, eq(regionalPartners.provinceId, provinces.id))
      .leftJoin(districts, eq(regionalPartners.districtId, districts.id))
      .leftJoin(wards, eq(regionalPartners.wardId, wards.id))
      .orderBy(desc(regionalPartners.createdAt)),
    db
      .select({
        payout: partnerPayouts,
        partnerName: users.fullName,
        partnerEmail: users.email,
      })
      .from(partnerPayouts)
      .innerJoin(regionalPartners, eq(partnerPayouts.partnerId, regionalPartners.id))
      .innerJoin(users, eq(regionalPartners.userId, users.id))
      .orderBy(desc(partnerPayouts.createdAt)),
  ]);

  return c.json({
    partners: partners.map((r) => ({
      ...r.partner,
      userName: r.userName,
      userEmail: r.userEmail,
      userPhone: r.userPhone,
      regionLabel: [r.wardName, r.districtName, r.provinceName].filter(Boolean).join(', '),
    })),
    payouts: payouts.map((r) => ({
      ...r.payout,
      partnerName: r.partnerName,
      partnerEmail: r.partnerEmail,
    })),
  });
});

v3.post('/admin/partners', requireRole('ADMIN'), async (c) => {
  const body = await c.req.json<{
    fullName: string;
    email: string;
    password?: string;
    phone?: string;
    provinceId: number;
    districtId?: number | null;
    wardId?: number | null;
    commissionRate?: number;
    bankInfo?: string;
  }>();
  const db = getDb(c.env.DB);
  const cleanEmail = body.email?.trim().toLowerCase();
  if (!cleanEmail || !body.fullName?.trim()) {
    return c.json({ error: 'Vui lòng nhập họ tên và email Trưởng Trạm' }, 400);
  }

  const now = Date.now();
  const passwordHash = await hashPassword(body.password || '123456');
  const [createdUser] = await db
    .insert(users)
    .values({
      email: cleanEmail,
      passwordHash,
      fullName: body.fullName.trim(),
      phone: body.phone?.trim() || null,
      role: 'SUB_ADMIN',
      provinceId: Number(body.provinceId || 1),
      districtId: body.districtId ? Number(body.districtId) : null,
      wardId: body.wardId ? Number(body.wardId) : null,
      isActive: 1,
      createdAt: now,
    })
    .returning();

  const [partner] = await db
    .insert(regionalPartners)
    .values({
      userId: createdUser.id,
      provinceId: Number(body.provinceId || 1),
      districtId: body.districtId ? Number(body.districtId) : null,
      wardId: body.wardId ? Number(body.wardId) : null,
      commissionRate: Number(body.commissionRate || 0.4),
      walletBalance: 0,
      bankInfo: body.bankInfo || '',
      status: 'ACTIVE',
      createdAt: now,
    })
    .returning();

  return c.json({ partner }, 201);
});

v3.patch('/admin/partners/:id', requireRole('ADMIN'), async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json<{ commissionRate?: number; status?: 'ACTIVE' | 'LOCKED' }>();
  const db = getDb(c.env.DB);
  await db
    .update(regionalPartners)
    .set({
      ...(body.commissionRate !== undefined ? { commissionRate: Number(body.commissionRate) } : {}),
      ...(body.status ? { status: body.status } : {}),
    })
    .where(eq(regionalPartners.id, id));
  return c.json({ ok: true });
});

v3.post('/admin/payouts/:id/approve', requireRole('ADMIN'), async (c) => {
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db
    .update(partnerPayouts)
    .set({ status: 'PAID', paidAt: Date.now() })
    .where(eq(partnerPayouts.id, id));
  return c.json({ ok: true });
});

// =========================================================================
// 3. QR STORE POSTER TRACKING & SELLER LEGAL COMMITMENT
// =========================================================================
v3.post('/shops/:id/qr-scan', async (c) => {
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db
    .update(shops)
    .set({ qrScansCount: sql`${shops.qrScansCount} + 1` })
    .where(eq(shops.id, id));
  return c.json({ ok: true });
});

v3.post('/seller/accept-legal', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const db = getDb(c.env.DB);
  const now = Date.now();
  await db
    .update(shops)
    .set({ legalAcceptedAt: now })
    .where(eq(shops.id, user.shopId));
  return c.json({ ok: true, legalAcceptedAt: now });
});

// =========================================================================
// 4. LOCAL SERVICES ("GỌI THỢ XÃ") + 99K/MONTH VERIFIED PRO PACKAGE
// =========================================================================
v3.get('/services', async (c) => {
  const wardId = Number(c.req.query('wardId') || 0);
  const districtId = Number(c.req.query('districtId') || 0);
  const category = c.req.query('category') || '';
  const now = Date.now();
  const db = getDb(c.env.DB);

  const filters = [eq(localServices.status, 'ACTIVE')];
  if (wardId) filters.push(eq(localServices.wardId, wardId));
  else if (districtId) filters.push(eq(localServices.districtId, districtId));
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
    .orderBy(desc(localServices.isVerifiedPro), desc(localServices.rating), desc(localServices.id));

  return c.json({
    services: rows.map((r) => {
      const activePro =
        r.sv.isVerifiedPro === 1 && (!r.sv.planExpiresAt || r.sv.planExpiresAt > now);
      return {
        ...r.sv,
        isVerifiedPro: activePro ? 1 : 0,
        // Free listings hide full phone number; Verified Pro (99k/mo) unlocks 1-tap direct call!
        phone: activePro ? r.sv.phone : maskPhone(r.sv.phone),
        phoneUnlocked: activePro,
        images: (() => {
          try {
            return JSON.parse(r.sv.imagesJson || '[]');
          } catch {
            return [];
          }
        })(),
        providerName: r.providerName,
        wardName: r.wardName,
        districtName: r.districtName,
      };
    }),
  });
});

v3.post('/services', requireAuth, async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json<{
    category: string;
    title: string;
    description: string;
    priceFrom: number;
    phone: string;
    provinceId?: number;
    districtId?: number;
    wardId?: number;
    images?: string[];
  }>();

  if (!body.title?.trim() || !body.phone?.trim()) {
    return c.json({ error: 'Vui lòng nhập tiêu đề dịch vụ và số điện thoại liên hệ' }, 400);
  }

  const db = getDb(c.env.DB);
  const [created] = await db
    .insert(localServices)
    .values({
      providerId: user.id,
      provinceId: Number(body.provinceId || user.provinceId || 1),
      districtId: Number(body.districtId || user.districtId || 1),
      wardId: Number(body.wardId || user.wardId || 1),
      category: (body.category || 'KHAC') as any,
      title: body.title.trim(),
      description: body.description?.trim() || '',
      priceFrom: Number(body.priceFrom || 100000),
      phone: body.phone.trim(),
      imagesJson: JSON.stringify(body.images || []),
      isVerifiedPro: 0,
      status: 'ACTIVE',
      createdAt: Date.now(),
    })
    .returning();

  return c.json({ service: created }, 201);
});

v3.post('/services/:id/call', async (c) => {
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db
    .update(localServices)
    .set({ callCount: sql`${localServices.callCount} + 1` })
    .where(eq(localServices.id, id));
  return c.json({ ok: true });
});

// Upgrade service listing to "Gói Thợ Uy Tín" (99.000đ/tháng) via VietQR
v3.post('/services/:id/upgrade', requireAuth, async (c) => {
  const user = c.get('user')!;
  const serviceId = Number(c.req.param('id'));
  const db = getDb(c.env.DB);

  const [sv] = await db
    .select()
    .from(localServices)
    .where(and(eq(localServices.id, serviceId), eq(localServices.providerId, user.id)))
    .limit(1);
  if (!sv) return c.json({ error: 'Không tìm thấy tin dịch vụ của bạn' }, 404);

  const amount = 99000;
  const now = Date.now();
  const [tx] = await db
    .insert(planTransactions)
    .values({
      shopId: user.shopId || null,
      serviceId: sv.id,
      txType: 'SERVICE_PRO',
      durationDays: 30,
      amount,
      transferContent: `NAPGOI_0_TMP`,
      status: 'PENDING',
      createdAt: now,
    })
    .returning();

  const transferContent = `NAPGOI_0_${tx.id}`;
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

  return c.json({ transaction: { ...tx, transferContent }, vietQrUrl }, 201);
});

export default v3;
