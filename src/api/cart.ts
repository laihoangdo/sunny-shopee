import { Hono } from 'hono';
import { and, eq, isNull } from 'drizzle-orm';
import type { AppEnv } from '../types';
import { cartItems, carts, getDb, products, productVariants, shops, vouchers } from '../db';
import { requireAuth } from './middleware';

const cart = new Hono<AppEnv>();
cart.use('*', requireAuth);

function parseFirstImage(json: string): string {
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) && arr[0] ? arr[0] : '';
  } catch {
    return '';
  }
}

async function getOrCreateCart(db: ReturnType<typeof getDb>, userId: number) {
  const [existing] = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(carts)
    .values({ userId, updatedAt: Date.now() })
    .returning();
  return created;
}

cart.get('/', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const userCart = await getOrCreateCart(db, user.id);

  const rows = await db
    .select({
      itemId: cartItems.id,
      quantity: cartItems.quantity,
      productId: products.id,
      productName: products.name,
      productPrice: products.price,
      isFlashSale: products.isFlashSale,
      flashSalePrice: products.flashSalePrice,
      productImages: products.imagesJson,
      productStock: products.stock,
      variantId: productVariants.id,
      variantName: productVariants.name,
      variantPrice: productVariants.price,
      variantStock: productVariants.stock,
      shopId: shops.id,
      shopName: shops.name,
      shopBadge: shops.badgeText,
      shopWardId: shops.wardId,
      shopDistrictId: shops.districtId,
      shippingFeeWard: shops.shippingFeeWard,
      shippingFeeDistrict: shops.shippingFeeDistrict,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .innerJoin(shops, eq(cartItems.shopId, shops.id))
    .leftJoin(productVariants, eq(cartItems.variantId, productVariants.id))
    .where(eq(cartItems.cartId, userCart.id));

  // Group by shop (Shopee-style)
  const groupMap = new Map<
    number,
    {
      shopId: number;
      shopName: string;
      shopBadge: string | null;
      shopWardId: number;
      shopDistrictId: number;
      shippingFeeWard: number;
      shippingFeeDistrict: number;
      items: Array<{
        id: number;
        productId: number;
        variantId: number | null;
        productName: string;
        variantName: string | null;
        imageUrl: string;
        unitPrice: number;
        stock: number;
        quantity: number;
      }>;
    }
  >();

  for (const r of rows) {
    const unitPrice = r.variantId
      ? r.variantPrice!
      : r.isFlashSale && r.flashSalePrice
        ? r.flashSalePrice
        : r.productPrice;

    if (!groupMap.has(r.shopId)) {
      groupMap.set(r.shopId, {
        shopId: r.shopId,
        shopName: r.shopName,
        shopBadge: r.shopBadge,
        shopWardId: r.shopWardId,
        shopDistrictId: r.shopDistrictId,
        shippingFeeWard: r.shippingFeeWard,
        shippingFeeDistrict: r.shippingFeeDistrict,
        items: [],
      });
    }
    groupMap.get(r.shopId)!.items.push({
      id: r.itemId,
      productId: r.productId,
      variantId: r.variantId,
      productName: r.productName,
      variantName: r.variantName,
      imageUrl: parseFirstImage(r.productImages),
      unitPrice,
      stock: r.variantId ? r.variantStock ?? 0 : r.productStock,
      quantity: r.quantity,
    });
  }

  const now = Date.now();
  const activeVouchers = await db
    .select()
    .from(vouchers)
    .where(eq(vouchers.isActive, 1));

  const validVouchers = activeVouchers.filter((v) => v.startsAt <= now && v.endsAt >= now);

  return c.json({
    groups: Array.from(groupMap.values()),
    totalItems: rows.reduce((sum, r) => sum + r.quantity, 0),
    vouchers: validVouchers,
  });
});

cart.post('/items', async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json<{ productId?: number; variantId?: number | null; quantity?: number }>();
  const productId = Number(body.productId);
  const variantId = body.variantId ? Number(body.variantId) : null;
  const quantity = Math.max(1, Number(body.quantity || 1));

  if (!productId) return c.json({ error: 'Thiếu mã sản phẩm' }, 400);

  const db = getDb(c.env.DB);
  const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!prod || !prod.isActive) return c.json({ error: 'Sản phẩm không tồn tại hoặc đã ngừng bán' }, 404);

  const userCart = await getOrCreateCart(db, user.id);

  const existingCondition = variantId
    ? and(
        eq(cartItems.cartId, userCart.id),
        eq(cartItems.productId, productId),
        eq(cartItems.variantId, variantId)
      )
    : and(
        eq(cartItems.cartId, userCart.id),
        eq(cartItems.productId, productId),
        isNull(cartItems.variantId)
      );

  const [existing] = await db.select().from(cartItems).where(existingCondition).limit(1);

  if (existing) {
    await db
      .update(cartItems)
      .set({ quantity: existing.quantity + quantity })
      .where(eq(cartItems.id, existing.id));
  } else {
    await db.insert(cartItems).values({
      cartId: userCart.id,
      productId,
      variantId,
      shopId: prod.shopId,
      quantity,
      createdAt: Date.now(),
    });
  }

  await db.update(carts).set({ updatedAt: Date.now() }).where(eq(carts.id, userCart.id));
  return c.json({ ok: true });
});

cart.patch('/items/:id', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const { quantity } = await c.req.json<{ quantity: number }>();
  const db = getDb(c.env.DB);
  const userCart = await getOrCreateCart(db, user.id);

  if (quantity <= 0) {
    await db
      .delete(cartItems)
      .where(and(eq(cartItems.id, id), eq(cartItems.cartId, userCart.id)));
  } else {
    await db
      .update(cartItems)
      .set({ quantity })
      .where(and(eq(cartItems.id, id), eq(cartItems.cartId, userCart.id)));
  }
  return c.json({ ok: true });
});

cart.delete('/items/:id', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  const userCart = await getOrCreateCart(db, user.id);

  await db
    .delete(cartItems)
    .where(and(eq(cartItems.id, id), eq(cartItems.cartId, userCart.id)));
  return c.json({ ok: true });
});

export default cart;
