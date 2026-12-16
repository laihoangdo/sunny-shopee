import { Hono } from 'hono';
import { and, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import type { AppEnv } from '../types';
import {
  coinTransactions,
  communityPosts,
  conversations,
  debtRecords,
  getDb,
  groupBuyParticipants,
  groupBuys,
  keywordBids,
  masterCatalog,
  messages,
  notifications,
  orderItems,
  orders,
  products,
  shopCreditCustomers,
  shopLoyalty,
  shops,
  shopStaffs,
  users,
  wards,
  wholesaleOrders,
  wholesaleProducts,
} from '../db';
import { requireAuth, requireRole } from './middleware';
import {
  atomicDeductBroadcastCredit,
  checkStaffQuotaResponse,
  ensureFreshShopPlan,
} from './middlewares/planGuard';
import { hashPassword } from '../lib/crypto';
import { buildVietQrUrl } from '../lib/seo';
import { invalidateWardCache } from '../lib/cache';

const v2 = new Hono<AppEnv>();

// =========================================================================
// 1. NOTIFICATIONS & LOCAL BROADCAST (THÔNG BÁO ĐẨY TOÀN XÃ)
// =========================================================================
v2.get('/notifications', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(30);
  const unreadCount = rows.filter((n) => n.isRead === 0).length;
  return c.json({ notifications: rows, unreadCount });
});

v2.post('/notifications/read-all', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  await db
    .update(notifications)
    .set({ isRead: 1 })
    .where(eq(notifications.userId, user.id));
  return c.json({ ok: true });
});

// Lightweight Global Unread Summary for 4-second Polling (D1 Free Tier Optimized)
v2.get('/notifications/unread-summary', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);

  // 1. Unread system notifications count
  const [sysRow] = await db
    .select({ cnt: sql<number>`COUNT(*)` })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, 0)));
  const unreadSystemCount = Number(sysRow?.cnt || 0);

  // 2. Atomic unread chat count + top unread conversation
  let unreadChatCount = 0;
  let topUnreadConv: { id: number; type: string; shopName: string; buyerName: string | null } | null = null;

  if (user.role === 'ADMIN') {
    const [sumRow] = await db
      .select({ total: sql<number>`COALESCE(SUM(${conversations.adminUnreadCount}), 0)` })
      .from(conversations)
      .where(eq(conversations.type, 'VENDOR_ADMIN'));
    unreadChatCount = Number(sumRow?.total || 0);

    if (unreadChatCount > 0) {
      const [conv] = await db
        .select({
          id: conversations.id,
          type: conversations.type,
          shopName: shops.name,
          buyerName: users.fullName,
        })
        .from(conversations)
        .innerJoin(shops, eq(conversations.shopId, shops.id))
        .leftJoin(users, eq(conversations.userId, users.id))
        .where(and(eq(conversations.type, 'VENDOR_ADMIN'), gt(conversations.adminUnreadCount, 0)))
        .orderBy(desc(conversations.lastMessageAt))
        .limit(1);
      topUnreadConv = conv || null;
    }
  } else if ((user.role === 'VENDOR' || user.role === 'STAFF') && user.shopId) {
    const convFilter =
      user.role === 'STAFF'
        ? and(eq(conversations.shopId, user.shopId), eq(conversations.type, 'USER_VENDOR'))
        : eq(conversations.shopId, user.shopId);

    const [sumRow] = await db
      .select({ total: sql<number>`COALESCE(SUM(${conversations.vendorUnreadCount}), 0)` })
      .from(conversations)
      .where(convFilter);
    unreadChatCount = Number(sumRow?.total || 0);

    if (unreadChatCount > 0) {
      const [conv] = await db
        .select({
          id: conversations.id,
          type: conversations.type,
          shopName: shops.name,
          buyerName: users.fullName,
        })
        .from(conversations)
        .innerJoin(shops, eq(conversations.shopId, shops.id))
        .leftJoin(users, eq(conversations.userId, users.id))
        .where(and(convFilter, gt(conversations.vendorUnreadCount, 0)))
        .orderBy(desc(conversations.lastMessageAt))
        .limit(1);
      topUnreadConv = conv || null;
    }
  } else {
    // USER, DRIVER, SUB_ADMIN
    const [sumRow] = await db
      .select({ total: sql<number>`COALESCE(SUM(${conversations.userUnreadCount}), 0)` })
      .from(conversations)
      .where(and(eq(conversations.type, 'USER_VENDOR'), eq(conversations.userId, user.id)));
    unreadChatCount = Number(sumRow?.total || 0);

    if (unreadChatCount > 0) {
      const [conv] = await db
        .select({
          id: conversations.id,
          type: conversations.type,
          shopName: shops.name,
          buyerName: users.fullName,
        })
        .from(conversations)
        .innerJoin(shops, eq(conversations.shopId, shops.id))
        .leftJoin(users, eq(conversations.userId, users.id))
        .where(
          and(
            eq(conversations.type, 'USER_VENDOR'),
            eq(conversations.userId, user.id),
            gt(conversations.userUnreadCount, 0)
          )
        )
        .orderBy(desc(conversations.lastMessageAt))
        .limit(1);
      topUnreadConv = conv || null;
    }
  }

  let latestMessage: {
    id: number;
    sender_name: string;
    content: string;
    conversation_id: number;
    created_at: number;
  } | null = null;

  if (topUnreadConv) {
    const [msg] = await db
      .select({
        id: messages.id,
        content: messages.content,
        messageType: messages.messageType,
        createdAt: messages.createdAt,
        senderRole: messages.senderRole,
        senderName: users.fullName,
      })
      .from(messages)
      .leftJoin(users, eq(messages.senderId, users.id))
      .where(eq(messages.conversationId, topUnreadConv.id))
      .orderBy(desc(messages.id))
      .limit(1);

    if (msg) {
      const displaySender =
        msg.senderRole === 'ADMIN'
          ? 'Hỗ trợ Admin Chợ Xã'
          : msg.senderRole === 'VENDOR' || msg.senderRole === 'STAFF'
            ? topUnreadConv.shopName
            : msg.senderName || topUnreadConv.buyerName || 'Khách hàng';

      const displayContent =
        msg.content?.trim() ||
        (msg.messageType === 'IMAGE'
          ? '[Đã gửi hình ảnh]'
          : msg.messageType === 'VOICE'
            ? '[Đã gửi tin nhắn thoại]'
            : msg.messageType === 'DRAFT_ORDER'
              ? '[Đã gửi đơn hàng nháp]'
              : '[Tin nhắn mới]');

      latestMessage = {
        id: msg.id,
        sender_name: displaySender,
        content: displayContent.slice(0, 120),
        conversation_id: topUnreadConv.id,
        created_at: msg.createdAt,
      };
    }
  }

  return c.json({
    unread_chat_count: unreadChatCount,
    unread_system_count: unreadSystemCount,
    latest_message: latestMessage,
  });
});

