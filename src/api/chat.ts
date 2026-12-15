import { Hono } from 'hono';
import { and, asc, desc, eq, gt, ne } from 'drizzle-orm';
import type { AppEnv } from '../types';
import { conversations, getDb, messages, shops, users } from '../db';
import { requireAuth } from './middleware';

const chat = new Hono<AppEnv>();
chat.use('*', requireAuth);

// List conversations for current user based on role
chat.get('/conversations', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);

  let rows: Array<{
    id: number;
    type: 'USER_VENDOR' | 'VENDOR_ADMIN';
    userId: number | null;
    shopId: number;
    adminId: number | null;
    lastMessageText: string | null;
    lastMessageAt: number;
    shopName: string;
    shopLogo: string | null;
    buyerName: string | null;
  }> = [];

  if (user.role === 'USER') {
    rows = await db
      .select({
        id: conversations.id,
        type: conversations.type,
        userId: conversations.userId,
        shopId: conversations.shopId,
        adminId: conversations.adminId,
        lastMessageText: conversations.lastMessageText,
        lastMessageAt: conversations.lastMessageAt,
        shopName: shops.name,
        shopLogo: shops.logoUrl,
        buyerName: users.fullName,
      })
      .from(conversations)
      .innerJoin(shops, eq(conversations.shopId, shops.id))
      .leftJoin(users, eq(conversations.userId, users.id))
      .where(and(eq(conversations.type, 'USER_VENDOR'), eq(conversations.userId, user.id)))
      .orderBy(desc(conversations.lastMessageAt));
  } else if (user.role === 'VENDOR' || user.role === 'STAFF') {
    if (!user.shopId) return c.json({ conversations: [] });
    rows = await db
      .select({
        id: conversations.id,
        type: conversations.type,
        userId: conversations.userId,
        shopId: conversations.shopId,
        adminId: conversations.adminId,
        lastMessageText: conversations.lastMessageText,
        lastMessageAt: conversations.lastMessageAt,
        shopName: shops.name,
        shopLogo: shops.logoUrl,
        buyerName: users.fullName,
      })
      .from(conversations)
      .innerJoin(shops, eq(conversations.shopId, shops.id))
      .leftJoin(users, eq(conversations.userId, users.id))
      .where(
        user.role === 'STAFF'
          ? and(eq(conversations.shopId, user.shopId), eq(conversations.type, 'USER_VENDOR'))
          : eq(conversations.shopId, user.shopId)
      )
      .orderBy(desc(conversations.lastMessageAt));
  } else {
    // ADMIN sees all VENDOR_ADMIN conversations
    rows = await db
      .select({
        id: conversations.id,
        type: conversations.type,
        userId: conversations.userId,
        shopId: conversations.shopId,
        adminId: conversations.adminId,
        lastMessageText: conversations.lastMessageText,
        lastMessageAt: conversations.lastMessageAt,
        shopName: shops.name,
        shopLogo: shops.logoUrl,
        buyerName: users.fullName,
      })
      .from(conversations)
      .innerJoin(shops, eq(conversations.shopId, shops.id))
      .leftJoin(users, eq(conversations.userId, users.id))
      .where(eq(conversations.type, 'VENDOR_ADMIN'))
      .orderBy(desc(conversations.lastMessageAt));
  }

  return c.json({
    conversations: rows.map((r) => ({
      ...r,
      peerName:
        r.type === 'VENDOR_ADMIN'
          ? user.role === 'ADMIN'
            ? r.shopName
            : 'Hỗ Trợ Admin Sàn Chợ Xã'
          : user.role === 'USER'
            ? r.shopName
            : r.buyerName || 'Khách hàng',
    })),
  });
});

// Find or create a conversation
chat.post('/conversations', async (c) => {
  const user = c.get('user')!;
  const body = await c.req.json<{
    type?: 'USER_VENDOR' | 'VENDOR_ADMIN';
    shopId?: number;
  }>();
  const db = getDb(c.env.DB);
  const now = Date.now();

  if (body.type === 'VENDOR_ADMIN' || user.role === 'ADMIN') {
    const targetShopId = user.role === 'VENDOR' ? user.shopId : Number(body.shopId);
    if (!targetShopId) return c.json({ error: 'Thiếu mã đại lý' }, 400);

    const [existing] = await db
      .select()
      .from(conversations)
      .where(
        and(eq(conversations.type, 'VENDOR_ADMIN'), eq(conversations.shopId, targetShopId))
      )
      .limit(1);

    if (existing) return c.json({ conversation: existing });

    const [adminUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'ADMIN'))
      .limit(1);

    const [created] = await db
      .insert(conversations)
      .values({
        type: 'VENDOR_ADMIN',
        userId: null,
        shopId: targetShopId,
        adminId: adminUser?.id ?? null,
        lastMessageText: 'Bắt đầu cuộc trò chuyện hỗ trợ',
        lastMessageAt: now,
        createdAt: now,
      })
      .returning();

    return c.json({ conversation: created }, 201);
  }

  // USER_VENDOR
  const shopId = Number(body.shopId);
  if (!shopId) return c.json({ error: 'Thiếu mã cửa hàng' }, 400);

  const [existing] = await db
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.type, 'USER_VENDOR'),
        eq(conversations.userId, user.id),
        eq(conversations.shopId, shopId)
      )
    )
    .limit(1);

  if (existing) return c.json({ conversation: existing });

  const [created] = await db
    .insert(conversations)
    .values({
      type: 'USER_VENDOR',
      userId: user.id,
      shopId,
      adminId: null,
      lastMessageText: 'Xin chào shop!',
      lastMessageAt: now,
      createdAt: now,
    })
    .returning();

  return c.json({ conversation: created }, 201);
});

