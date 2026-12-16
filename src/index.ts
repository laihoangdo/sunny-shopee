import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { and, eq, gt, lt } from 'drizzle-orm';
import type { AppEnv, Bindings } from './types';
import { attachUser } from './api/middleware';
import auth from './api/auth';
import oauth from './api/routes/oauth';
import locations from './api/locations';
import marketplace from './api/marketplace';
import cart from './api/cart';
import ordersApi from './api/orders';
import seller from './api/seller';
import admin from './api/admin';
import chat from './api/chat';
import upload from './api/upload';
import webhooks from './api/webhooks';
import v2 from './api/v2';
import v3 from './api/v3';
import v4 from './api/v4';
import userApi from './api/user';
import shopeeApi from './api/shopee';
import { carts, getDb, groupBuys, products, shops, subscriptionPlans } from './db';
import { calculateBaseSeoScore } from './lib/seo';
import { runShopeeCronSync } from './api/services/shopeeOpenApi';

const app = new Hono<AppEnv>();

app.use(
  '/api/*',
  cors({
    origin: (origin) => origin || '*',
    credentials: true,
  })
);

app.use('/api/*', attachUser);

app.get('/api/health', (c) =>
  c.json({
    status: 'ok',
    version: '2.0',
    app: c.env.APP_NAME || 'Chợ Xã V2',
    timestamp: Date.now(),
  })
);

app.route('/api/auth', auth);
app.route('/api/auth', oauth);
app.route('/api/locations', locations);
app.route('/api/marketplace', marketplace);
app.route('/api/cart', cart);
app.route('/api/orders', ordersApi);
app.route('/api/seller', seller);
app.route('/api/admin', admin);
app.route('/api/chat', chat);
app.route('/api/webhooks', webhooks);
app.route('/api/user', userApi);
app.route('/api', shopeeApi);
app.route('/api', v2);
app.route('/api', v3);
app.route('/api', v4);
app.route('/api', upload);

app.onError((err, c) => {
  console.error('Worker Error:', err);
  return c.json({ error: err.message || 'Lỗi máy chủ nội bộ' }, 500);
});

// Fallback to static SPA assets served by Cloudflare Workers Assets
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text('Not Found', 404);
});

/**
 * Cloudflare Cron Trigger (0 20 * * * UTC = 03:00 AM VN)
 * 1. Downgrade expired subscription plans to FREE & disable is_pinned
 * 2. Expire product SEO boosts & recalculate seo_score
 * 3. Close expired group_buys that did not reach target_qty
 * 4. Purge stale carts older than 30 days
 */
async function runScheduledCleanup(env: Bindings) {
  const db = getDb(env.DB);
  const now = Date.now();
  const thirtyDaysAgo = now - 30 * 24 * 3600 * 1000;

  // 1. Downgrade expired shop plans
  const [freePlan] = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.code, 'FREE'))
    .limit(1);

  if (freePlan) {
    const expiredShops = await db
      .select()
      .from(shops)
      .where(and(lt(shops.planExpiresAt, now), gt(shops.packageTier, 0)));

    for (const shop of expiredShops) {
      await db
        .update(shops)
        .set({
          planId: freePlan.id,
          maxProducts: freePlan.maxProducts,
          packageTier: 0,
          isPinned: 0,
          badgeText: null,
        })
        .where(eq(shops.id, shop.id));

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
          .set({ isPinned: 0, packageTier: 0, seoScore })
          .where(eq(products.id, p.id));
      }
    }
  }

  // 2. Expire product SEO boosts
  const expiredBoosts = await db
    .select()
    .from(products)
    .where(and(gt(products.boostLevel, 0), lt(products.boostExpiresAt, now)));

  for (const p of expiredBoosts) {
    const seoScore = calculateBaseSeoScore({
      isPinned: p.isPinned,
      boostLevel: 0,
      packageTier: p.packageTier,
      salesCount: p.salesCount,
    });
    await db
      .update(products)
      .set({ boostLevel: 0, boostExpiresAt: null, seoScore, updatedAt: now })
      .where(eq(products.id, p.id));
  }

  // 3. Close expired group_buys
  await db
    .update(groupBuys)
    .set({ status: 'EXPIRED' })
    .where(and(eq(groupBuys.status, 'OPEN'), lt(groupBuys.expiresAt, now)));

  // 4. Purge stale carts older than 30 days
  await db.delete(carts).where(lt(carts.updatedAt, thirtyDaysAgo));
}

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledEvent, env: Bindings, ctx: ExecutionContext) {
    const db = getDb(env.DB);
    // Every 4h cron refreshes Shopee OAuth tokens & syncs auto_sync_stock products
    ctx.waitUntil(runShopeeCronSync(db).catch(() => {}));
    // Nightly 03:00 VN cron (or manual trigger) runs full plan/boost/groupBuy/cart cleanup
    if (!event.cron || event.cron === '0 20 * * *') {
      ctx.waitUntil(runScheduledCleanup(env));
    }
  },
};
