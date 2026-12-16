import { Hono } from 'hono';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { AppEnv } from '../types';
import {
  cartItems,
  carts,
  debtRecords,
  districts,
  getDb,
  orderItems,
  orders,
  products,
  productVariants,
  provinces,
  reviews,
  shopCreditCustomers,
  shopLoyalty,
  shopMarketplaceConnections,
  shops,
  users,
  vouchers,
  wards,
} from '../db';
import { requireAuth } from './middleware';
import { buildVietQrUrl, calculateBaseSeoScore } from '../lib/seo';
import { getShopeePlatformAndConfig, pushShopeeStockUpdate } from './services/shopeeOpenApi';

const ordersApi = new Hono<AppEnv>();
ordersApi.use('*', requireAuth);

function parseFirstImage(json: string): string {
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) && arr[0] ? arr[0] : '';
  } catch {
    return '';
  }
}

function calcDiscount(
  voucher: typeof vouchers.$inferSelect | undefined,
  subtotal: number
): number {
  if (!voucher || !voucher.isActive) return 0;
  const now = Date.now();
  if (voucher.startsAt > now || voucher.endsAt < now) return 0;
  if (voucher.usedCount >= voucher.usageLimit) return 0;
  if (subtotal < voucher.minOrderValue) return 0;

  if (voucher.discountType === 'FIXED') {
    return Math.min(subtotal, voucher.discountValue);
  }
  const raw = Math.floor((subtotal * voucher.discountValue) / 100);
  return voucher.maxDiscount ? Math.min(raw, voucher.maxDiscount) : raw;
}

