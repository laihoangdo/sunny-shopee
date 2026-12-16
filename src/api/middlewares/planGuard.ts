import type { Context } from 'hono';
import { and, eq, gte, sql } from 'drizzle-orm';
import type { AppEnv } from '../../types';
import { getDb, products, shops, shopStaffs, subscriptionPlans } from '../../db';
import { calculateBaseSeoScore } from '../../lib/seo';

export interface ShopPlanState {
  shop: typeof shops.$inferSelect;
  plan: typeof subscriptionPlans.$inferSelect | null;
  downgraded: boolean;
  currentProductCount: number;
  maxStaff: number;
}

export function getMaxStaffForTier(tierLevel: number): number {
  if (tierLevel >= 2) return 5;
  if (tierLevel === 1) return 2;
  return 0;
}

/**
 * Loads the shop and its subscription plan.
 * If a paid plan has expired (plan_expires_at < Date.now()), atomically downgrades
 * the shop back to FREE (max_products = 10, is_pinned = 0, package_tier = 0)
 * and recalculates product SEO scores immediately so expired privileges can never be bypassed.
 */
export async function ensureFreshShopPlan(
  db: ReturnType<typeof getDb>,
  shopId: number
): Promise<ShopPlanState | null> {
  const [shopRow] = await db.select().from(shops).where(eq(shops.id, shopId)).limit(1);
  if (!shopRow) return null;

  let shop = shopRow;
  let [plan] = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.id, shop.planId))
    .limit(1);

  let downgraded = false;
  const now = Date.now();
  const isPaidPlan = (plan && plan.code !== 'FREE') || shop.packageTier > 0;

  if (isPaidPlan && shop.planExpiresAt && shop.planExpiresAt < now) {
    const [freePlan] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.code, 'FREE'))
      .limit(1);

    const freePlanId = freePlan?.id ?? shop.planId;
    const freeMaxProducts = freePlan?.maxProducts ?? 10;

    const [updatedShop] = await db
      .update(shops)
      .set({
        planId: freePlanId,
        maxProducts: freeMaxProducts,
        packageTier: 0,
        isPinned: 0,
        badgeText: null,
        planExpiresAt: null,
      })
      .where(eq(shops.id, shop.id))
      .returning();

    if (updatedShop) shop = updatedShop;
    if (freePlan) plan = freePlan;
    downgraded = true;

    const shopProds = await db.select().from(products).where(eq(products.shopId, shop.id));
    for (const p of shopProds) {
      const seoScore = calculateBaseSeoScore({
        isPinned: 0,
        boostLevel: p.boostLevel,
        boostExpiresAt: p.boostExpiresAt,
        packageTier: 0,
        salesCount: p.salesCount,
      });
      await db
        .update(products)
        .set({ isPinned: 0, packageTier: 0, seoScore, updatedAt: now })
        .where(eq(products.id, p.id));
    }
  }

  const [{ cnt }] = await db
    .select({ cnt: sql<number>`COUNT(*)` })
    .from(products)
    .where(eq(products.shopId, shop.id));

  return {
    shop,
    plan: plan || null,
    downgraded,
    currentProductCount: Number(cnt || 0),
    maxStaff: getMaxStaffForTier(shop.packageTier),
  };
}

/**
 * Checks whether adding `addingCount` new products stays within `shop.maxProducts`.
 * Returns a 403 Response if exceeded, or null if allowed.
 */
export function checkProductQuotaResponse(
  c: Context<AppEnv>,
  state: ShopPlanState,
  addingCount = 1
) {
  const limit = state.shop.maxProducts;
  const current = state.currentProductCount;
  if (limit !== -1 && current + addingCount > limit) {
    const msg =
      addingCount > 1
        ? `Bạn đang có ${current}/${limit} sản phẩm. Thêm ${addingCount} sản phẩm sẽ vượt giới hạn tối đa ${limit} sản phẩm của gói hiện tại. Vui lòng nâng cấp gói!`
        : `Bạn đã đạt giới hạn tối đa ${limit} sản phẩm của gói hiện tại. Vui lòng nâng cấp gói!`;

    return c.json(
      {
        code: 'PLAN_QUOTA_EXCEEDED',
        current,
        limit,
        adding: addingCount,
        planName: state.plan?.name || 'Gói Cơ bản',
        message: msg,
        error: msg,
      },
      403
    );
  }
  return null;
}

