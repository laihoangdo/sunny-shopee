import { Hono } from 'hono';
import { setCookie, deleteCookie } from 'hono/cookie';
import { eq } from 'drizzle-orm';
import type { AppEnv } from '../types';
import { getDb, shops, shopStaffs, subscriptionPlans, users } from '../db';
import { hashPassword, verifyPassword } from '../lib/crypto';
import { AUTH_COOKIE_NAME, signJwt } from '../lib/jwt';
import { slugify } from '../lib/seo';

const auth = new Hono<AppEnv>();

function getRedirectPath(role: string): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'SUB_ADMIN') return '/partner';
  if (role === 'VENDOR' || role === 'STAFF') return '/seller';
  if (role === 'DRIVER') return '/driver';
  return '/';
}

auth.post('/login', async (c) => {
  const body = await c.req.json<{ email?: string; password?: string }>();
  const email = body.email?.trim().toLowerCase();
  const password = body.password || '';

  if (!email || !password) {
    return c.json({ error: 'Vui lòng nhập đầy đủ email và mật khẩu' }, 400);
  }

  const db = getDb(c.env.DB);
  const [userRow] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!userRow) {
    return c.json({ error: 'Email hoặc mật khẩu không chính xác' }, 401);
  }
  if (!userRow.isActive) {
    return c.json({ error: 'Tài khoản của bạn đang bị khóa. Vui lòng liên hệ Admin.' }, 403);
  }

  if (!userRow.passwordHash || !userRow.passwordHash.trim()) {
    return c.json(
      {
        error:
          'Tài khoản này đăng nhập bằng Google/Facebook và chưa có mật khẩu. Vui lòng chọn "Tiếp tục với Google/Facebook" hoặc tạo mật khẩu trong Hồ sơ cá nhân!',
      },
      401
    );
  }

  const valid = await verifyPassword(password, userRow.passwordHash);
  if (!valid) {
    return c.json({ error: 'Email hoặc mật khẩu không chính xác' }, 401);
  }

  let shopId: number | null = null;
  let staffPermissions: string[] = [];
  if (userRow.role === 'VENDOR') {
    const [shopRow] = await db
      .select({ id: shops.id })
      .from(shops)
      .where(eq(shops.ownerId, userRow.id))
      .limit(1);
    shopId = shopRow?.id ?? null;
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

  const token = await signJwt(
    { sub: userRow.id, email: userRow.email, role: userRow.role as any },
    c.env.JWT_SECRET || 'dev-secret-key'
  );

  const isHttps = c.req.url.startsWith('https://');
  setCookie(c, AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });

  return c.json({
    user: {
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
      staffPermissions,
    },
    redirectTo: getRedirectPath(userRow.role),
  });
});

auth.post('/register', async (c) => {
  const body = await c.req.json<{
    email?: string;
    password?: string;
    fullName?: string;
    phone?: string;
    role?: 'USER' | 'VENDOR' | 'DRIVER';
    shopName?: string;
    provinceId?: number;
    districtId?: number;
    wardId?: number;
    addressDetail?: string;
  }>();

  const email = body.email?.trim().toLowerCase();
  const password = body.password || '';
  const fullName = body.fullName?.trim();
  const role =
    body.role === 'VENDOR' ? 'VENDOR' : body.role === 'DRIVER' ? 'DRIVER' : 'USER';

  if (!email || !password || !fullName) {
    return c.json({ error: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu' }, 400);
  }
  if (password.length < 6) {
    return c.json({ error: 'Mật khẩu phải có ít nhất 6 ký tự' }, 400);
  }

  const db = getDb(c.env.DB);
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    return c.json({ error: 'Email này đã được đăng ký' }, 409);
  }

  const now = Date.now();
  const passwordHash = await hashPassword(password);
  const provinceId = body.provinceId || 1;
  const districtId = body.districtId || 1;
  const wardId = body.wardId || 1;

  const [createdUser] = await db
    .insert(users)
    .values({
      email,
      passwordHash,
      fullName,
      phone: body.phone?.trim() || null,
      role,
      provinceId,
      districtId,
      wardId,
      addressDetail: body.addressDetail?.trim() || '',
      driverStatus: role === 'DRIVER' ? 'PENDING' : 'NONE',
      isActive: 1,
      createdAt: now,
    })
    .returning();

  let shopId: number | null = null;
  if (role === 'VENDOR') {
    const [freePlan] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.code, 'FREE'))
      .limit(1);
    const planId = freePlan?.id ?? 1;
    const shopName = body.shopName?.trim() || `Tạp Hóa ${fullName}`;
    const [createdShop] = await db
      .insert(shops)
      .values({
        ownerId: createdUser.id,
        name: shopName,
        slug: `${slugify(shopName)}-${createdUser.id}`,
        description: 'Cửa hàng tạp hóa địa phương giao nhanh tận nhà.',
        phone: body.phone?.trim() || '0900000000',
        provinceId,
        districtId,
        wardId,
        addressDetail: body.addressDetail?.trim() || 'Trung tâm Xã',
        planId,
        maxProducts: freePlan?.maxProducts ?? 10,
        boostCredits: freePlan?.boostCreditsIncluded ?? 0,
        broadcastCredits: freePlan?.broadcastCreditsIncluded ?? 0,
        packageTier: freePlan?.tierLevel ?? 0,
        isPinned: 0,
        kycStatus: 'PENDING',
        createdAt: now,
      })
      .returning();
    shopId = createdShop.id;
  }

  const token = await signJwt(
    { sub: createdUser.id, email: createdUser.email, role: createdUser.role as any },
    c.env.JWT_SECRET || 'dev-secret-key'
  );

  const isHttps = c.req.url.startsWith('https://');
  setCookie(c, AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });

  return c.json(
    {
      user: {
        id: createdUser.id,
        email: createdUser.email,
        fullName: createdUser.fullName,
        phone: createdUser.phone,
        role: createdUser.role,
        avatarUrl: createdUser.avatarUrl,
        provinceId: createdUser.provinceId,
        districtId: createdUser.districtId,
        wardId: createdUser.wardId,
        loyaltyPoints: createdUser.loyaltyPoints,
        shopId,
      },
      redirectTo: getRedirectPath(createdUser.role),
    },
    201
  );
});

auth.post('/logout', (c) => {
  deleteCookie(c, AUTH_COOKIE_NAME, { path: '/' });
  return c.json({ ok: true });
});

auth.get('/me', (c) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ user: null });
  }
  return c.json({ user, redirectTo: getRedirectPath(user.role) });
});

export default auth;