v2.post('/seller/broadcast', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const planState = await ensureFreshShopPlan(db, user.shopId);
  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { shop } = planState;

  if (shop.broadcastCredits < 1) {
    const msg =
      shop.packageTier === 0
        ? 'Gói Cơ bản (Free) có 0 lượt Thông báo đẩy toàn Xã. Vui lòng nâng cấp Gói Pro/VIP hoặc mua thêm lượt Broadcast!'
        : 'Bạn đã hết lượt Thông báo đẩy toàn Xã. Vui lòng mua thêm gói Broadcast!';
    return c.json({ code: 'BROADCAST_QUOTA_EXCEEDED', message: msg, error: msg }, 403);
  }

  const body = await c.req.json<{
    title: string;
    body: string;
    imageUrl?: string;
    linkUrl?: string;
    scope?: 'WARD' | 'DISTRICT';
  }>();
  if (!body.title?.trim() || !body.body?.trim()) {
    return c.json({ error: 'Vui lòng nhập tiêu đề và nội dung thông báo' }, 400);
  }

  const deduct = await atomicDeductBroadcastCredit(db, shop.id);
  if (!deduct.ok) {
    const msg = 'Bạn đã hết lượt Thông báo đẩy toàn Xã. Vui lòng nâng cấp gói hoặc mua thêm!';
    return c.json({ code: 'BROADCAST_QUOTA_EXCEEDED', message: msg, error: msg }, 403);
  }

  const targetUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(
      body.scope === 'DISTRICT'
        ? eq(users.districtId, shop.districtId)
        : eq(users.wardId, shop.wardId)
    );

  const now = Date.now();
  for (const target of targetUsers) {
    await db.insert(notifications).values({
      userId: target.id,
      shopId: shop.id,
      type: 'BROADCAST',
      title: body.title.trim(),
      body: body.body.trim(),
      imageUrl: body.imageUrl || null,
      linkUrl: body.linkUrl || `/shop/${shop.id}`,
      isRead: 0,
      createdAt: now,
    });
  }

  return c.json({
    ok: true,
    sentCount: targetUsers.length,
    remainingBroadcastCredits: deduct.remaining,
  });
});

// =========================================================================
// 2. LOCAL KEYWORD ADS (ĐẤU GIÁ TỪ KHÓA ĐỊA PHƯƠNG)
// =========================================================================
v2.get('/seller/keyword-bids', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  if (!user.shopId) return c.json({ bids: [], walletBalance: 0 });
  const [shop] = await db.select().from(shops).where(eq(shops.id, user.shopId)).limit(1);
  const now = Date.now();
  const bids = await db
    .select({
      bid: keywordBids,
      shopName: shops.name,
      wardName: wards.name,
    })
    .from(keywordBids)
    .innerJoin(shops, eq(keywordBids.shopId, shops.id))
    .innerJoin(wards, eq(keywordBids.wardId, wards.id))
    .where(and(eq(keywordBids.wardId, shop?.wardId || 1), gt(keywordBids.expiresAt, now)))
    .orderBy(desc(keywordBids.bidAmount));

  return c.json({
    walletBalance: shop?.walletBalance || 0,
    bids: bids.map((b) => ({ ...b.bid, shopName: b.shopName, wardName: b.wardName })),
  });
});

v2.post('/seller/keyword-bids', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const [shop] = await db.select().from(shops).where(eq(shops.id, user.shopId)).limit(1);
  if (!shop) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);

  const { keyword, bidAmount, days } = await c.req.json<{
    keyword: string;
    bidAmount: number;
    days?: number;
  }>();

  const kw = keyword?.trim().toLowerCase();
  const amount = Math.max(10000, Number(bidAmount || 0));
  if (!kw) return c.json({ error: 'Vui lòng nhập từ khóa đấu giá' }, 400);
  if (shop.walletBalance < amount) {
    return c.json({ error: `Số dư ví không đủ (${shop.walletBalance.toLocaleString('vi-VN')}đ)` }, 400);
  }

  const now = Date.now();
  const expiresAt = now + (days || 7) * 24 * 3600 * 1000;

  await db
    .update(shops)
    .set({ walletBalance: shop.walletBalance - amount })
    .where(eq(shops.id, shop.id));

  const [created] = await db
    .insert(keywordBids)
    .values({
      keyword: kw,
      shopId: shop.id,
      wardId: shop.wardId,
      bidAmount: amount,
      expiresAt,
      createdAt: now,
    })
    .returning();

  await invalidateWardCache(c.env.CACHE_KV, shop.provinceId, shop.districtId, shop.wardId);
  return c.json({ bid: created, walletBalance: shop.walletBalance - amount }, 201);
});

