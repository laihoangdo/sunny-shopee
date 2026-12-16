import { Hono } from 'hono';
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { AppEnv } from '../types';
import {
  cartItems,
  carts,
  coinTransactions,
  debtRecords,
  districts,
  getDb,
  orderItems,
  orders,
  products,
  provinces,
  shopLoyalty,
  shops,
  subscriptionPlans,
  userAddresses,
  users,
  vouchers,
  wards,
} from '../db';
import { requireAuth } from './middleware';
import { hashPassword, verifyPassword } from '../lib/crypto';
import { buildVietQrUrl, slugify } from '../lib/seo';
import { rewardCompletedOrder } from '../lib/revenueShare';

const userApi = new Hono<AppEnv>();
userApi.use('*', requireAuth);

// 1. SUMMARY FOR ACCOUNT HUB (Mobile "Tôi" + Desktop Sidebar)
userApi.get('/summary', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const now = Date.now();

  const [[u], userOrders, userDebts, activeVouchers] = await Promise.all([
    db.select().from(users).where(eq(users.id, user.id)).limit(1),
    db.select({ status: orders.status }).from(orders).where(eq(orders.userId, user.id)),
    db
      .select({ amount: debtRecords.amount, status: debtRecords.status })
      .from(debtRecords)
      .where(eq(debtRecords.customerId, user.id)),
    db
      .select({ id: vouchers.id })
      .from(vouchers)
      .where(and(eq(vouchers.isActive, 1), lte(vouchers.startsAt, now), gte(vouchers.endsAt, now))),
  ]);

  const counts = {
    pending: userOrders.filter((o) => o.status === 'PENDING').length,
    preparing: userOrders.filter((o) => o.status === 'PREPARING' || o.status === 'WAITING_DRIVER')
      .length,
    shipping: userOrders.filter((o) => o.status === 'SHIPPING').length,
    completed: userOrders.filter((o) => o.status === 'COMPLETED').length,
  };

  const unpaidDebtTotal = userDebts
    .filter((d) => d.status === 'UNPAID')
    .reduce((s, d) => s + d.amount, 0);

  return c.json({
    profile: u
      ? {
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          phone: u.phone,
          avatarUrl: u.avatarUrl,
          gender: u.gender,
          birthday: u.birthday,
          role: u.role,
          driverStatus: u.driverStatus,
          provinceId: u.provinceId,
          districtId: u.districtId,
          wardId: u.wardId,
          addressDetail: u.addressDetail,
          latitude: u.latitude,
          longitude: u.longitude,
          loyaltyPoints: u.loyaltyPoints,
          checkinStreak: u.checkinStreak,
          authProvider: u.authProvider,
          googleId: u.googleId,
          facebookId: u.facebookId,
          emailVerified: u.emailVerified,
          hasPassword: Boolean(u.passwordHash && u.passwordHash.trim()),
          has_password: Boolean(u.passwordHash && u.passwordHash.trim()),
        }
      : null,
    orderCounts: counts,
    voucherCount: activeVouchers.length,
    unpaidDebtTotal,
  });
});

// 2. PROFILE GET & UPDATE
userApi.get('/profile', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const [u] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
  if (!u) return c.json({ error: 'Không tìm thấy tài khoản' }, 404);
  return c.json({
    profile: {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      phone: u.phone,
      avatarUrl: u.avatarUrl,
      gender: u.gender || 'OTHER',
      birthday: u.birthday || '',
      role: u.role,
      provinceId: u.provinceId,
      districtId: u.districtId,
      wardId: u.wardId,
      addressDetail: u.addressDetail,
      latitude: u.latitude,
      longitude: u.longitude,
      loyaltyPoints: u.loyaltyPoints,
      authProvider: u.authProvider,
      googleId: u.googleId,
      facebookId: u.facebookId,
      emailVerified: u.emailVerified,
      hasPassword: Boolean(u.passwordHash && u.passwordHash.trim()),
      has_password: Boolean(u.passwordHash && u.passwordHash.trim()),
    },
  });
});