/**
 * Atomically deducts `cost` boost credits from shop if boost_credits >= cost.
 * Prevents race-condition double-spend on D1.
 */
export async function atomicDeductBoostCredits(
  db: ReturnType<typeof getDb>,
  shopId: number,
  cost: number
): Promise<{ ok: true; remaining: number } | { ok: false }> {
  const updated = await db
    .update(shops)
    .set({ boostCredits: sql`${shops.boostCredits} - ${cost}` })
    .where(and(eq(shops.id, shopId), gte(shops.boostCredits, cost)))
    .returning({ boostCredits: shops.boostCredits });

  if (!updated || updated.length === 0) return { ok: false };
  return { ok: true, remaining: updated[0].boostCredits };
}

/**
 * Atomically deducts 1 broadcast credit if broadcast_credits >= 1.
 */
export async function atomicDeductBroadcastCredit(
  db: ReturnType<typeof getDb>,
  shopId: number
): Promise<{ ok: true; remaining: number } | { ok: false }> {
  const updated = await db
    .update(shops)
    .set({ broadcastCredits: sql`${shops.broadcastCredits} - 1` })
    .where(and(eq(shops.id, shopId), gte(shops.broadcastCredits, 1)))
    .returning({ broadcastCredits: shops.broadcastCredits });

  if (!updated || updated.length === 0) return { ok: false };
  return { ok: true, remaining: updated[0].broadcastCredits };
}

/**
 * Strict check for multi-staff accounts:
 * FREE (tier 0) = 0 staff, PRO (tier 1) = max 2 staff, VIP/EXCLUSIVE (tier >= 2) = max 5 staff.
 */
export async function checkStaffQuotaResponse(c: Context<AppEnv>, db: ReturnType<typeof getDb>, state: ShopPlanState) {
  const limit = state.maxStaff;
  const existingStaffs = await db
    .select({ id: shopStaffs.id })
    .from(shopStaffs)
    .where(eq(shopStaffs.shopId, state.shop.id));
  const current = existingStaffs.length;

  if (limit <= 0) {
    const msg = 'Gói Cơ bản (Free) không hỗ trợ tài khoản Nhân viên. Vui lòng nâng cấp Gói Pro (tối đa 2 nhân viên) hoặc VIP (tối đa 5 nhân viên)!';
    return c.json(
      {
        code: 'STAFF_QUOTA_EXCEEDED',
        current,
        limit,
        planName: state.plan?.name || 'Gói Cơ bản',
        message: msg,
        error: msg,
      },
      403
    );
  }

  if (current >= limit) {
    const msg = `Bạn đã đạt giới hạn tối đa ${limit} tài khoản nhân viên của gói ${state.plan?.name || 'hiện tại'}. Vui lòng nâng cấp gói cao hơn!`;
    return c.json(
      {
        code: 'STAFF_QUOTA_EXCEEDED',
        current,
        limit,
        planName: state.plan?.name || 'Gói hiện tại',
        message: msg,
        error: msg,
      },
      403
    );
  }

  return null;
}

/**
 * Checks Flash Sale privilege: requires paid plan (Pro / VIP) or freeFlashSale flag.
 */
export function checkFlashSalePrivilegeResponse(c: Context<AppEnv>, state: ShopPlanState) {
  const allowed = (state.plan?.freeFlashSale ?? 0) === 1 || state.shop.packageTier >= 1;
  if (!allowed) {
    const msg = 'Tính năng đăng ký Flash Sale chỉ dành cho Đại lý dùng Gói Tạp Hóa Pro hoặc Gói Độc Quyền Xã. Vui lòng nâng cấp gói!';
    return c.json(
      {
        code: 'FLASH_SALE_PLAN_REQUIRED',
        planName: state.plan?.name || 'Gói Cơ bản',
        message: msg,
        error: msg,
      },
      403
    );
  }
  return null;
}