// =========================================================================
// 3. B2B WHOLESALE MARKETPLACE (CHỢ SỈ B2B: TỔNG KHO -> TẠP HÓA)
// =========================================================================
v2.get('/b2b/products', requireRole('VENDOR', 'ADMIN'), async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db
    .select()
    .from(wholesaleProducts)
    .where(eq(wholesaleProducts.isActive, 1))
    .orderBy(desc(wholesaleProducts.id));
  return c.json({ products: rows });
});

v2.post('/b2b/products', requireRole('ADMIN'), async (c) => {
  const body = await c.req.json<{
    supplierName: string;
    name: string;
    unitLabel?: string;
    minQty?: number;
    wholesalePrice: number;
    retailSuggestedPrice: number;
    commissionRate?: number;
    stock?: number;
    imageUrl?: string;
    description?: string;
  }>();
  const db = getDb(c.env.DB);
  const [created] = await db
    .insert(wholesaleProducts)
    .values({
      supplierName: body.supplierName.trim(),
      name: body.name.trim(),
      unitLabel: body.unitLabel || 'Thùng',
      minQty: Number(body.minQty || 5),
      wholesalePrice: Number(body.wholesalePrice),
      retailSuggestedPrice: Number(body.retailSuggestedPrice || body.wholesalePrice * 1.2),
      commissionRate: Number(body.commissionRate || 0.03),
      stock: Number(body.stock || 100),
      imageUrl: body.imageUrl || 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80',
      description: body.description || '',
      isActive: 1,
      createdAt: Date.now(),
    })
    .returning();
  return c.json({ product: created }, 201);
});

v2.get('/b2b/orders', requireRole('VENDOR', 'ADMIN'), async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const rows =
    user.role === 'ADMIN'
      ? await db
          .select({ order: wholesaleOrders, shopName: shops.name })
          .from(wholesaleOrders)
          .innerJoin(shops, eq(wholesaleOrders.shopId, shops.id))
          .orderBy(desc(wholesaleOrders.createdAt))
      : await db
          .select({ order: wholesaleOrders, shopName: shops.name })
          .from(wholesaleOrders)
          .innerJoin(shops, eq(wholesaleOrders.shopId, shops.id))
          .where(eq(wholesaleOrders.shopId, user.shopId || 0))
          .orderBy(desc(wholesaleOrders.createdAt));

  return c.json({
    orders: rows.map((r) => ({ ...r.order, shopName: r.shopName })),
    totalCommission: rows
      .filter((r) => r.order.status !== 'CANCELLED')
      .reduce((s, r) => s + r.order.commissionAmount, 0),
  });
});

v2.post('/b2b/orders', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { wholesaleProductId, quantity, note } = await c.req.json<{
    wholesaleProductId: number;
    quantity: number;
    note?: string;
  }>();

  const db = getDb(c.env.DB);
  const [wp] = await db
    .select()
    .from(wholesaleProducts)
    .where(eq(wholesaleProducts.id, Number(wholesaleProductId)))
    .limit(1);
  if (!wp) return c.json({ error: 'Không tìm thấy lô hàng sỉ' }, 404);
  if (quantity < wp.minQty) {
    return c.json({ error: `Số lượng nhập tối thiểu là ${wp.minQty} ${wp.unitLabel}` }, 400);
  }

  const totalAmount = wp.wholesalePrice * quantity;
  const commissionAmount = Math.round(totalAmount * wp.commissionRate);
  const orderCode = `B2B${Date.now().toString().slice(-7)}`;

  const [created] = await db
    .insert(wholesaleOrders)
    .values({
      orderCode,
      shopId: user.shopId,
      wholesaleProductId: wp.id,
      productName: wp.name,
      quantity,
      unitPrice: wp.wholesalePrice,
      totalAmount,
      commissionAmount,
      status: 'PENDING',
      note: note || '',
      createdAt: Date.now(),
    })
    .returning();

  return c.json({ order: created }, 201);
});

v2.patch('/b2b/orders/:id/status', requireRole('ADMIN'), async (c) => {
  const id = Number(c.req.param('id'));
  const { status } = await c.req.json<{ status: 'CONFIRMED' | 'DELIVERED' | 'CANCELLED' }>();
  const db = getDb(c.env.DB);
  await db.update(wholesaleOrders).set({ status }).where(eq(wholesaleOrders.id, id));
  return c.json({ ok: true });
});

// =========================================================================
// 4. MULTI-STAFF ACCOUNTS (TÀI KHOẢN NHÂN VIÊN / THU NGÂN PHỤ)
// =========================================================================
v2.get('/seller/staffs', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ staffs: [], maxStaff: 0 });
  const db = getDb(c.env.DB);
  const planState = await ensureFreshShopPlan(db, user.shopId);
  const rows = await db
    .select({
      id: shopStaffs.id,
      userId: users.id,
      email: users.email,
      fullName: users.fullName,
      phone: users.phone,
      permissionsJson: shopStaffs.permissionsJson,
      createdAt: shopStaffs.createdAt,
    })
    .from(shopStaffs)
    .innerJoin(users, eq(shopStaffs.userId, users.id))
    .where(eq(shopStaffs.shopId, user.shopId));
  return c.json({
    staffs: rows.map((r) => ({ ...r, permissions: JSON.parse(r.permissionsJson || '[]') })),
    maxStaff: planState?.maxStaff ?? 0,
    planName: planState?.plan?.name || 'Gói Cơ bản',
    packageTier: planState?.shop.packageTier ?? 0,
  });
});