ordersApi.post('/checkout', async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json<{
    cartItemIds?: number[];
    receiverName: string;
    receiverPhone: string;
    provinceId: number;
    districtId: number;
    wardId: number;
    addressDetail: string;
    deliveryMethod?: 'LOCAL_DRIVER' | 'BUS_STATION' | 'PICKUP';
    pickupSlot?: string;
    paymentMethod: 'COD' | 'VIETQR' | 'CREDIT_BOOK';
    useLoyaltyPoints?: boolean;
    platformVoucherCode?: string;
    shopVoucherCodes?: Record<string, string>; // shopId -> voucherCode
    referralSource?: string;
    note?: string;
  }>();

  if (
    !body.receiverName?.trim() ||
    !body.receiverPhone?.trim() ||
    !body.provinceId ||
    !body.districtId ||
    !body.wardId ||
    !body.addressDetail?.trim()
  ) {
    return c.json({ error: 'Vui lòng điền đầy đủ thông tin người nhận và địa chỉ 3 cấp' }, 400);
  }

  const db = getDb(c.env.DB);
  const [userCart] = await db.select().from(carts).where(eq(carts.userId, user.id)).limit(1);
  if (!userCart) return c.json({ error: 'Giỏ hàng trống' }, 400);

  const itemFilters = [eq(cartItems.cartId, userCart.id)];
  if (body.cartItemIds && body.cartItemIds.length > 0) {
    itemFilters.push(inArray(cartItems.id, body.cartItemIds));
  }

  const rows = await db
    .select({
      cartItemId: cartItems.id,
      quantity: cartItems.quantity,
      product: products,
      variant: productVariants,
      shop: shops,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .innerJoin(shops, eq(cartItems.shopId, shops.id))
    .leftJoin(productVariants, eq(cartItems.variantId, productVariants.id))
    .where(and(...itemFilters));

  if (rows.length === 0) {
    return c.json({ error: 'Không có sản phẩm nào để đặt hàng' }, 400);
  }

  // Group by shop
  const byShop = new Map<number, typeof rows>();
  for (const r of rows) {
    const list = byShop.get(r.shop.id) || [];
    list.push(r);
    byShop.set(r.shop.id, list);
  }

  // Optional platform voucher
  let platformVoucher: typeof vouchers.$inferSelect | undefined;
  if (body.platformVoucherCode?.trim()) {
    const [pv] = await db
      .select()
      .from(vouchers)
      .where(
        and(
          eq(vouchers.code, body.platformVoucherCode.trim().toUpperCase()),
          eq(vouchers.scope, 'PLATFORM')
        )
      )
      .limit(1);
    platformVoucher = pv;
  }

  const createdOrders = [];
  const now = Date.now();
  let platformVoucherUsed = false;
  const deliveryMethod =
    body.deliveryMethod === 'PICKUP'
      ? 'PICKUP'
      : body.deliveryMethod === 'BUS_STATION'
        ? 'BUS_STATION'
        : 'LOCAL_DRIVER';

  const [buyerRow] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
  let remainingLoyalty = body.useLoyaltyPoints ? buyerRow?.loyaltyPoints || 0 : 0;

  for (const [shopId, shopRows] of byShop.entries()) {
    const shop = shopRows[0].shop;
    let subtotal = 0;

    // Validate Credit Book eligibility if chosen
    if (body.paymentMethod === 'CREDIT_BOOK') {
      const [eligible] = await db
        .select()
        .from(shopCreditCustomers)
        .where(
          and(
            eq(shopCreditCustomers.shopId, shopId),
            eq(shopCreditCustomers.customerId, user.id),
            eq(shopCreditCustomers.isEnabled, 1)
          )
        )
        .limit(1);
      if (!eligible) {
        return c.json(
          { error: `Cửa hàng "${shop.name}" chưa bật quyền Ghi sổ nợ cho tài khoản của bạn.` },
          403
        );
      }
    }

    const preparedItems = shopRows.map((r) => {
      const unitPrice = r.variant
        ? r.variant.price
        : r.product.isFlashSale && r.product.flashSalePrice
          ? r.product.flashSalePrice
          : r.product.price;
      subtotal += unitPrice * r.quantity;
      return {
        productId: r.product.id,
        variantId: r.variant?.id ?? null,
        productName: r.product.name,
        variantName: r.variant?.name ?? null,
        imageUrl: parseFirstImage(r.product.imagesJson),
        unitPrice,
        quantity: r.quantity,
        product: r.product,
        variant: r.variant,
      };
    });

    const shippingFee =
      deliveryMethod === 'PICKUP'
        ? 0
        : shop.wardId === body.wardId
          ? shop.shippingFeeWard
          : shop.shippingFeeDistrict;

    let shopVoucherDiscount = 0;
    const shopCode = body.shopVoucherCodes?.[String(shopId)]?.trim().toUpperCase();
    if (shopCode) {
      const [sv] = await db
        .select()
        .from(vouchers)
        .where(and(eq(vouchers.code, shopCode), eq(vouchers.shopId, shopId)))
        .limit(1);
      shopVoucherDiscount = calcDiscount(sv, subtotal);
      if (shopVoucherDiscount > 0 && sv) {
        await db
          .update(vouchers)
          .set({ usedCount: sv.usedCount + 1 })
          .where(eq(vouchers.id, sv.id));
      }
    }

    let platformVoucherDiscount = 0;
    if (platformVoucher && !platformVoucherUsed) {
      platformVoucherDiscount = calcDiscount(platformVoucher, subtotal);
      if (platformVoucherDiscount > 0) {
        platformVoucherUsed = true;
        await db
          .update(vouchers)
          .set({ usedCount: platformVoucher.usedCount + 1 })
          .where(eq(vouchers.id, platformVoucher.id));
      }
    }

    const preLoyalty = Math.max(
      0,
      subtotal + shippingFee - shopVoucherDiscount - platformVoucherDiscount
    );
    const loyaltyPointsUsed = Math.min(remainingLoyalty, preLoyalty);
    remainingLoyalty -= loyaltyPointsUsed;
    const totalAmount = Math.max(0, preLoyalty - loyaltyPointsUsed);
    const orderCode = `CX${now.toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`;

    const [newOrder] = await db
      .insert(orders)
      .values({
        orderCode,
        userId: user.id,
        shopId,
        status: 'PENDING',
        deliveryMethod,
        pickupSlot: deliveryMethod === 'PICKUP' ? body.pickupSlot || 'Trong hôm nay' : null,
        paymentMethod:
          body.paymentMethod === 'VIETQR'
            ? 'VIETQR'
            : body.paymentMethod === 'CREDIT_BOOK'
              ? 'CREDIT_BOOK'
              : 'COD',
        paymentStatus: 'UNPAID',
        subtotal,
        shippingFee,
        shopVoucherDiscount,
        platformVoucherDiscount,
        loyaltyPointsUsed,
        totalAmount,
        receiverName: body.receiverName.trim(),
        receiverPhone: body.receiverPhone.trim(),
        provinceId: body.provinceId,
        districtId: body.districtId,
        wardId: body.wardId,
        addressDetail: body.addressDetail.trim(),
        note: body.note?.trim() || null,
        referralSource: body.referralSource || null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (body.referralSource === 'qr_store') {
      await db
        .update(shops)
        .set({ qrOrdersCount: sql`${shops.qrOrdersCount} + 1` })
        .where(eq(shops.id, shopId));
    }

    // Record into Local Credit Book if paymentMethod === 'CREDIT_BOOK'
    if (body.paymentMethod === 'CREDIT_BOOK') {
      await db.insert(debtRecords).values({
        shopId,
        customerId: user.id,
        orderId: newOrder.id,
        amount: totalAmount,
        status: 'UNPAID',
        dueDate: now + 30 * 24 * 3600 * 1000,
        note: `Ghi sổ nợ đơn #${orderCode}`,
        createdAt: now,
      });
    }

    // Update Shop Loyalty counter
    const [existingLoyalty] = await db
      .select()
      .from(shopLoyalty)
      .where(and(eq(shopLoyalty.shopId, shopId), eq(shopLoyalty.userId, user.id)))
      .limit(1);
    if (existingLoyalty) {
      await db
        .update(shopLoyalty)
        .set({
          ordersCount: existingLoyalty.ordersCount + 1,
          totalSpent: existingLoyalty.totalSpent + totalAmount,
          updatedAt: now,
        })
        .where(eq(shopLoyalty.id, existingLoyalty.id));
    } else {
      await db.insert(shopLoyalty).values({
        shopId,
        userId: user.id,
        ordersCount: 1,
        totalSpent: totalAmount,
        updatedAt: now,
      });
    }

    for (const item of preparedItems) {
      await db.insert(orderItems).values({
        orderId: newOrder.id,
        productId: item.productId,
        variantId: item.variantId,
        productName: item.productName,
        variantName: item.variantName,
        imageUrl: item.imageUrl,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
      });

      const newSales = item.product.salesCount + item.quantity;
      const newSeoScore = calculateBaseSeoScore({
        isPinned: item.product.isPinned,
        boostLevel: item.product.boostLevel,
        boostExpiresAt: item.product.boostExpiresAt,
        packageTier: item.product.packageTier,
        salesCount: newSales,
      });

      const newStock = Math.max(0, item.product.stock - item.quantity);
      await db
        .update(products)
        .set({
          stock: newStock,
          salesCount: newSales,
          seoScore: newSeoScore,
          updatedAt: now,
        })
        .where(eq(products.id, item.productId));

      let newVariantStock: number | null = null;
      if (item.variantId) {
        newVariantStock = Math.max(0, (item.variant?.stock ?? item.product.stock) - item.quantity);
        await db
          .update(productVariants)
          .set({ stock: sql`MAX(0, ${productVariants.stock} - ${item.quantity})` })
          .where(eq(productVariants.id, item.variantId));
      }

      // 2-Way Async Stock Deduction back to Shopee Open Platform (non-blocking via waitUntil)
      if (item.product.externalPlatform === 'SHOPEE' && item.product.externalItemId) {
        const externalItemId = item.product.externalItemId;
        const externalModelId = item.variant?.externalModelId ?? null;
        const targetStock = newVariantStock !== null ? newVariantStock : newStock;
        const pushTask = (async () => {
          try {
            const [{ platform, config }, [conn]] = await Promise.all([
              getShopeePlatformAndConfig(db),
              db
                .select()
                .from(shopMarketplaceConnections)
                .where(
                  and(
                    eq(shopMarketplaceConnections.shopId, shopId),
                    eq(shopMarketplaceConnections.platformCode, 'SHOPEE'),
                    eq(shopMarketplaceConnections.status, 'CONNECTED'),
                    eq(shopMarketplaceConnections.autoSyncStock, 1)
                  )
                )
                .limit(1),
            ]);
            if (platform?.isEnabled && conn) {
              await pushShopeeStockUpdate({
                config,
                connection: conn,
                externalItemId,
                externalModelId,
                newStock: targetStock,
              });
            }
          } catch {
            // Best-effort async push to Shopee; never fail local checkout
          }
        })();

        try {
          c.executionCtx.waitUntil(pushTask);
        } catch {
          void pushTask;
        }
      }
    }

    const vietQrUrl =
      newOrder.paymentMethod === 'VIETQR'
        ? buildVietQrUrl({
            bankId: shop.bankId || c.env.ADMIN_BANK_ID || 'MB',
            accountNo: shop.bankAccount || c.env.ADMIN_BANK_ACCOUNT || '0988886666',
            accountName: shop.bankAccountName || shop.name,
            amount: totalAmount,
            addInfo: `THANHTOAN ${orderCode}`,
          })
        : null;

    createdOrders.push({
      ...newOrder,
      shopName: shop.name,
      vietQrUrl,
    });
  }

  // Deduct loyalty points if used
  if (body.useLoyaltyPoints && buyerRow && remainingLoyalty !== buyerRow.loyaltyPoints) {
    await db
      .update(users)
      .set({ loyaltyPoints: remainingLoyalty })
      .where(eq(users.id, user.id));
  }

  // Remove ordered items from cart
  const orderedCartIds = rows.map((r) => r.cartItemId);
  await db.delete(cartItems).where(inArray(cartItems.id, orderedCartIds));

  return c.json({ orders: createdOrders }, 201);
});

ordersApi.get('/', async (c) => {
  const user = c.get('user')!;
  const status = c.req.query('status');
  const db = getDb(c.env.DB);

  const filters = [eq(orders.userId, user.id)];
  if (status && status !== 'ALL') {
    filters.push(eq(orders.status, status as typeof orders.$inferSelect.status));
  }

  const orderRows = await db
    .select({
      order: orders,
      shopName: shops.name,
      shopPhone: shops.phone,
      shopLat: shops.latitude,
      shopLng: shops.longitude,
      wardName: wards.name,
      districtName: districts.name,
      provinceName: provinces.name,
    })
    .from(orders)
    .innerJoin(shops, eq(orders.shopId, shops.id))
    .innerJoin(wards, eq(orders.wardId, wards.id))
    .innerJoin(districts, eq(orders.districtId, districts.id))
    .innerJoin(provinces, eq(orders.provinceId, provinces.id))
    .where(and(...filters))
    .orderBy(desc(orders.createdAt));

  if (orderRows.length === 0) return c.json({ orders: [] });

  const orderIds = orderRows.map((o) => o.order.id);
  const items = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds));

  const itemsByOrder = new Map<number, typeof items>();
  for (const it of items) {
    const arr = itemsByOrder.get(it.orderId) || [];
    arr.push(it);
    itemsByOrder.set(it.orderId, arr);
  }

  return c.json({
    orders: orderRows.map((o) => ({
      ...o.order,
      shopName: o.shopName,
      shopPhone: o.shopPhone,
      shopLat: o.shopLat,
      shopLng: o.shopLng,
      fullAddress: `${o.order.addressDetail}, ${o.wardName}, ${o.districtName}, ${o.provinceName}`,
      items: itemsByOrder.get(o.order.id) || [],
    })),
  });
});

ordersApi.post('/:id/cancel', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
    .limit(1);

  if (!order) return c.json({ error: 'Không tìm thấy đơn hàng' }, 404);
  if (order.status !== 'PENDING') {
    return c.json({ error: 'Chỉ có thể hủy đơn ở trạng thái Chờ xác nhận' }, 400);
  }

  await db
    .update(orders)
    .set({ status: 'CANCELLED', updatedAt: Date.now() })
    .where(eq(orders.id, id));
  return c.json({ ok: true });
});