userApi.put('/profile', async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json<{
    fullName?: string;
    phone?: string;
    gender?: string;
    birthday?: string;
    avatarUrl?: string;
    provinceId?: number;
    districtId?: number;
    wardId?: number;
    addressDetail?: string;
    latitude?: number;
    longitude?: number;
  }>();

  const db = getDb(c.env.DB);
  await db
    .update(users)
    .set({
      ...(body.fullName?.trim() ? { fullName: body.fullName.trim() } : {}),
      ...(body.phone !== undefined ? { phone: body.phone.trim() } : {}),
      ...(body.gender !== undefined ? { gender: body.gender } : {}),
      ...(body.birthday !== undefined ? { birthday: body.birthday } : {}),
      ...(body.avatarUrl !== undefined ? { avatarUrl: body.avatarUrl } : {}),
      ...(body.provinceId ? { provinceId: Number(body.provinceId) } : {}),
      ...(body.districtId ? { districtId: Number(body.districtId) } : {}),
      ...(body.wardId ? { wardId: Number(body.wardId) } : {}),
      ...(body.addressDetail !== undefined ? { addressDetail: body.addressDetail } : {}),
      ...(body.latitude !== undefined ? { latitude: Number(body.latitude) } : {}),
      ...(body.longitude !== undefined ? { longitude: Number(body.longitude) } : {}),
    })
    .where(eq(users.id, user.id));

  return c.json({ ok: true });
});

userApi.post('/change-password', async (c) => {
  const user = c.get('user')!;
  const { currentPassword, newPassword } = await c.req.json<{
    currentPassword?: string;
    newPassword: string;
  }>();
  if (!newPassword || newPassword.length < 6) {
    return c.json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự' }, 400);
  }

  const db = getDb(c.env.DB);
  const [u] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
  if (!u) return c.json({ error: 'Không tìm thấy tài khoản' }, 404);

  // Social accounts without an existing password can create one without currentPassword
  const hasExistingPassword = Boolean(u.passwordHash && u.passwordHash.trim());
  if (hasExistingPassword) {
    if (!currentPassword) {
      return c.json({ error: 'Vui lòng nhập mật khẩu hiện tại' }, 400);
    }
    const valid = await verifyPassword(currentPassword, u.passwordHash!);
    if (!valid) return c.json({ error: 'Mật khẩu hiện tại không chính xác' }, 400);
  }

  const newHash = await hashPassword(newPassword);
  await db.update(users).set({ passwordHash: newHash }).where(eq(users.id, user.id));
  return c.json({ ok: true, createdFirstPassword: !hasExistingPassword });
});

// 3. ADDRESS BOOK (SỔ ĐỊA CHỈ NHẬN HÀNG 3 CẤP + GPS)
userApi.get('/addresses', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const rows = await db
    .select({
      addr: userAddresses,
      provinceName: provinces.name,
      districtName: districts.name,
      wardName: wards.name,
    })
    .from(userAddresses)
    .innerJoin(provinces, eq(userAddresses.provinceId, provinces.id))
    .innerJoin(districts, eq(userAddresses.districtId, districts.id))
    .innerJoin(wards, eq(userAddresses.wardId, wards.id))
    .where(eq(userAddresses.userId, user.id))
    .orderBy(desc(userAddresses.isDefault), desc(userAddresses.id));

  return c.json({
    addresses: rows.map((r) => ({
      ...r.addr,
      provinceName: r.provinceName,
      districtName: r.districtName,
      wardName: r.wardName,
      fullAddress: `${r.addr.streetDetail}, ${r.wardName}, ${r.districtName}, ${r.provinceName}`,
    })),
  });
});

userApi.post('/addresses', async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json<{
    recipientName: string;
    phone: string;
    provinceId: number;
    districtId: number;
    wardId: number;
    streetDetail: string;
    latitude?: number | null;
    longitude?: number | null;
    isDefault?: boolean;
    label?: 'NHA_RIENG' | 'CO_QUAN';
  }>();

  if (!body.recipientName?.trim() || !body.phone?.trim() || !body.streetDetail?.trim()) {
    return c.json({ error: 'Vui lòng điền đầy đủ họ tên, SĐT và địa chỉ chi tiết' }, 400);
  }

  const db = getDb(c.env.DB);
  if (body.isDefault) {
    await db
      .update(userAddresses)
      .set({ isDefault: 0 })
      .where(eq(userAddresses.userId, user.id));
  }

  const [created] = await db
    .insert(userAddresses)
    .values({
      userId: user.id,
      recipientName: body.recipientName.trim(),
      phone: body.phone.trim(),
      provinceId: Number(body.provinceId || 1),
      districtId: Number(body.districtId || 1),
      wardId: Number(body.wardId || 1),
      streetDetail: body.streetDetail.trim(),
      latitude: body.latitude ? Number(body.latitude) : null,
      longitude: body.longitude ? Number(body.longitude) : null,
      isDefault: body.isDefault ? 1 : 0,
      label: body.label === 'CO_QUAN' ? 'CO_QUAN' : 'NHA_RIENG',
      createdAt: Date.now(),
    })
    .returning();

  return c.json({ address: created }, 201);
});