v2.post('/seller/staffs', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const db = getDb(c.env.DB);
  const planState = await ensureFreshShopPlan(db, user.shopId);
  if (!planState) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { shop } = planState;

  const staffErr = await checkStaffQuotaResponse(c, db, planState);
  if (staffErr) return staffErr;

  const { email, password, fullName, phone, permissions } = await c.req.json<{
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    permissions?: string[];
  }>();

  const cleanEmail = email?.trim().toLowerCase();
  if (!cleanEmail || !password || !fullName) {
    return c.json({ error: 'Vui lòng nhập đầy đủ email, mật khẩu và họ tên nhân viên' }, 400);
  }

  const [dup] = await db.select({ id: users.id }).from(users).where(eq(users.email, cleanEmail)).limit(1);
  if (dup) return c.json({ error: 'Email này đã tồn tại trong hệ thống' }, 409);

  const now = Date.now();
  const passwordHash = await hashPassword(password);
  const [staffUser] = await db
    .insert(users)
    .values({
      email: cleanEmail,
      passwordHash,
      fullName: fullName.trim(),
      phone: phone?.trim() || null,
      role: 'STAFF',
      provinceId: shop.provinceId,
      districtId: shop.districtId,
      wardId: shop.wardId,
      isActive: 1,
      createdAt: now,
    })
    .returning();

  const [staffLink] = await db
    .insert(shopStaffs)
    .values({
      shopId: shop.id,
      userId: staffUser.id,
      permissionsJson: JSON.stringify(permissions || ['ORDER', 'CHAT']),
      createdAt: now,
    })
    .returning();

  return c.json({ staff: staffLink }, 201);
});

v2.delete('/seller/staffs/:id', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  const [row] = await db
    .select()
    .from(shopStaffs)
    .where(and(eq(shopStaffs.id, id), eq(shopStaffs.shopId, user.shopId || 0)))
    .limit(1);
  if (row) {
    await db.delete(shopStaffs).where(eq(shopStaffs.id, id));
    await db.update(users).set({ isActive: 0 }).where(eq(users.id, row.userId));
  }
  return c.json({ ok: true });
});

// =========================================================================
// 5. CHAT DRAFT ORDER (TẠO ĐƠN NHANH TỪ CHAT -> 1 CHẠM XÁC NHẬN)
// =========================================================================
v2.post('/chat/draft-order', requireRole('VENDOR', 'STAFF'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy cửa hàng' }, 404);
  const { conversationId, items, shippingFee, note } = await c.req.json<{
    conversationId: number;
    items: Array<{ productId: number; name: string; price: number; quantity: number; imageUrl?: string }>;
    shippingFee: number;
    note?: string;
  }>();

  if (!conversationId || !items?.length) {
    return c.json({ error: 'Vui lòng chọn ít nhất 1 sản phẩm' }, 400);
  }

  const db = getDb(c.env.DB);
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const totalAmount = subtotal + Number(shippingFee || 0);
  const now = Date.now();

  const metadata = {
    shopId: user.shopId,
    items,
    subtotal,
    shippingFee: Number(shippingFee || 0),
    totalAmount,
    note: note || '',
    confirmed: false,
    orderCode: null,
  };

  const [msg] = await db
    .insert(messages)
    .values({
      conversationId,
      senderId: user.id,
      senderRole: user.role,
      messageType: 'DRAFT_ORDER',
      content: `Đơn hàng nháp (${items.length} món) — Tổng ${totalAmount.toLocaleString('vi-VN')}đ`,
      metadataJson: JSON.stringify(metadata),
      isRead: 0,
      createdAt: now,
    })
    .returning();

  await db
    .update(conversations)
    .set({
      lastMessageText: `[Đơn hàng nháp] ${totalAmount.toLocaleString('vi-VN')}đ`,
      lastMessageAt: now,
      userUnreadCount: sql`${conversations.userUnreadCount} + 1`,
    })
    .where(eq(conversations.id, conversationId));

  return c.json({ message: { ...msg, metadata } }, 201);
});

v2.post('/chat/draft-order/:messageId/confirm', requireAuth, async (c) => {
  const user = c.get('user')!;
  const messageId = Number(c.req.param('messageId'));
  const db = getDb(c.env.DB);

  const [msg] = await db.select().from(messages).where(eq(messages.id, messageId)).limit(1);
  if (!msg || msg.messageType !== 'DRAFT_ORDER' || !msg.metadataJson) {
    return c.json({ error: 'Không tìm thấy đơn hàng nháp' }, 404);
  }
  const meta = JSON.parse(msg.metadataJson);
  if (meta.confirmed) return c.json({ error: 'Đơn hàng nháp này đã được xác nhận' }, 400);

  const now = Date.now();
  const orderCode = `CX${now.toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`;

  const [newOrder] = await db
    .insert(orders)
    .values({
      orderCode,
      userId: user.id,
      shopId: meta.shopId,
      status: 'PENDING',
      deliveryMethod: 'LOCAL_DRIVER',
      paymentMethod: 'COD',
      paymentStatus: 'UNPAID',
      subtotal: meta.subtotal,
      shippingFee: meta.shippingFee,
      totalAmount: meta.totalAmount,
      receiverName: user.fullName,
      receiverPhone: user.phone || '0909112233',
      provinceId: user.provinceId || 1,
      districtId: user.districtId || 1,
      wardId: user.wardId || 1,
      addressDetail: 'Địa chỉ đã thỏa thuận qua Chat',
      note: meta.note || 'Đặt nhanh từ Chat',
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  for (const it of meta.items) {
    await db.insert(orderItems).values({
      orderId: newOrder.id,
      productId: it.productId,
      productName: it.name,
      imageUrl: it.imageUrl || null,
      unitPrice: it.price,
      quantity: it.quantity,
    });
  }

  meta.confirmed = true;
  meta.orderCode = orderCode;
  await db
    .update(messages)
    .set({ metadataJson: JSON.stringify(meta) })
    .where(eq(messages.id, messageId));

  return c.json({ ok: true, order: newOrder });
});

// =========================================================================
// 6. LOCAL CREDIT BOOK (SỔ GHI NỢ KHÁCH QUEN)
// =========================================================================
v2.get('/orders/credit-eligibility', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const rows = await db
    .select()
    .from(shopCreditCustomers)
    .where(and(eq(shopCreditCustomers.customerId, user.id), eq(shopCreditCustomers.isEnabled, 1)));
  return c.json({ eligibleShopIds: rows.map((r) => r.shopId) });
});

v2.get('/seller/debts', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ debts: [], creditCustomers: [] });
  const db = getDb(c.env.DB);

  const [debts, creditCustomers, localBuyers] = await Promise.all([
    db
      .select({
        debt: debtRecords,
        customerName: users.fullName,
        customerPhone: users.phone,
        customerEmail: users.email,
      })
      .from(debtRecords)
      .innerJoin(users, eq(debtRecords.customerId, users.id))
      .where(eq(debtRecords.shopId, user.shopId))
      .orderBy(desc(debtRecords.createdAt)),
    db
      .select({
        row: shopCreditCustomers,
        customerName: users.fullName,
        customerEmail: users.email,
        customerPhone: users.phone,
      })
      .from(shopCreditCustomers)
      .innerJoin(users, eq(shopCreditCustomers.customerId, users.id))
      .where(eq(shopCreditCustomers.shopId, user.shopId)),
    db.select({ id: users.id, fullName: users.fullName, email: users.email }).from(users).where(eq(users.role, 'USER')),
  ]);

  return c.json({
    debts: debts.map((d) => ({
      ...d.debt,
      customerName: d.customerName,
      customerPhone: d.customerPhone,
      customerEmail: d.customerEmail,
    })),
    creditCustomers: creditCustomers.map((cc) => ({
      ...cc.row,
      customerName: cc.customerName,
      customerEmail: cc.customerEmail,
      customerPhone: cc.customerPhone,
    })),
    localBuyers,
  });
});

