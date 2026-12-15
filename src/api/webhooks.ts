import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import type { AppEnv } from '../types';
import { banners, getDb, localServices, planTransactions, products, shops, subscriptionPlans } from '../db';
import { calculateBaseSeoScore } from '../lib/seo';
import { invalidateWardCache } from '../lib/cache';
import { distributePartnerCommission } from '../lib/revenueShare';

const webhooks = new Hono<AppEnv>();

/**
 * Auto-approve VietQR Payment Webhook (SePay / Casso compatible)
 * Header: Authorization: Apikey <PAYMENT_WEBHOOK_SECRET> (or Bearer <SECRET>)
 * Body: { content / description, transferAmount / amount }
 * Parses NAPGOI_<SHOP_ID>_<TX_ID> automatically!
 */
webhooks.post('/payment', async (c) => {
  const authHeader = c.req.header('Authorization') || '';
  const expected = c.env.PAYMENT_WEBHOOK_SECRET || 'choxa-sepay-webhook-secret-2026';
  const token = authHeader.replace(/^(Apikey|Bearer)\s+/i, '').trim();

  if (!token || token !== expected) {
    return c.json({ error: 'Unauthorized Webhook API Key' }, 401);
  }

  const body = await c.req.json<any>();
  // Support both SePay ({ content, transferAmount }) and Casso ({ data: [{ description, amount }] })
  const records: Array<{ content: string; amount: number }> = Array.isArray(body?.data)
    ? body.data.map((d: any) => ({
        content: String(d.description || d.content || ''),
        amount: Number(d.amount || d.transferAmount || 0),
      }))
    : [
        {
          content: String(body.content || body.description || ''),
          amount: Number(body.transferAmount || body.amount || 0),
        },
      ];

  const db = getDb(c.env.DB);
  const processed: Array<{ txId: number; shopId: number; status: string }> = [];

  for (const rec of records) {
    const match = rec.content.toUpperCase().match(/NAPGOI[_\s-]*(\d+)[_\s-]*(\d+)/);
    if (!match) continue;

    const shopId = Number(match[1]);
    const txId = Number(match[2]);

    const [tx] = await db
      .select()
      .from(planTransactions)
      .where(eq(planTransactions.id, txId))
      .limit(1);

    if (!tx || tx.status !== 'PENDING') continue;
    if (tx.txType !== 'SERVICE_PRO' && tx.shopId !== shopId) continue;
    if (rec.amount < tx.amount) {
      await db
        .update(planTransactions)
        .set({ adminNote: `Webhook: Thiếu tiền (nhận ${rec.amount}đ / cần ${tx.amount}đ)` })
        .where(eq(planTransactions.id, tx.id));
      continue;
    }

    const now = Date.now();
    await db
      .update(planTransactions)
      .set({
        status: 'PAID',
        adminNote: `Tự động duyệt qua Webhook (${rec.amount.toLocaleString('vi-VN')}đ)`,
        approvedAt: now,
      })
      .where(eq(planTransactions.id, tx.id));

    // V3: Service Pro upgrade (99k/month)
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
      processed.push({ txId: tx.id, shopId: 0, status: 'PAID' });
      continue;
    }

    const [shop] = await db.select().from(shops).where(eq(shops.id, shopId)).limit(1);
    if (!shop) continue;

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

        const shopProds = await db.select().from(products).where(eq(products.shopId, shop.id));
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
    processed.push({ txId: tx.id, shopId, status: 'PAID' });
  }

  return c.json({ ok: true, processed });
});

export default webhooks;