userApi.put('/addresses/:id', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const body = await c.req.json<{
    recipientName?: string;
    phone?: string;
    provinceId?: number;
    districtId?: number;
    wardId?: number;
    streetDetail?: string;
    latitude?: number | null;
    longitude?: number | null;
    isDefault?: boolean;
    label?: 'NHA_RIENG' | 'CO_QUAN';
  }>();

  const db = getDb(c.env.DB);
  if (body.isDefault) {
    await db
      .update(userAddresses)
      .set({ isDefault: 0 })
      .where(eq(userAddresses.userId, user.id));
  }

  await db
    .update(userAddresses)
    .set({
      ...(body.recipientName ? { recipientName: body.recipientName.trim() } : {}),
      ...(body.phone ? { phone: body.phone.trim() } : {}),
      ...(body.provinceId ? { provinceId: Number(body.provinceId) } : {}),
      ...(body.districtId ? { districtId: Number(body.districtId) } : {}),
      ...(body.wardId ? { wardId: Number(body.wardId) } : {}),
      ...(body.streetDetail ? { streetDetail: body.streetDetail.trim() } : {}),
      ...(body.latitude !== undefined ? { latitude: body.latitude } : {}),
      ...(body.longitude !== undefined ? { longitude: body.longitude } : {}),
      ...(body.isDefault !== undefined ? { isDefault: body.isDefault ? 1 : 0 } : {}),
      ...(body.label ? { label: body.label } : {}),
    })
    .where(and(eq(userAddresses.id, id), eq(userAddresses.userId, user.id)));

  return c.json({ ok: true });
});

userApi.delete('/addresses/:id', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db
    .delete(userAddresses)
    .where(and(eq(userAddresses.id, id), eq(userAddresses.userId, user.id)));
  return c.json({ ok: true });
});

// 4. USER ORDERS (FILTER + CANCEL WITH STOCK/XU REFUND + CONFIRM RECEIVED + REORDER)
userApi.get('/orders', async (c) => {
  const user = c.get('user')!;
  const status = c.req.query('status') || 'ALL';
  const db = getDb(c.env.DB);

  const filters = [eq(orders.userId, user.id)];
  if (status !== 'ALL') {
    filters.push(eq(orders.status, status as any));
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

  const items = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderRows.map((o) => o.order.id)));

  const itemsMap = new Map<number, typeof items>();
  for (const it of items) {
    const arr = itemsMap.get(it.orderId) || [];
    arr.push(it);
    itemsMap.set(it.orderId, arr);
  }

  return c.json({
    orders: orderRows.map((o) => ({
      ...o.order,
      shopName: o.shopName,
      shopPhone: o.shopPhone,
      shopLat: o.shopLat,
      shopLng: o.shopLng,
      fullAddress: `${o.order.addressDetail}, ${o.wardName}, ${o.districtName}, ${o.provinceName}`,
      items: itemsMap.get(o.order.id) || [],
    })),
  });
});

userApi.post('/orders/:id/cancel', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const { reason } = await c.req.json<{ reason?: string }>().catch(() => ({ reason: '' }));
  const db = getDb(c.env.DB);

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
    .limit(1);
  if (!order) return c.json({ error: 'Không tìm thấy đơn hàng' }, 404);
  if (order.status !== 'PENDING') {
    return c.json({ error: 'Chỉ có thể hủy đơn khi đang Chờ xác nhận' }, 400);
  }

  const now = Date.now();
  await db
    .update(orders)
    .set({
      status: 'CANCELLED',
      note: reason ? `${order.note ? `${order.note} | ` : ''}Hủy: ${reason}` : order.note,
      updatedAt: now,
    })
    .where(eq(orders.id, id));

  // Restore product stock
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
  for (const it of items) {
    await db
      .update(products)
      .set({ stock: sql`${products.stock} + ${it.quantity}` })
      .where(eq(products.id, it.productId));
  }

  // Refund loyalty points if used
  if (order.loyaltyPointsUsed > 0) {
    await db
      .update(users)
      .set({ loyaltyPoints: sql`${users.loyaltyPoints} + ${order.loyaltyPointsUsed}` })
      .where(eq(users.id, user.id));
    await db.insert(coinTransactions).values({
      userId: user.id,
      amount: order.loyaltyPointsUsed,
      type: 'REFUND',
      description: `Hoàn Xu từ đơn hủy #${order.orderCode}`,
      createdAt: now,
    });
  }

  return c.json({ ok: true });
});