v2.post('/seller/credit-customers', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy shop' }, 404);
  const { customerId, creditLimit, isEnabled } = await c.req.json<{
    customerId: number;
    creditLimit?: number;
    isEnabled?: boolean;
  }>();
  const db = getDb(c.env.DB);

  const [existing] = await db
    .select()
    .from(shopCreditCustomers)
    .where(
      and(
        eq(shopCreditCustomers.shopId, user.shopId),
        eq(shopCreditCustomers.customerId, Number(customerId))
      )
    )
    .limit(1);

  if (existing) {
    await db
      .update(shopCreditCustomers)
      .set({
        isEnabled: isEnabled === false ? 0 : 1,
        creditLimit: creditLimit || existing.creditLimit,
      })
      .where(eq(shopCreditCustomers.id, existing.id));
  } else {
    await db.insert(shopCreditCustomers).values({
      shopId: user.shopId,
      customerId: Number(customerId),
      creditLimit: Number(creditLimit || 2000000),
      isEnabled: 1,
      createdAt: Date.now(),
    });
  }
  return c.json({ ok: true });
});

v2.patch('/seller/debts/:id/paid', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db
    .update(debtRecords)
    .set({ status: 'PAID', paidAt: Date.now() })
    .where(and(eq(debtRecords.id, id), eq(debtRecords.shopId, user.shopId || 0)));
  return c.json({ ok: true });
});

v2.post('/seller/debts/remind', requireRole('VENDOR'), async (c) => {
  const user = c.get('user')!;
  if (!user.shopId) return c.json({ error: 'Không tìm thấy shop' }, 404);
  const { customerId } = await c.req.json<{ customerId: number }>();
  const db = getDb(c.env.DB);

  const [shop] = await db.select().from(shops).where(eq(shops.id, user.shopId)).limit(1);
  if (!shop) return c.json({ error: 'Không tìm thấy shop' }, 404);

  const unpaid = await db
    .select()
    .from(debtRecords)
    .where(
      and(
        eq(debtRecords.shopId, shop.id),
        eq(debtRecords.customerId, Number(customerId)),
        eq(debtRecords.status, 'UNPAID')
      )
    );
  const totalDebt = unpaid.reduce((s, d) => s + d.amount, 0);
  if (totalDebt <= 0) return c.json({ error: 'Khách hàng này không còn khoản nợ chưa trả' }, 400);

  const vietQrUrl = buildVietQrUrl({
    bankId: shop.bankId || c.env.ADMIN_BANK_ID || 'MB',
    accountNo: shop.bankAccount || c.env.ADMIN_BANK_ACCOUNT || '0988886666',
    accountName: shop.bankAccountName || shop.name,
    amount: totalDebt,
    addInfo: `TRANO ${shop.id} KH${customerId}`,
  });

  // Find or create conversation & send DEBT_QR card
  const now = Date.now();
  let [conv] = await db
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.type, 'USER_VENDOR'),
        eq(conversations.userId, Number(customerId)),
        eq(conversations.shopId, shop.id)
      )
    )
    .limit(1);

  if (!conv) {
    [conv] = await db
      .insert(conversations)
      .values({
        type: 'USER_VENDOR',
        userId: Number(customerId),
        shopId: shop.id,
        lastMessageText: 'Nhắc thanh toán sổ nợ tạp hóa',
        lastMessageAt: now,
        createdAt: now,
      })
      .returning();
  }

  await db.insert(messages).values({
    conversationId: conv.id,
    senderId: user.id,
    senderRole: 'VENDOR',
    messageType: 'DEBT_QR',
    content: `Chào anh/chị, tổng sổ nợ tại ${shop.name} hiện là ${totalDebt.toLocaleString('vi-VN')}đ (${unpaid.length} khoản). Anh/chị quét mã VietQR bên trên để thanh toán nhé!`,
    metadataJson: JSON.stringify({
      shopName: shop.name,
      totalDebt,
      count: unpaid.length,
      vietQrUrl,
    }),
    isRead: 0,
    createdAt: now,
  });

  await db
    .update(conversations)
    .set({
      lastMessageText: `[Nhắc nợ VietQR] ${totalDebt.toLocaleString('vi-VN')}đ`,
      lastMessageAt: now,
      userUnreadCount: sql`${conversations.userUnreadCount} + 1`,
    })
    .where(eq(conversations.id, conv.id));

  return c.json({ ok: true, totalDebt, vietQrUrl });
});

