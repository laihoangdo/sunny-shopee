import { Hono } from 'hono';
import { and, asc, desc, eq, gt, ne, sql } from 'drizzle-orm';
import type { AppEnv, AuthUser } from '../types';
import { conversations, getDb, messages, shops, users } from '../db';
import { requireAuth } from './middleware';

const chat = new Hono<AppEnv>();
chat.use('*', requireAuth);

function isBuyerLikeRole(role: AuthUser['role']) {
  return role === 'USER' || role === 'DRIVER' || role === 'SUB_ADMIN';
}

function canAccessConversation(
  user: AuthUser,
  conv: typeof conversations.$inferSelect
): boolean {
  if (isBuyerLikeRole(user.role) && conv.type === 'USER_VENDOR' && conv.userId === user.id) {
    return true;
  }
  if ((user.role === 'VENDOR' || user.role === 'STAFF') && conv.shopId === user.shopId) {
    if (user.role === 'STAFF' && conv.type !== 'USER_VENDOR') return false;
    return true;
  }
  if (user.role === 'ADMIN' && conv.type === 'VENDOR_ADMIN') {
    return true;
  }
  return false;
}

function getUnreadResetPatch(
  user: AuthUser,
  conv: typeof conversations.$inferSelect
): Partial<typeof conversations.$inferInsert> {
  if (conv.type === 'VENDOR_ADMIN') {
    if (user.role === 'ADMIN') return { adminUnreadCount: 0 };
    return { vendorUnreadCount: 0 };
  }
  if (user.role === 'VENDOR' || user.role === 'STAFF') {
    return { vendorUnreadCount: 0 };
  }
  return { userUnreadCount: 0 };
}

// List conversations for current user based on role (includes atomic unreadCount)
chat.get('/conversations', async (c) => {
  const user = c.get('user')!;
  const db = getDb(c.env.DB);

  const selectShape = {
    id: conversations.id,
    type: conversations.type,
    userId: conversations.userId,
    shopId: conversations.shopId,
    adminId: conversations.adminId,
    userUnreadCount: conversations.userUnreadCount,
    vendorUnreadCount: conversations.vendorUnreadCount,
    adminUnreadCount: conversations.adminUnreadCount,
    lastMessageText: conversations.lastMessageText,
    lastMessageAt: conversations.lastMessageAt,
    shopName: shops.name,
    shopLogo: shops.logoUrl,
    buyerName: users.fullName,
  };

  let rows: Array<{
    id: number;
    type: 'USER_VENDOR' | 'VENDOR_ADMIN';
    userId: number | null;
    shopId: number;
    adminId: number | null;
    userUnreadCount: number;
    vendorUnreadCount: number;
    adminUnreadCount: number;
    lastMessageText: string | null;
    lastMessageAt: number;
    shopName: string;
    shopLogo: string | null;
    buyerName: string | null;
  }> = [];

  if (isBuyerLikeRole(user.role)) {
    rows = await db
      .select(selectShape)
      .from(conversations)
      .innerJoin(shops, eq(conversations.shopId, shops.id))
      .leftJoin(users, eq(conversations.userId, users.id))
      .where(and(eq(conversations.type, 'USER_VENDOR'), eq(conversations.userId, user.id)))
      .orderBy(desc(conversations.lastMessageAt));
  } else if (user.role === 'VENDOR' || user.role === 'STAFF') {
    if (!user.shopId) return c.json({ conversations: [] });
    rows = await db
      .select(selectShape)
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
    rows = await db
      .select(selectShape)
      .from(conversations)
      .innerJoin(shops, eq(conversations.shopId, shops.id))
      .leftJoin(users, eq(conversations.userId, users.id))
      .where(eq(conversations.type, 'VENDOR_ADMIN'))
      .orderBy(desc(conversations.lastMessageAt));
  }

  return c.json({
    conversations: rows.map((r) => {
      const unreadCount =
        user.role === 'ADMIN'
          ? r.adminUnreadCount
          : user.role === 'VENDOR' || user.role === 'STAFF'
            ? r.vendorUnreadCount
            : r.userUnreadCount;
      return {
        ...r,
        unreadCount,
        peerName:
          r.type === 'VENDOR_ADMIN'
            ? user.role === 'ADMIN'
              ? r.shopName
              : 'Hỗ Trợ Admin Sàn Chợ Xã'
            : isBuyerLikeRole(user.role)
              ? r.shopName
              : r.buyerName || 'Khách hàng',
      };
    }),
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
        userUnreadCount: 0,
        vendorUnreadCount: 0,
        adminUnreadCount: 0,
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
      userUnreadCount: 0,
      vendorUnreadCount: 0,
      adminUnreadCount: 0,
      lastMessageText: 'Xin chào shop!',
      lastMessageAt: now,
      createdAt: now,
    })
    .returning();

  return c.json({ conversation: created }, 201);
});

