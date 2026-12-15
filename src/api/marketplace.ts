import { Hono } from 'hono';
import { and, asc, desc, eq, gt, gte, isNull, like, lte, or, sql } from 'drizzle-orm';
import type { AppEnv } from '../types';
import {
  banners,
  categories,
  conversations,
  districts,
  getDb,
  keywordBids,
  orders,
  products,
  productVariants,
  provinces,
  reviews,
  shops,
  users,
  vouchers,
  wards,
} from '../db';
import { getHomeCache, setHomeCache } from '../lib/cache';
import { maskPhone } from '../lib/revenueShare';

const marketplace = new Hono<AppEnv>();

function parseImages(json: string): string[] {
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

marketplace.get('/home', async (c) => {
  const provinceId = Number(c.req.query('provinceId') || 0);
  const districtId = Number(c.req.query('districtId') || 0);
  const wardId = Number(c.req.query('wardId') || 0);

  // V2: Cloudflare KV Cache (TTL 90s per ward)
  const cached = await getHomeCache(c.env.CACHE_KV, provinceId, districtId, wardId);
  if (cached) {
    c.header('X-Cache', 'HIT');
    return c.json(cached);
  }

  const now = Date.now();
  const db = getDb(c.env.DB);

  // Active banners (global or matching selected area)
  const bannerConditions = [eq(banners.status, 'ACTIVE')];
  if (districtId) {
    bannerConditions.push(or(isNull(banners.districtId), eq(banners.districtId, districtId))!);
  }
  const activeBanners = await db
    .select()
    .from(banners)
    .where(and(...bannerConditions))
    .orderBy(asc(banners.sortOrder), desc(banners.id))
    .limit(8);

  const activeCategories = await db
    .select()
    .from(categories)
    .where(eq(categories.isActive, 1))
    .orderBy(asc(categories.sortOrder));

  // Product query helper with hyper-local SEO ranking formula:
  // Score = (is_pinned * 1000) + (active_boost * 500) + (package_tier * 200) + (local_match_ward * 150) + sales_count
  const localWardBonus = wardId
    ? sql<number>`CASE WHEN ${products.wardId} = ${wardId} THEN 150 ELSE 0 END`
    : sql<number>`0`;

  const dynamicSeoScore = sql<number>`(
    (${products.isPinned} * 1000) +
    (CASE WHEN ${products.boostLevel} > 0 AND (${products.boostExpiresAt} IS NULL OR ${products.boostExpiresAt} > ${now}) THEN ${products.boostLevel} * 500 ELSE 0 END) +
    (${products.packageTier} * 200) +
    ${localWardBonus} +
    ${products.salesCount}
  )`;

  const productFilters = [eq(products.isActive, 1), eq(shops.kycStatus, 'APPROVED')];
  if (districtId) {
    productFilters.push(eq(products.districtId, districtId));
  } else if (provinceId) {
    productFilters.push(eq(products.provinceId, provinceId));
  }

  const baseSelect = {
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
    flashSaleEndsAt: products.flashSaleEndsAt,
    isPinned: products.isPinned,
    boostLevel: products.boostLevel,
    boostExpiresAt: products.boostExpiresAt,
    packageTier: products.packageTier,
    wardId: products.wardId,
    districtId: products.districtId,
    shopName: shops.name,
    shopBadge: shops.badgeText,
    wardName: wards.name,
    districtName: districts.name,
    computedSeoScore: dynamicSeoScore,
  };

  const flashSaleRows = await db
    .select(baseSelect)
    .from(products)
    .innerJoin(shops, eq(products.shopId, shops.id))
    .innerJoin(wards, eq(products.wardId, wards.id))
    .innerJoin(districts, eq(products.districtId, districts.id))
    .where(and(...productFilters, eq(products.isFlashSale, 1)))
    .orderBy(desc(dynamicSeoScore))
    .limit(12);

  const recommendedRows = await db
    .select(baseSelect)
    .from(products)
    .innerJoin(shops, eq(products.shopId, shops.id))
    .innerJoin(wards, eq(products.wardId, wards.id))
    .innerJoin(districts, eq(products.districtId, districts.id))
    .where(and(...productFilters))
    .orderBy(desc(dynamicSeoScore), desc(products.id))
    .limit(24);

  const platformVouchers = await db
    .select()
    .from(vouchers)
    .where(
      and(
        eq(vouchers.scope, 'PLATFORM'),
        eq(vouchers.isActive, 1),
        lte(vouchers.startsAt, now),
        gte(vouchers.endsAt, now)
      )
    )
    .limit(6);

  const mapProduct = (p: (typeof recommendedRows)[number]) => ({
    ...p,
    images: parseImages(p.imagesJson),
    isSponsored:
      p.isPinned === 1 || (p.boostLevel > 0 && (!p.boostExpiresAt || p.boostExpiresAt > now)),
  });

  const payload = {
    banners: activeBanners,
    categories: activeCategories,
    flashSales: flashSaleRows.map(mapProduct),
    products: recommendedRows.map(mapProduct),
    platformVouchers,
  };
  await setHomeCache(c.env.CACHE_KV, provinceId, districtId, wardId, payload);
  c.header('X-Cache', 'MISS');
  return c.json(payload);
});

marketplace.get('/products', async (c) => {
  const q = c.req.query('q')?.trim() || '';
  const categoryId = Number(c.req.query('categoryId') || 0);
  const provinceId = Number(c.req.query('provinceId') || 0);
  const districtId = Number(c.req.query('districtId') || 0);
  const wardId = Number(c.req.query('wardId') || 0);
  const strictWard = c.req.query('strictWard') === '1';
  const shopId = Number(c.req.query('shopId') || 0);
  const sort = c.req.query('sort') || 'seo';
  const page = Math.max(1, Number(c.req.query('page') || 1));
  const limit = Math.min(48, Math.max(1, Number(c.req.query('limit') || 20)));
  const offset = (page - 1) * limit;
  const now = Date.now();
  const db = getDb(c.env.DB);

  const filters = [eq(products.isActive, 1), eq(shops.kycStatus, 'APPROVED')];
  if (q) {
    filters.push(or(like(products.name, `%${q}%`), like(products.description, `%${q}%`))!);
  }
  if (categoryId) filters.push(eq(products.categoryId, categoryId));
  if (shopId) filters.push(eq(products.shopId, shopId));
  if (strictWard && wardId) {
    filters.push(eq(products.wardId, wardId));
  } else if (districtId) {
    filters.push(eq(products.districtId, districtId));
  } else if (provinceId) {
    filters.push(eq(products.provinceId, provinceId));
  }

  const localWardBonus = wardId
    ? sql<number>`CASE WHEN ${products.wardId} = ${wardId} THEN 150 ELSE 0 END`
    : sql<number>`0`;

  const dynamicSeoScore = sql<number>`(
    (${products.isPinned} * 1000) +
    (CASE WHEN ${products.boostLevel} > 0 AND (${products.boostExpiresAt} IS NULL OR ${products.boostExpiresAt} > ${now}) THEN ${products.boostLevel} * 500 ELSE 0 END) +
    (${products.packageTier} * 200) +
    ${localWardBonus} +
    ${products.salesCount}
  )`;

  const orderByClause =
    sort === 'price_asc'
      ? [asc(products.price)]
      : sort === 'price_desc'
        ? [desc(products.price)]
        : sort === 'sales'
          ? [desc(products.salesCount)]
          : sort === 'newest'
            ? [desc(products.createdAt)]
            : [desc(dynamicSeoScore), desc(products.id)];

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
      flashSaleEndsAt: products.flashSaleEndsAt,
      isPinned: products.isPinned,
      boostLevel: products.boostLevel,
      boostExpiresAt: products.boostExpiresAt,
      packageTier: products.packageTier,
      wardId: products.wardId,
      districtId: products.districtId,
      shopName: shops.name,
      shopBadge: shops.badgeText,
      wardName: wards.name,
      districtName: districts.name,
      computedSeoScore: dynamicSeoScore,
    })
    .from(products)
    .innerJoin(shops, eq(products.shopId, shops.id))
    .innerJoin(wards, eq(products.wardId, wards.id))
    .innerJoin(districts, eq(products.districtId, districts.id))
    .where(and(...filters))
    .orderBy(...orderByClause)
    .limit(limit)
    .offset(offset);

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)` })
    .from(products)
    .innerJoin(shops, eq(products.shopId, shops.id))
    .where(and(...filters));

  // V2: Local Keyword Ads Auction — boost winning shop for searched keyword in ward to Top 1-2
  let winningShopIds = new Set<number>();
  if (q && wardId) {
    const activeBids = await db
      .select()
      .from(keywordBids)
      .where(and(eq(keywordBids.wardId, wardId), gt(keywordBids.expiresAt, now)))
      .orderBy(desc(keywordBids.bidAmount));
    const qLower = q.toLowerCase();
    for (const b of activeBids) {
      if (qLower.includes(b.keyword.toLowerCase()) || b.keyword.toLowerCase().includes(qLower)) {
        winningShopIds.add(b.shopId);
        if (winningShopIds.size >= 2) break;
      }
    }
  }

  const mappedProducts = rows.map((p) => {
    const isKeywordSponsored = winningShopIds.has(p.shopId);
    return {
      ...p,
      images: parseImages(p.imagesJson),
      isKeywordSponsored,
      isSponsored:
        isKeywordSponsored ||
        p.isPinned === 1 ||
        (p.boostLevel > 0 && (!p.boostExpiresAt || p.boostExpiresAt > now)),
    };
  });

  // Pin keyword-sponsored items to top 1-2
  if (winningShopIds.size > 0) {
    mappedProducts.sort((a, b) => Number(b.isKeywordSponsored) - Number(a.isKeywordSponsored));
  }

  return c.json({
    products: mappedProducts,
    pagination: {
      page,
      limit,
      total: Number(total || 0),
      totalPages: Math.ceil(Number(total || 0) / limit),
    },
  });
});

marketplace.get('/products/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const now = Date.now();
  const db = getDb(c.env.DB);

  const [prod] = await db
    .select({
      product: products,
      shop: shops,
      wardName: wards.name,
      districtName: districts.name,
      provinceName: provinces.name,
      categoryName: categories.name,
    })
    .from(products)
    .innerJoin(shops, eq(products.shopId, shops.id))
    .innerJoin(wards, eq(products.wardId, wards.id))
    .innerJoin(districts, eq(products.districtId, districts.id))
    .innerJoin(provinces, eq(products.provinceId, provinces.id))
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.id, id))
    .limit(1);

  if (!prod) {
    return c.json({ error: 'Không tìm thấy sản phẩm' }, 404);
  }

  const [variants, reviewRows, shopVouchers] = await Promise.all([
    db.select().from(productVariants).where(eq(productVariants.productId, id)),
    db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        comment: reviews.comment,
        imagesJson: reviews.imagesJson,
        createdAt: reviews.createdAt,
        userName: users.fullName,
      })
      .from(reviews)
      .innerJoin(users, eq(reviews.userId, users.id))
      .where(eq(reviews.productId, id))
      .orderBy(desc(reviews.createdAt))
      .limit(30),
    db
      .select()
      .from(vouchers)
      .where(
        and(
          eq(vouchers.shopId, prod.shop.id),
          eq(vouchers.isActive, 1),
          lte(vouchers.startsAt, now),
          gte(vouchers.endsAt, now)
        )
      ),
  ]);

  // V3 Anti-Leakage: Unlock full shop phone only if user has ordered or chatted with this shop (or is shop owner/admin)
  const viewer = c.get('user');
  let phoneUnlocked = false;
  if (viewer) {
    if (viewer.role === 'ADMIN' || viewer.shopId === prod.shop.id) {
      phoneUnlocked = true;
    } else {
      const [hasOrder, hasChat] = await Promise.all([
        db
          .select({ id: orders.id })
          .from(orders)
          .where(and(eq(orders.userId, viewer.id), eq(orders.shopId, prod.shop.id)))
          .limit(1),
        db
          .select({ id: conversations.id })
          .from(conversations)
          .where(and(eq(conversations.userId, viewer.id), eq(conversations.shopId, prod.shop.id)))
          .limit(1),
      ]);
      phoneUnlocked = hasOrder.length > 0 || hasChat.length > 0;
    }
  }

  return c.json({
    product: {
      ...prod.product,
      images: parseImages(prod.product.imagesJson),
      categoryName: prod.categoryName,
      wardName: prod.wardName,
      districtName: prod.districtName,
      provinceName: prod.provinceName,
      isSponsored:
        prod.product.isPinned === 1 ||
        (prod.product.boostLevel > 0 &&
          (!prod.product.boostExpiresAt || prod.product.boostExpiresAt > now)),
    },
    variants,
    shop: {
      ...prod.shop,
      phone: phoneUnlocked ? prod.shop.phone : maskPhone(prod.shop.phone),
      phoneUnlocked,
      wardName: prod.wardName,
      districtName: prod.districtName,
      provinceName: prod.provinceName,
    },
    reviews: reviewRows.map((r) => ({
      ...r,
      images: parseImages(r.imagesJson),
    })),
    shopVouchers,
  });
});

marketplace.get('/shops/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const now = Date.now();
  const db = getDb(c.env.DB);

  const [shopRow] = await db
    .select({
      shop: shops,
      wardName: wards.name,
      districtName: districts.name,
      provinceName: provinces.name,
    })
    .from(shops)
    .innerJoin(wards, eq(shops.wardId, wards.id))
    .innerJoin(districts, eq(shops.districtId, districts.id))
    .innerJoin(provinces, eq(shops.provinceId, provinces.id))
    .where(eq(shops.id, id))
    .limit(1);

  if (!shopRow) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const [shopProducts, shopVouchers] = await Promise.all([
    db
      .select()
      .from(products)
      .where(and(eq(products.shopId, id), eq(products.isActive, 1)))
      .orderBy(desc(products.seoScore), desc(products.id)),
    db
      .select()
      .from(vouchers)
      .where(
        and(
          eq(vouchers.shopId, id),
          eq(vouchers.isActive, 1),
          lte(vouchers.startsAt, now),
          gte(vouchers.endsAt, now)
        )
      ),
  ]);

  const viewer = c.get('user');
  let phoneUnlocked = false;
  if (viewer) {
    if (viewer.role === 'ADMIN' || viewer.shopId === shopRow.shop.id) {
      phoneUnlocked = true;
    } else {
      const [hasOrder, hasChat] = await Promise.all([
        db
          .select({ id: orders.id })
          .from(orders)
          .where(and(eq(orders.userId, viewer.id), eq(orders.shopId, shopRow.shop.id)))
          .limit(1),
        db
          .select({ id: conversations.id })
          .from(conversations)
          .where(and(eq(conversations.userId, viewer.id), eq(conversations.shopId, shopRow.shop.id)))
          .limit(1),
      ]);
      phoneUnlocked = hasOrder.length > 0 || hasChat.length > 0;
    }
  }

  return c.json({
    shop: {
      ...shopRow.shop,
      phone: phoneUnlocked ? shopRow.shop.phone : maskPhone(shopRow.shop.phone),
      phoneUnlocked,
      wardName: shopRow.wardName,
      districtName: shopRow.districtName,
      provinceName: shopRow.provinceName,
    },
    products: shopProducts.map((p) => ({
      ...p,
      images: parseImages(p.imagesJson),
      shopName: shopRow.shop.name,
      shopBadge: shopRow.shop.badgeText,
      wardName: shopRow.wardName,
      districtName: shopRow.districtName,
      isSponsored:
        p.isPinned === 1 || (p.boostLevel > 0 && (!p.boostExpiresAt || p.boostExpiresAt > now)),
    })),
    vouchers: shopVouchers,
  });
});

marketplace.get('/vouchers', async (c) => {
  const shopId = Number(c.req.query('shopId') || 0);
  const now = Date.now();
  const db = getDb(c.env.DB);

  const rows = await db
    .select()
    .from(vouchers)
    .where(
      and(
        eq(vouchers.isActive, 1),
        lte(vouchers.startsAt, now),
        gte(vouchers.endsAt, now),
        shopId ? or(eq(vouchers.scope, 'PLATFORM'), eq(vouchers.shopId, shopId)) : undefined
      )
    );
  return c.json({ vouchers: rows });
});

export default marketplace;