userApi.post('/orders/:id/confirm-received', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
    .limit(1);
  if (!order) return c.json({ error: 'Không tìm thấy đơn hàng' }, 404);
  if (!['SHIPPING', 'PREPARING', 'WAITING_DRIVER'].includes(order.status)) {
    return c.json({ error: 'Đơn hàng không ở trạng thái có thể xác nhận đã nhận' }, 400);
  }

  const now = Date.now();
  await db
    .update(orders)
    .set({ status: 'COMPLETED', paymentStatus: 'PAID', updatedAt: now })
    .where(eq(orders.id, id));

  // Grant +500 Xu & +10 permanent SEO score for shop products
  await rewardCompletedOrder(db, id);
  await db.insert(coinTransactions).values({
    userId: user.id,
    amount: 500,
    type: 'ORDER_REWARD',
    description: `Thưởng xác nhận nhận hàng đơn #${order.orderCode}`,
    createdAt: now,
  });

  return c.json({ ok: true, rewardedXu: 500 });
});

userApi.post('/orders/:id/reorder', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
    .limit(1);
  if (!order) return c.json({ error: 'Không tìm thấy đơn hàng' }, 404);

  let [userCart] = await db.select().from(carts).where(eq(carts.userId, user.id)).limit(1);
  if (!userCart) {
    [userCart] = await db
      .insert(carts)
      .values({ userId: user.id, updatedAt: Date.now() })
      .returning();
  }

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
  const now = Date.now();
  for (const it of items) {
    await db.insert(cartItems).values({
      cartId: userCart.id,
      productId: it.productId,
      variantId: it.variantId,
      shopId: order.shopId,
      quantity: it.quantity,
      createdAt: now,
    });
  }

  return c.json({ ok: true, addedCount: items.length });
});

// 5. COINS & VOUCHERS
userApi.get('/coins', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const [[u], history] = await Promise.all([
    db.select().from(users).where(eq(users.id, user.id)).limit(1),
    db
      .select()
      .from(coinTransactions)
      .where(eq(coinTransactions.userId, user.id))
      .orderBy(desc(coinTransactions.createdAt))
      .limit(50),
  ]);

  return c.json({
    loyaltyPoints: u?.loyaltyPoints || 0,
    checkinStreak: u?.checkinStreak || 0,
    lastCheckinAt: u?.lastCheckinAt || null,
    history,
  });
});

userApi.get('/vouchers', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const now = Date.now();

  const [allVouchers, loyalties] = await Promise.all([
    db
      .select({ v: vouchers, shopName: shops.name })
      .from(vouchers)
      .leftJoin(shops, eq(vouchers.shopId, shops.id))
      .where(and(eq(vouchers.isActive, 1), lte(vouchers.startsAt, now), gte(vouchers.endsAt, now))),
    db
      .select({ loyalty: shopLoyalty, shopName: shops.name })
      .from(shopLoyalty)
      .innerJoin(shops, eq(shopLoyalty.shopId, shops.id))
      .where(eq(shopLoyalty.userId, user.id)),
  ]);

  return c.json({
    vouchers: allVouchers.map((r) => ({ ...r.v, shopName: r.shopName || 'Toàn Sàn Chợ Xã' })),
    shopLoyalties: loyalties.map((l) => ({ ...l.loyalty, shopName: l.shopName })),
  });
});

// 6. USER CREDIT BOOK (SỔ GHI NỢ TẠP HÓA CỦA TÔI)
userApi.get('/debts', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);

  const rows = await db
    .select({
      debt: debtRecords,
      shopName: shops.name,
      shopPhone: shops.phone,
      bankId: shops.bankId,
      bankAccount: shops.bankAccount,
      bankAccountName: shops.bankAccountName,
    })
    .from(debtRecords)
    .innerJoin(shops, eq(debtRecords.shopId, shops.id))
    .where(eq(debtRecords.customerId, user.id))
    .orderBy(desc(debtRecords.createdAt));

  const totalUnpaid = rows
    .filter((r) => r.debt.status === 'UNPAID')
    .reduce((s, r) => s + r.debt.amount, 0);

  return c.json({
    totalUnpaid,
    debts: rows.map((r) => ({
      ...r.debt,
      shopName: r.shopName,
      shopPhone: r.shopPhone,
    })),
  });
});