// Smart polling endpoint: fetches messages (optionally only afterId)
chat.get('/conversations/:id/messages', async (c) => {
  const user = c.get('user')!;
  const conversationId = Number(c.req.param('id'));
  const afterId = Number(c.req.query('afterId') || 0);
  const db = getDb(c.env.DB);

  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (!conv) return c.json({ error: 'Không tìm thấy hội thoại' }, 404);

  // Access check
  const allowed =
    (user.role === 'USER' && conv.userId === user.id) ||
    ((user.role === 'VENDOR' || user.role === 'STAFF') && conv.shopId === user.shopId) ||
    (user.role === 'ADMIN' && conv.type === 'VENDOR_ADMIN');

  if (!allowed) return c.json({ error: 'Không có quyền truy cập hội thoại này' }, 403);

  const filters = [eq(messages.conversationId, conversationId)];
  if (afterId > 0) {
    filters.push(gt(messages.id, afterId));
  }

  const rows = await db
    .select()
    .from(messages)
    .where(and(...filters))
    .orderBy(asc(messages.id))
    .limit(100);

  // Mark incoming messages as read
  if (rows.length > 0) {
    await db
      .update(messages)
      .set({ isRead: 1 })
      .where(
        and(
          eq(messages.conversationId, conversationId),
          ne(messages.senderId, user.id),
          eq(messages.isRead, 0)
        )
      );
  }

  return c.json({
    messages: rows.map((m) => ({
      ...m,
      metadata: m.metadataJson ? JSON.parse(m.metadataJson) : null,
    })),
  });
});

// Send message (TEXT, IMAGE, PRODUCT_CARD, ORDER_CARD, PLAN_CARD)
chat.post('/conversations/:id/messages', async (c) => {
  const user = c.get('user')!;
  const conversationId = Number(c.req.param('id'));
  const body = await c.req.json<{
    messageType?:
      | 'TEXT'
      | 'IMAGE'
      | 'VOICE'
      | 'PRODUCT_CARD'
      | 'ORDER_CARD'
      | 'PLAN_CARD'
      | 'DRAFT_ORDER'
      | 'DEBT_QR';
    content?: string;
    attachmentUrl?: string;
    metadata?: Record<string, unknown>;
  }>();

  const db = getDb(c.env.DB);
  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (!conv) return c.json({ error: 'Không tìm thấy hội thoại' }, 404);

  const allowed =
    (user.role === 'USER' && conv.userId === user.id) ||
    ((user.role === 'VENDOR' || user.role === 'STAFF') && conv.shopId === user.shopId) ||
    (user.role === 'ADMIN' && conv.type === 'VENDOR_ADMIN');
  if (!allowed) return c.json({ error: 'Không có quyền gửi tin nhắn' }, 403);

  const messageType = body.messageType || 'TEXT';
  const content = body.content?.trim() || '';
  const now = Date.now();

  const [created] = await db
    .insert(messages)
    .values({
      conversationId,
      senderId: user.id,
      senderRole: user.role,
      messageType,
      content,
      attachmentUrl: body.attachmentUrl || null,
      metadataJson: body.metadata ? JSON.stringify(body.metadata) : null,
      isRead: 0,
      createdAt: now,
    })
    .returning();

  const preview =
    messageType === 'IMAGE'
      ? '[Hình ảnh]'
      : messageType === 'VOICE'
        ? '[Tin nhắn thoại]'
        : messageType === 'PRODUCT_CARD'
          ? `[Sản phẩm] ${String(body.metadata?.name || content)}`
          : messageType === 'ORDER_CARD'
            ? `[Đơn hàng] #${String(body.metadata?.orderCode || '')}`
            : messageType === 'PLAN_CARD'
              ? `[Gói dịch vụ] ${String(body.metadata?.name || '')}`
              : content;

  await db
    .update(conversations)
    .set({ lastMessageText: preview.slice(0, 120), lastMessageAt: now })
    .where(eq(conversations.id, conversationId));

  return c.json(
    {
      message: {
        ...created,
        metadata: created.metadataJson ? JSON.parse(created.metadataJson) : null,
      },
    },
    201
  );
});

export default chat;