// Explicitly mark a conversation as read (resets atomic counter + marks messages is_read = 1)
chat.post('/conversations/:id/read', async (c) => {
  const user = c.get('user')!;
  const conversationId = Number(c.req.param('id'));
  const db = getDb(c.env.DB);

  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (!conv) return c.json({ error: 'Không tìm thấy hội thoại' }, 404);
  if (!canAccessConversation(user, conv)) {
    return c.json({ error: 'Không có quyền truy cập hội thoại này' }, 403);
  }

  await Promise.all([
    db
      .update(messages)
      .set({ isRead: 1 })
      .where(
        and(
          eq(messages.conversationId, conversationId),
          ne(messages.senderId, user.id),
          eq(messages.isRead, 0)
        )
      ),
    db
      .update(conversations)
      .set(getUnreadResetPatch(user, conv))
      .where(eq(conversations.id, conversationId)),
  ]);

  return c.json({ ok: true });
});

// Smart polling endpoint: fetches messages (optionally only afterId) & resets unread counter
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
  if (!canAccessConversation(user, conv)) {
    return c.json({ error: 'Không có quyền truy cập hội thoại này' }, 403);
  }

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

  // Mark incoming messages as read & reset unread counter atomically
  const unreadForMe =
    user.role === 'ADMIN'
      ? conv.adminUnreadCount
      : user.role === 'VENDOR' || user.role === 'STAFF'
        ? conv.vendorUnreadCount
        : conv.userUnreadCount;

  if (rows.length > 0 || unreadForMe > 0) {
    await Promise.all([
      db
        .update(messages)
        .set({ isRead: 1 })
        .where(
          and(
            eq(messages.conversationId, conversationId),
            ne(messages.senderId, user.id),
            eq(messages.isRead, 0)
          )
        ),
      db
        .update(conversations)
        .set(getUnreadResetPatch(user, conv))
        .where(eq(conversations.id, conversationId)),
    ]);
  }

  return c.json({
    messages: rows.map((m) => ({
      ...m,
      metadata: m.metadataJson ? JSON.parse(m.metadataJson) : null,
    })),
  });
});

async function handleSendMessage(
  c: any,
  conversationId: number,
  body: {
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
  }
) {
  const user: AuthUser = c.get('user')!;
  const db = getDb(c.env.DB);
  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (!conv) return c.json({ error: 'Không tìm thấy hội thoại' }, 404);
  if (!canAccessConversation(user, conv)) {
    return c.json({ error: 'Không có quyền gửi tin nhắn' }, 403);
  }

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

  // Atomic unread counter increment for the recipient role
  if (conv.type === 'VENDOR_ADMIN') {
    if (user.role === 'ADMIN') {
      await db
        .update(conversations)
        .set({
          lastMessageText: preview.slice(0, 120),
          lastMessageAt: now,
          vendorUnreadCount: sql`${conversations.vendorUnreadCount} + 1`,
        })
        .where(eq(conversations.id, conversationId));
    } else {
      await db
        .update(conversations)
        .set({
          lastMessageText: preview.slice(0, 120),
          lastMessageAt: now,
          adminUnreadCount: sql`${conversations.adminUnreadCount} + 1`,
        })
        .where(eq(conversations.id, conversationId));
    }
  } else {
    // USER_VENDOR
    if (user.role === 'VENDOR' || user.role === 'STAFF') {
      await db
        .update(conversations)
        .set({
          lastMessageText: preview.slice(0, 120),
          lastMessageAt: now,
          userUnreadCount: sql`${conversations.userUnreadCount} + 1`,
        })
        .where(eq(conversations.id, conversationId));
    } else {
      await db
        .update(conversations)
        .set({
          lastMessageText: preview.slice(0, 120),
          lastMessageAt: now,
          vendorUnreadCount: sql`${conversations.vendorUnreadCount} + 1`,
        })
        .where(eq(conversations.id, conversationId));
    }
  }

  return c.json(
    {
      message: {
        ...created,
        metadata: created.metadataJson ? JSON.parse(created.metadataJson) : null,
      },
    },
    201
  );
}

// Send message (REST route)
chat.post('/conversations/:id/messages', async (c) => {
  const conversationId = Number(c.req.param('id'));
  const body = await c.req.json();
  return handleSendMessage(c, conversationId, body);
});

// Alias POST /api/chat/messages (accepts conversationId in body)
chat.post('/messages', async (c) => {
  const body = await c.req.json();
  const conversationId = Number(body.conversationId || body.conversation_id);
  if (!conversationId) return c.json({ error: 'Thiếu conversationId' }, 400);
  return handleSendMessage(c, conversationId, body);
});

export default chat;