ordersApi.post('/:id/dispute', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const { reason } = await c.req.json<{ reason: string }>();
  const db = getDb(c.env.DB);

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
    .limit(1);
  if (!order) return c.json({ error: 'Không tìm thấy đơn hàng' }, 404);

  await db
    .update(orders)
    .set({
      status: 'DISPUTED',
      disputeReason: reason?.trim() || 'Khiếu nại chất lượng sản phẩm / giao hàng',
      updatedAt: Date.now(),
    })
    .where(eq(orders.id, id));

  return c.json({ ok: true });
});

ordersApi.post('/:id/reviews', async (c) => {
  const user = c.get('user')!;
  const orderId = Number(c.req.param('id'));
  const body = await c.req.json<{
    productId: number;
    rating: number;
    comment: string;
    images?: string[];
  }>();

  const db = getDb(c.env.DB);
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, user.id)))
    .limit(1);
  if (!order || order.status !== 'COMPLETED') {
    return c.json({ error: 'Chỉ có thể đánh giá đơn hàng đã hoàn thành' }, 400);
  }

  const rating = Math.min(5, Math.max(1, Number(body.rating || 5)));
  await db.insert(reviews).values({
    productId: body.productId,
    orderId,
    userId: user.id,
    rating,
    comment: body.comment?.trim() || '',
    imagesJson: JSON.stringify(body.images || []),
    createdAt: Date.now(),
  });

  // Recalculate product rating
  const [stats] = await db
    .select({
      avg: sql<number>`AVG(${reviews.rating})`,
      cnt: sql<number>`COUNT(*)`,
    })
    .from(reviews)
    .where(eq(reviews.productId, body.productId));

  await db
    .update(products)
    .set({
      ratingAvg: Number(Number(stats?.avg || 5).toFixed(1)),
      ratingCount: Number(stats?.cnt || 1),
    })
    .where(eq(products.id, body.productId));

  return c.json({ ok: true }, 201);
});

export default ordersApi;