// =========================================================================
// 7. GROUP BUY (MUA CHUNG THEO XÓM / THÔN)
// =========================================================================
v2.get('/group-buys', async (c) => {
  const wardId = Number(c.req.query('wardId') || 0);
  const productId = Number(c.req.query('productId') || 0);
  const now = Date.now();
  const db = getDb(c.env.DB);

  const filters = [eq(groupBuys.status, 'OPEN'), gt(groupBuys.expiresAt, now)];
  if (wardId) filters.push(eq(groupBuys.wardId, wardId));
  if (productId) filters.push(eq(groupBuys.productId, productId));

  const rows = await db
    .select({
      gb: groupBuys,
      productName: products.name,
      productImages: products.imagesJson,
      normalPrice: products.price,
      shopName: shops.name,
      creatorName: users.fullName,
      wardName: wards.name,
    })
    .from(groupBuys)
    .innerJoin(products, eq(groupBuys.productId, products.id))
    .innerJoin(shops, eq(groupBuys.shopId, shops.id))
    .innerJoin(users, eq(groupBuys.creatorId, users.id))
    .innerJoin(wards, eq(groupBuys.wardId, wards.id))
    .where(and(...filters))
    .orderBy(desc(groupBuys.createdAt))
    .limit(20);

  return c.json({
    groupBuys: rows.map((r) => ({
      ...r.gb,
      productName: r.productName,
      productImage: (() => {
        try {
          return JSON.parse(r.productImages)[0] || '';
        } catch {
          return '';
        }
      })(),
      normalPrice: r.normalPrice,
      shopName: r.shopName,
      creatorName: r.creatorName,
      wardName: r.wardName,
    })),
  });
});

v2.post('/group-buys', requireAuth, async (c) => {
  const user = c.get('user')!;
  const { productId, hamletName, quantity } = await c.req.json<{
    productId: number;
    hamletName?: string;
    quantity?: number;
  }>();
  const db = getDb(c.env.DB);
  const [prod] = await db.select().from(products).where(eq(products.id, Number(productId))).limit(1);
  if (!prod || !prod.groupBuyMinQty || !prod.groupBuyPrice) {
    return c.json({ error: 'Sản phẩm này chưa bật chế độ Mua chung' }, 400);
  }

  const now = Date.now();
  const qty = Math.max(1, Number(quantity || 1));
  const [created] = await db
    .insert(groupBuys)
    .values({
      productId: prod.id,
      shopId: prod.shopId,
      creatorId: user.id,
      wardId: user.wardId || prod.wardId,
      hamletName: hamletName?.trim() || 'Xóm 1',
      targetQty: prod.groupBuyMinQty,
      currentQty: qty,
      groupPrice: prod.groupBuyPrice,
      status: qty >= prod.groupBuyMinQty ? 'COMPLETED' : 'OPEN',
      expiresAt: now + 24 * 3600 * 1000,
      createdAt: now,
    })
    .returning();

  await db.insert(groupBuyParticipants).values({
    groupBuyId: created.id,
    userId: user.id,
    quantity: qty,
    createdAt: now,
  });

  return c.json({ groupBuy: created }, 201);
});

v2.post('/group-buys/:id/join', requireAuth, async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const { quantity } = await c.req.json<{ quantity?: number }>().catch(() => ({ quantity: 1 }));
  const qty = Math.max(1, Number(quantity || 1));
  const db = getDb(c.env.DB);

  const [gb] = await db.select().from(groupBuys).where(eq(groupBuys.id, id)).limit(1);
  if (!gb || gb.status !== 'OPEN' || gb.expiresAt < Date.now()) {
    return c.json({ error: 'Nhóm mua chung đã đóng hoặc hết hạn' }, 400);
  }

  const now = Date.now();
  await db.insert(groupBuyParticipants).values({
    groupBuyId: gb.id,
    userId: user.id,
    quantity: qty,
    createdAt: now,
  });

  const nextQty = gb.currentQty + qty;
  const completed = nextQty >= gb.targetQty;

  await db
    .update(groupBuys)
    .set({
      currentQty: nextQty,
      status: completed ? 'COMPLETED' : 'OPEN',
    })
    .where(eq(groupBuys.id, gb.id));

  // If target reached, auto-create orders at wholesale groupPrice for all participants!
  if (completed) {
    const [prod] = await db.select().from(products).where(eq(products.id, gb.productId)).limit(1);
    const participants = await db
      .select({ part: groupBuyParticipants, u: users })
      .from(groupBuyParticipants)
      .innerJoin(users, eq(groupBuyParticipants.userId, users.id))
      .where(eq(groupBuyParticipants.groupBuyId, gb.id));

    for (const p of participants) {
      const orderCode = `GB${now.toString().slice(-5)}${p.part.id}`;
      const sub = gb.groupPrice * p.part.quantity;
      const [ord] = await db
        .insert(orders)
        .values({
          orderCode,
          userId: p.u.id,
          shopId: gb.shopId,
          status: 'PENDING',
          deliveryMethod: 'LOCAL_DRIVER',
          paymentMethod: 'COD',
          paymentStatus: 'UNPAID',
          subtotal: sub,
          shippingFee: 0,
          totalAmount: sub,
          receiverName: p.u.fullName,
          receiverPhone: p.u.phone || '0909112233',
          provinceId: p.u.provinceId || 1,
          districtId: p.u.districtId || 1,
          wardId: gb.wardId,
          addressDetail: `Mua chung ${gb.hamletName}`,
          note: `Đơn Mua Chung #${gb.id} giá sỉ`,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      if (prod) {
        await db.insert(orderItems).values({
          orderId: ord.id,
          productId: prod.id,
          productName: prod.name,
          unitPrice: gb.groupPrice,
          quantity: p.part.quantity,
        });
      }
    }
  }

  return c.json({ ok: true, currentQty: nextQty, completed });
});

// =========================================================================
// 8. MASTER CATALOG (BARCODE SCANNER LOOKUP)
// =========================================================================
v2.get('/catalog', async (c) => {
  const db = getDb(c.env.DB);
  const items = await db.select().from(masterCatalog);
  return c.json({ items });
});

v2.get('/catalog/barcode/:barcode', async (c) => {
  const barcode = c.req.param('barcode').trim();
  const db = getDb(c.env.DB);
  const [item] = await db
    .select()
    .from(masterCatalog)
    .where(eq(masterCatalog.barcode, barcode))
    .limit(1);
  if (!item) return c.json({ error: 'Chưa có mã vạch này trong thư viện chuẩn' }, 404);
  return c.json({ item });
});

// =========================================================================
// 9. HYPER-LOCAL LOGISTICS: LOCAL DRIVER (SHIPPER XÃ) & BUS STATION
// =========================================================================
v2.post('/seller/orders/:id/call-driver', requireRole('VENDOR', 'STAFF'), async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db
    .update(orders)
    .set({ status: 'WAITING_DRIVER', deliveryMethod: 'LOCAL_DRIVER', updatedAt: Date.now() })
    .where(and(eq(orders.id, id), eq(orders.shopId, user.shopId || 0)));
  return c.json({ ok: true });
});

