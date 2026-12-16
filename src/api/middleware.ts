import { createMiddleware } from 'hono/factory';
import { getCookie } from 'hono/cookie';
import { eq } from 'drizzle-orm';
import type { AppEnv, UserRole } from '../types';
import { AUTH_COOKIE_NAME, verifyJwt } from '../lib/jwt';
import { getDb, regionalPartners, shops, shopStaffs, users } from '../db';

export const attachUser = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, AUTH_COOKIE_NAME);
  if (!token) {
    c.set('user', null);
    return next();
  }

  const secret = c.env.JWT_SECRET || 'dev-secret-key';
  const payload = await verifyJwt(token, secret);
  if (!payload) {
    c.set('user', null);
    return next();
  }

  const db = getDb(c.env.DB);
  const [userRow] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
  if (!userRow || !userRow.isActive) {
    c.set('user', null);
    return next();
  }

  let shopId: number | null = null;
  let partnerId: number | null = null;
  let staffPermissions: string[] = [];

  if (userRow.role === 'VENDOR') {
    const [shopRow] = await db
      .select({ id: shops.id })
      .from(shops)
      .where(eq(shops.ownerId, userRow.id))
      .limit(1);
    shopId = shopRow?.id ?? null;
  } else if (userRow.role === 'SUB_ADMIN') {
    const [pRow] = await db
      .select({ id: regionalPartners.id })
      .from(regionalPartners)
      .where(eq(regionalPartners.userId, userRow.id))
      .limit(1);
    partnerId = pRow?.id ?? null;
  } else if (userRow.role === 'STAFF') {
    const [staffRow] = await db
      .select()
      .from(shopStaffs)
      .where(eq(shopStaffs.userId, userRow.id))
      .limit(1);
    if (staffRow) {
      shopId = staffRow.shopId;
      try {
        staffPermissions = JSON.parse(staffRow.permissionsJson);
      } catch {
        staffPermissions = ['ORDER', 'CHAT'];
      }
    }
  }

  c.set('user', {
    id: userRow.id,
    email: userRow.email,
    fullName: userRow.fullName,
    phone: userRow.phone,
    role: userRow.role,
    avatarUrl: userRow.avatarUrl,
    provinceId: userRow.provinceId,
    districtId: userRow.districtId,
    wardId: userRow.wardId,
    loyaltyPoints: userRow.loyaltyPoints,
    checkinStreak: userRow.checkinStreak,
    lastCheckinAt: userRow.lastCheckinAt,
    shopId,
    partnerId,
    staffPermissions,
    authProvider: userRow.authProvider,
    googleId: userRow.googleId,
    facebookId: userRow.facebookId,
    emailVerified: userRow.emailVerified,
    hasPassword: Boolean(userRow.passwordHash && userRow.passwordHash.trim()),
  });

  return next();
});

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Vui lòng đăng nhập để tiếp tục' }, 401);
  }
  return next();
});

export function requireRole(...allowedRoles: UserRole[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'Vui lòng đăng nhập để tiếp tục' }, 401);
    }
    if (!allowedRoles.includes(user.role)) {
      return c.json({ error: 'Bạn không có quyền truy cập chức năng này' }, 403);
    }
    return next();
  });
}
