import { and, eq, isNull, sql } from 'drizzle-orm';
import {
  getDb,
  orderItems,
  orders,
  partnerCommissions,
  products,
  regionalPartners,
  shops,
  users,
} from '../db';

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '09xx.xxx.xxx';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return '09xx.xxx.xxx';
  return `${digits.slice(0, 4)}.xxx.${digits.slice(-3)}`;
}

/**
 * Automatically distribute revenue share to the Regional Partner (SUB_ADMIN)
 * managing the shop's Ward/District (or directly linked via shop.partnerId).
 */
export async function distributePartnerCommission(
  db: ReturnType<typeof getDb>,
  params: {
    transactionId: number;
    grossAmount: number;
    shopId?: number | null;
    wardId?: number | null;
    districtId?: number | null;
  }
): Promise<{ partnerId: number; commissionAmount: number } | null> {
  if (params.grossAmount <= 0) return null;

  let partner: typeof regionalPartners.$inferSelect | undefined;
  let wardId = params.wardId || null;
  let districtId = params.districtId || null;

  if (params.shopId) {
    const [shop] = await db.select().from(shops).where(eq(shops.id, params.shopId)).limit(1);
    if (shop) {
      wardId = shop.wardId;
      districtId = shop.districtId;
      if (shop.partnerId) {
        const [direct] = await db
          .select()
          .from(regionalPartners)
          .where(and(eq(regionalPartners.id, shop.partnerId), eq(regionalPartners.status, 'ACTIVE')))
          .limit(1);
        partner = direct;
      }
    }
  }

  // Fallback 1: Partner assigned to exact Ward
  if (!partner && wardId) {
    const [byWard] = await db
      .select()
      .from(regionalPartners)
      .where(and(eq(regionalPartners.wardId, wardId), eq(regionalPartners.status, 'ACTIVE')))
      .limit(1);
    partner = byWard;
  }

  // Fallback 2: Partner assigned to District (wardId IS NULL)
  if (!partner && districtId) {
    const [byDist] = await db
      .select()
      .from(regionalPartners)
      .where(
        and(
          eq(regionalPartners.districtId, districtId),
          isNull(regionalPartners.wardId),
          eq(regionalPartners.status, 'ACTIVE')
        )
      )
      .limit(1);
    partner = byDist;
  }

  if (!partner) return null;

  const commissionAmount = Math.round(params.grossAmount * partner.commissionRate);
  if (commissionAmount <= 0) return null;

  await db.insert(partnerCommissions).values({
    partnerId: partner.id,
    shopId: params.shopId || null,
    transactionId: params.transactionId,
    grossAmount: params.grossAmount,
    commissionAmount,
    status: 'SETTLED',
    createdAt: Date.now(),
  });

  await db
    .update(regionalPartners)
    .set({ walletBalance: partner.walletBalance + commissionAmount })
    .where(eq(regionalPartners.id, partner.id));

  return { partnerId: partner.id, commissionAmount };
}

/**
 * Anti-Leakage Organic SEO & Loyalty Reward:
 * When an order completes on the app:
 * 1. Permanently add +10 to `seoScore` on each ordered product.
 * 2. Reward the buyer with +500 Loyalty Xu.
 */
export async function rewardCompletedOrder(db: ReturnType<typeof getDb>, orderId: number) {
  const [ord] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!ord) return;

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  for (const it of items) {
    await db
      .update(products)
      .set({ seoScore: sql`${products.seoScore} + 10` })
      .where(eq(products.id, it.productId));
  }

  await db
    .update(users)
    .set({ loyaltyPoints: sql`${users.loyaltyPoints} + 500` })
    .where(eq(users.id, ord.userId));
}