v2.post('/seller/orders/:id/bus-shipping', requireRole('VENDOR', 'STAFF'), async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const busInfo = await c.req.json<{
    busName: string;
    licensePlate: string;
    phone: string;
    departureTime: string;
  }>();
  const db = getDb(c.env.DB);
  await db
    .update(orders)
    .set({
      deliveryMethod: 'BUS_STATION',
      busInfoJson: JSON.stringify(busInfo),
      status: 'SHIPPING',
      updatedAt: Date.now(),
    })
    .where(and(eq(orders.id, id), eq(orders.shopId, user.shopId || 0)));
  return c.json({ ok: true });
});

v2.get('/driver/jobs', requireRole('DRIVER'), async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);

  const [available, myJobs] = await Promise.all([
    db
      .select({
        order: orders,
        shopName: shops.name,
        shopAddress: shops.addressDetail,
        shopPhone: shops.phone,
        shopLat: shops.latitude,
        shopLng: shops.longitude,
        wardName: wards.name,
      })
      .from(orders)
      .innerJoin(shops, eq(orders.shopId, shops.id))
      .innerJoin(wards, eq(orders.wardId, wards.id))
      .where(
        and(
          eq(orders.status, 'WAITING_DRIVER'),
          user.districtId ? eq(orders.districtId, user.districtId) : undefined
        )
      )
      .orderBy(desc(orders.updatedAt)),
    db
      .select({
        order: orders,
        shopName: shops.name,
        shopAddress: shops.addressDetail,
        shopPhone: shops.phone,
        shopLat: shops.latitude,
        shopLng: shops.longitude,
        wardName: wards.name,
      })
      .from(orders)
      .innerJoin(shops, eq(orders.shopId, shops.id))
      .innerJoin(wards, eq(orders.wardId, wards.id))
      .where(eq(orders.driverId, user.id))
      .orderBy(desc(orders.updatedAt)),
  ]);

  const mapJob = (r: (typeof available)[number]) => ({
    ...r.order,
    shopName: r.shopName,
    shopAddress: r.shopAddress,
    shopPhone: r.shopPhone,
    shopLat: r.shopLat,
    shopLng: r.shopLng,
    wardName: r.wardName,
  });

  const earnings = myJobs
    .filter((j) => j.order.status === 'COMPLETED')
    .reduce((s, j) => s + j.order.shippingFee, 0);

  return c.json({
    available: available.map(mapJob),
    myJobs: myJobs.map(mapJob),
    earnings,
  });
});

v2.post('/driver/jobs/:id/accept', requireRole('DRIVER'), async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  const [ord] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!ord || ord.status !== 'WAITING_DRIVER') {
    return c.json({ error: 'Đơn hàng đã có tài xế khác nhận' }, 400);
  }
  await db
    .update(orders)
    .set({ driverId: user.id, status: 'SHIPPING', updatedAt: Date.now() })
    .where(eq(orders.id, id));
  return c.json({ ok: true });
});

v2.patch('/driver/jobs/:id/status', requireRole('DRIVER'), async (c) => {
  const user = c.get('user')!;
  const id = Number(c.req.param('id'));
  const { status } = await c.req.json<{ status: 'SHIPPING' | 'COMPLETED' }>();
  const db = getDb(c.env.DB);
  await db
    .update(orders)
    .set({
      status,
      paymentStatus: status === 'COMPLETED' ? 'PAID' : 'UNPAID',
      updatedAt: Date.now(),
    })
    .where(and(eq(orders.id, id), eq(orders.driverId, user.id)));
  return c.json({ ok: true });
});

v2.get('/admin/drivers', requireRole('ADMIN'), async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db.select().from(users).where(eq(users.role, 'DRIVER'));
  return c.json({ drivers: rows });
});