userApi.post('/debts/:id/pay-qr', async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);

  const [row] = await db
    .select({ debt: debtRecords, shop: shops })
    .from(debtRecords)
    .innerJoin(shops, eq(debtRecords.shopId, shops.id))
    .where(and(eq(debtRecords.id, id), eq(debtRecords.customerId, user.id)))
    .limit(1);

  if (!row) return c.json({ error: 'Không tìm thấy khoản ghi nợ' }, 404);

  const addInfo = `TRANO_${row.shop.id}_${row.debt.id}`;
  const vietQrUrl = buildVietQrUrl({
    bankId: row.shop.bankId || c.env.ADMIN_BANK_ID || 'MB',
    accountNo: row.shop.bankAccount || c.env.ADMIN_BANK_ACCOUNT || '0988886666',
    accountName: row.shop.bankAccountName || row.shop.name,
    amount: row.debt.amount,
    addInfo,
  });

  await db
    .update(debtRecords)
    .set({ note: `${row.debt.note || ''} [Khách đã tạo QR trả nợ]`.trim() })
    .where(eq(debtRecords.id, id));

  return c.json({
    vietQrUrl,
    transferContent: addInfo,
    amount: row.debt.amount,
    shopName: row.shop.name,
  });
});

// 7. ROLE UPGRADE CTA (ĐĂNG KÝ MỞ ĐẠI LÝ / SHIPPER XÃ NGAY TẠI /account)
userApi.post('/upgrade-role', async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json<{
    targetRole: 'VENDOR' | 'DRIVER';
    shopName?: string;
    phone?: string;
    provinceId?: number;
    districtId?: number;
    wardId?: number;
    addressDetail?: string;
    latitude?: number;
    longitude?: number;
  }>();

  const db = getDb(c.env.DB);
  const now = Date.now();

  if (body.targetRole === 'DRIVER') {
    await db
      .update(users)
      .set({
        role: 'DRIVER',
        driverStatus: 'PENDING',
        phone: body.phone?.trim() || user.phone,
        provinceId: body.provinceId || user.provinceId || 1,
        districtId: body.districtId || user.districtId || 1,
        wardId: body.wardId || user.wardId || 1,
      })
      .where(eq(users.id, user.id));
    return c.json({
      ok: true,
      message: 'Đã gửi yêu cầu đăng ký Shipper Xã! Admin sẽ duyệt kích hoạt trong ít phút.',
    });
  }

  // Register as VENDOR
  if (!body.shopName?.trim()) {
    return c.json({ error: 'Vui lòng nhập tên cửa hàng tạp hóa' }, 400);
  }
  const [existingShop] = await db
    .select({ id: shops.id })
    .from(shops)
    .where(eq(shops.ownerId, user.id))
    .limit(1);
  if (existingShop) {
    return c.json({ error: 'Tài khoản của bạn đã có cửa hàng rồi!' }, 400);
  }

  const [freePlan] = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.code, 'FREE'))
    .limit(1);

  await db.update(users).set({ role: 'VENDOR' }).where(eq(users.id, user.id));
  await db.insert(shops).values({
    ownerId: user.id,
    name: body.shopName.trim(),
    slug: `${slugify(body.shopName)}-${user.id}`,
    phone: body.phone?.trim() || user.phone || '0900000000',
    provinceId: Number(body.provinceId || user.provinceId || 1),
    districtId: Number(body.districtId || user.districtId || 1),
    wardId: Number(body.wardId || user.wardId || 1),
    addressDetail: body.addressDetail?.trim() || 'Trung tâm Xã',
    latitude: body.latitude || 21.1408,
    longitude: body.longitude || 105.8475,
    planId: freePlan?.id || 1,
    maxProducts: freePlan?.maxProducts || 10,
    kycStatus: 'PENDING',
    createdAt: now,
  });

  return c.json({
    ok: true,
    message: 'Đã gửi hồ sơ mở Đại lý Tạp hóa! Chờ Admin/Trưởng Trạm duyệt KYC.',
  });
});

export default userApi;