v2.patch('/admin/drivers/:id', requireRole('ADMIN'), async (c) => {
  const id = Number(c.req.param('id'));
  const { driverStatus, isActive } = await c.req.json<{
    driverStatus?: 'APPROVED' | 'PENDING';
    isActive?: number;
  }>();
  const db = getDb(c.env.DB);
  await db
    .update(users)
    .set({
      ...(driverStatus ? { driverStatus } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
    })
    .where(eq(users.id, id));
  return c.json({ ok: true });
});

// =========================================================================
// 10. DAILY CHECK-IN LOYALTY XU & SHOP LOYALTY
// =========================================================================
v2.post('/loyalty/checkin', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const [u] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
  if (!u) return c.json({ error: 'Không tìm thấy tài khoản' }, 404);

  const now = Date.now();
  const todayStr = new Date(now).toDateString();
  if (u.lastCheckinAt && new Date(u.lastCheckinAt).toDateString() === todayStr) {
    return c.json({ error: 'Hôm nay bạn đã điểm danh nhận Xu rồi! Quay lại ngày mai nhé.' }, 400);
  }

  const nextStreak = u.checkinStreak >= 7 ? 1 : u.checkinStreak + 1;
  const reward = nextStreak === 7 ? 500 : 100 + (nextStreak - 1) * 50;

  await db
    .update(users)
    .set({
      loyaltyPoints: u.loyaltyPoints + reward,
      checkinStreak: nextStreak,
      lastCheckinAt: now,
    })
    .where(eq(users.id, u.id));

  await db.insert(coinTransactions).values({
    userId: u.id,
    amount: reward,
    type: 'CHECKIN',
    description: `Điểm danh nhận Xu chuỗi ngày ${nextStreak}/7`,
    createdAt: now,
  });

  return c.json({
    ok: true,
    reward,
    streak: nextStreak,
    loyaltyPoints: u.loyaltyPoints + reward,
  });
});

v2.get('/loyalty/me', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);
  const [u] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
  const shopCards = await db
    .select({
      loyalty: shopLoyalty,
      shopName: shops.name,
    })
    .from(shopLoyalty)
    .innerJoin(shops, eq(shopLoyalty.shopId, shops.id))
    .where(eq(shopLoyalty.userId, user.id));

  return c.json({
    loyaltyPoints: u?.loyaltyPoints || 0,
    checkinStreak: u?.checkinStreak || 0,
    lastCheckinAt: u?.lastCheckinAt || null,
    shopLoyalties: shopCards.map((s) => ({ ...s.loyalty, shopName: s.shopName })),
  });
});

// =========================================================================
// 11. COMMUNITY FEED (CHỢ QUÊ / RAO VẶT XÃ)
// =========================================================================
v2.get('/community/posts', async (c) => {
  const wardId = Number(c.req.query('wardId') || 0);
  const districtId = Number(c.req.query('districtId') || 0);
  const db = getDb(c.env.DB);

  const filters = [eq(communityPosts.status, 'APPROVED')];
  if (wardId) filters.push(eq(communityPosts.wardId, wardId));
  else if (districtId) filters.push(eq(communityPosts.districtId, districtId));

  const rows = await db
    .select({
      post: communityPosts,
      authorName: users.fullName,
      authorRole: users.role,
      wardName: wards.name,
      productName: products.name,
      productPrice: products.price,
      productImages: products.imagesJson,
    })
    .from(communityPosts)
    .innerJoin(users, eq(communityPosts.authorId, users.id))
    .innerJoin(wards, eq(communityPosts.wardId, wards.id))
    .leftJoin(products, eq(communityPosts.productId, products.id))
    .where(and(...filters))
    .orderBy(desc(communityPosts.createdAt))
    .limit(40);

  return c.json({
    posts: rows.map((r) => ({
      ...r.post,
      authorName: r.authorName,
      authorRole: r.authorRole,
      wardName: r.wardName,
      attachedProduct: r.post.productId
        ? {
            id: r.post.productId,
            name: r.productName,
            price: r.productPrice,
            image: (() => {
              try {
                return JSON.parse(r.productImages || '[]')[0] || '';
              } catch {
                return '';
              }
            })(),
          }
        : null,
    })),
  });
});

v2.post('/community/posts', requireAuth, async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json<{
    postType: 'RAO_VAT' | 'HANG_MOI_VE' | 'TIM_DO';
    title: string;
    content: string;
    imageUrl?: string;
    productId?: number | null;
    provinceId?: number;
    districtId?: number;
    wardId?: number;
  }>();
  if (!body.title?.trim() || !body.content?.trim()) {
    return c.json({ error: 'Vui lòng nhập tiêu đề và nội dung bài đăng' }, 400);
  }
  const db = getDb(c.env.DB);
  const [created] = await db
    .insert(communityPosts)
    .values({
      authorId: user.id,
      shopId: user.shopId || null,
      productId: body.productId ? Number(body.productId) : null,
      provinceId: body.provinceId || user.provinceId || 1,
      districtId: body.districtId || user.districtId || 1,
      wardId: body.wardId || user.wardId || 1,
      postType: body.postType || 'RAO_VAT',
      title: body.title.trim(),
      content: body.content.trim(),
      imageUrl: body.imageUrl || null,
      status: 'APPROVED',
      createdAt: Date.now(),
    })
    .returning();
  return c.json({ post: created }, 201);
});

v2.post('/community/posts/:id/like', requireAuth, async (c) => {
  const id = Number(c.req.param('id'));
  const db = getDb(c.env.DB);
  await db
    .update(communityPosts)
    .set({ likesCount: sql`${communityPosts.likesCount} + 1` })
    .where(eq(communityPosts.id, id));
  return c.json({ ok: true });
});

v2.get('/admin/community', requireRole('ADMIN'), async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db
    .select({ post: communityPosts, authorName: users.fullName, wardName: wards.name })
    .from(communityPosts)
    .innerJoin(users, eq(communityPosts.authorId, users.id))
    .innerJoin(wards, eq(communityPosts.wardId, wards.id))
    .orderBy(desc(communityPosts.createdAt));
  return c.json({
    posts: rows.map((r) => ({ ...r.post, authorName: r.authorName, wardName: r.wardName })),
  });
});

v2.patch('/admin/community/:id', requireRole('ADMIN'), async (c) => {
  const id = Number(c.req.param('id'));
  const { status } = await c.req.json<{ status: 'APPROVED' | 'HIDDEN' }>();
  const db = getDb(c.env.DB);
  await db.update(communityPosts).set({ status }).where(eq(communityPosts.id, id));
  return c.json({ ok: true });
});

export default v2;
