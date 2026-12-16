import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { eq } from 'drizzle-orm';
import type { AppEnv, Bindings } from '../../types';
import { getDb, users } from '../../db';
import { AUTH_COOKIE_NAME, signJwt } from '../../lib/jwt';

const oauth = new Hono<AppEnv>();

const OAUTH_STATE_COOKIE = 'oauth_state';

type SocialProvider = 'GOOGLE' | 'FACEBOOK';

interface OAuthProfile {
  providerId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  isFallbackEmail?: boolean;
}

function getBaseUrl(c: { env: Bindings; req: { url: string } }): string {
  const configured = c.env.APP_URL?.trim();
  if (configured && configured.startsWith('http')) {
    return configured.replace(/\/+$/, '');
  }
  return new URL(c.req.url).origin;
}

function getPostLoginRedirect(user: typeof users.$inferSelect): string {
  if (user.role === 'ADMIN') return '/admin';
  if (user.role === 'SUB_ADMIN') return '/partner';
  if (user.role === 'VENDOR' || user.role === 'STAFF') return '/seller';
  if (user.role === 'DRIVER') return '/driver';
  // If social buyer is missing phone or street address, guide them to complete profile
  if (!user.phone?.trim() || !user.addressDetail?.trim()) {
    return '/account/profile?welcome_social=1';
  }
  return '/';
}

/**
 * Shared 3-step OAuth User Upsert & Account Linking logic:
 * 1. Match by provider ID (google_id / facebook_id) -> preserve role & custom R2 avatar.
 * 2. Else match by verified real email -> link provider ID to existing account.
 * 3. Else create new USER with password_hash = NULL & email_verified = 1.
 */
async function upsertOAuthUser(
  db: ReturnType<typeof getDb>,
  provider: SocialProvider,
  profile: OAuthProfile
): Promise<typeof users.$inferSelect> {
  const now = Date.now();
  const normalizedEmail = profile.email.trim().toLowerCase();

  // Step 1: Lookup by provider-specific ID
  const [byProvider] = await db
    .select()
    .from(users)
    .where(
      provider === 'GOOGLE'
        ? eq(users.googleId, profile.providerId)
        : eq(users.facebookId, profile.providerId)
    )
    .limit(1);

  if (byProvider) {
    const hasCustomR2Avatar = Boolean(byProvider.avatarUrl?.startsWith('/api/media/'));
    const nextAvatar =
      !hasCustomR2Avatar && profile.avatarUrl ? profile.avatarUrl : byProvider.avatarUrl;

    const [updated] = await db
      .update(users)
      .set({
        avatarUrl: nextAvatar,
        emailVerified: profile.emailVerified ? 1 : byProvider.emailVerified,
      })
      .where(eq(users.id, byProvider.id))
      .returning();

    return updated || byProvider;
  }

  // Step 2: Lookup by email (only when provider returned a real email)
  if (!profile.isFallbackEmail && normalizedEmail && !normalizedEmail.endsWith('@social.local')) {
    const [byEmail] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (byEmail) {
      const [linked] = await db
        .update(users)
        .set({
          ...(provider === 'GOOGLE'
            ? { googleId: profile.providerId }
            : { facebookId: profile.providerId }),
          avatarUrl: byEmail.avatarUrl || profile.avatarUrl,
          emailVerified: 1,
        })
        .where(eq(users.id, byEmail.id))
        .returning();

      return linked || byEmail;
    }
  }

  // Step 3: Create brand-new social USER (no local password set; '' stays D1-safe with existing NOT NULL schema)
  const [created] = await db
    .insert(users)
    .values({
      email: normalizedEmail,
      passwordHash: '',
      fullName: profile.name?.trim() || (provider === 'GOOGLE' ? 'Người dùng Google' : 'Người dùng Facebook'),
      phone: null,
      avatarUrl: profile.avatarUrl,
      role: 'USER',
      provinceId: 1,
      districtId: 1,
      wardId: 1,
      addressDetail: '',
      authProvider: provider,
      googleId: provider === 'GOOGLE' ? profile.providerId : null,
      facebookId: provider === 'FACEBOOK' ? profile.providerId : null,
      emailVerified: 1,
      loyaltyPoints: 500, // Welcome bonus Xu
      checkinStreak: 0,
      driverStatus: 'NONE',
      isActive: 1,
      createdAt: now,
    })
    .returning();

  return created;
}

async function issueSessionAndRedirect(c: any, user: typeof users.$inferSelect) {
  if (!user.isActive) {
    return c.redirect('/login?error=account_locked', 302);
  }

  const token = await signJwt(
    { sub: user.id, email: user.email, role: user.role as any },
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

  return c.redirect(getPostLoginRedirect(user), 302);
}

// =========================================================================
// 1. GOOGLE OAUTH 2.0 (AUTHORIZATION CODE FLOW)
// =========================================================================
oauth.get('/google', (c) => {
  const clientId = c.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return c.redirect('/login?error=oauth_not_configured&provider=google', 302);
  }

  const state = crypto.randomUUID();
  const isHttps = c.req.url.startsWith('https://');
  setCookie(c, OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: 600,
  });

  const redirectUri = `${getBaseUrl(c)}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });

  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`, 302);
});

oauth.get('/google/callback', async (c) => {
  const oauthErr = c.req.query('error');
  const code = c.req.query('code') || '';
  const state = c.req.query('state') || '';
  const savedState = getCookie(c, OAUTH_STATE_COOKIE);
  deleteCookie(c, OAUTH_STATE_COOKIE, { path: '/' });

  if (oauthErr) {
    return c.redirect('/login?error=oauth_cancelled', 302);
  }
  if (!code || !state || !savedState || state !== savedState) {
    return c.redirect('/login?error=oauth_state_invalid', 302);
  }

  const clientId = c.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return c.redirect('/login?error=oauth_not_configured&provider=google', 302);
  }

  try {
    const redirectUri = `${getBaseUrl(c)}/api/auth/google/callback`;

    // Exchange authorization code for access_token
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });

    const tokenJson: any = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenJson.access_token) {
      return c.redirect('/login?error=oauth_failed', 302);
    }

    // Fetch Google userinfo
    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const info: any = await infoRes.json().catch(() => ({}));
    if (!infoRes.ok || !info.sub) {
      return c.redirect('/login?error=oauth_failed', 302);
    }

    const email = info.email
      ? String(info.email).trim().toLowerCase()
      : `google_${info.sub}@social.local`;

    const db = getDb(c.env.DB);
    const user = await upsertOAuthUser(db, 'GOOGLE', {
      providerId: String(info.sub),
      name: String(info.name || email.split('@')[0]),
      email,
      avatarUrl: info.picture ? String(info.picture) : null,
      emailVerified: Boolean(info.email_verified ?? true),
      isFallbackEmail: !info.email,
    });

    return issueSessionAndRedirect(c, user);
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    return c.redirect('/login?error=oauth_failed', 302);
  }
});

// =========================================================================
// 2. FACEBOOK OAUTH 2.0 (AUTHORIZATION CODE FLOW)
// =========================================================================
oauth.get('/facebook', (c) => {
  const appId = c.env.FACEBOOK_APP_ID?.trim();
  const appSecret = c.env.FACEBOOK_APP_SECRET?.trim();
  if (!appId || !appSecret) {
    return c.redirect('/login?error=oauth_not_configured&provider=facebook', 302);
  }

  const state = crypto.randomUUID();
  const isHttps = c.req.url.startsWith('https://');
  setCookie(c, OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: 600,
  });

  const redirectUri = `${getBaseUrl(c)}/api/auth/facebook/callback`;
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'email,public_profile',
    state,
  });

  return c.redirect(`https://www.facebook.com/v20.0/dialog/oauth?${params.toString()}`, 302);
});

oauth.get('/facebook/callback', async (c) => {
  const oauthErr = c.req.query('error');
  const code = c.req.query('code') || '';
  const state = c.req.query('state') || '';
  const savedState = getCookie(c, OAUTH_STATE_COOKIE);
  deleteCookie(c, OAUTH_STATE_COOKIE, { path: '/' });

  if (oauthErr) {
    return c.redirect('/login?error=oauth_cancelled', 302);
  }
  if (!code || !state || !savedState || state !== savedState) {
    return c.redirect('/login?error=oauth_state_invalid', 302);
  }

  const appId = c.env.FACEBOOK_APP_ID?.trim();
  const appSecret = c.env.FACEBOOK_APP_SECRET?.trim();
  if (!appId || !appSecret) {
    return c.redirect('/login?error=oauth_not_configured&provider=facebook', 302);
  }

  try {
    const redirectUri = `${getBaseUrl(c)}/api/auth/facebook/callback`;
    const tokenParams = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      redirect_uri: redirectUri,
      code,
    });

    const tokenRes = await fetch(
      `https://graph.facebook.com/v20.0/oauth/access_token?${tokenParams.toString()}`
    );
    const tokenJson: any = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenJson.access_token) {
      return c.redirect('/login?error=oauth_failed', 302);
    }

    const meParams = new URLSearchParams({
      fields: 'id,name,email,picture.type(large)',
      access_token: tokenJson.access_token,
    });
    const meRes = await fetch(`https://graph.facebook.com/me?${meParams.toString()}`);
    const profile: any = await meRes.json().catch(() => ({}));
    if (!meRes.ok || !profile.id) {
      return c.redirect('/login?error=oauth_failed', 302);
    }

    const fbId = String(profile.id);
    const hasRealEmail = Boolean(profile.email && String(profile.email).includes('@'));
    const email = hasRealEmail
      ? String(profile.email).trim().toLowerCase()
      : `fb_${fbId}@social.local`;
    const avatarUrl = profile.picture?.data?.url ? String(profile.picture.data.url) : null;

    const db = getDb(c.env.DB);
    const user = await upsertOAuthUser(db, 'FACEBOOK', {
      providerId: fbId,
      name: String(profile.name || 'Người dùng Facebook'),
      email,
      avatarUrl,
      emailVerified: hasRealEmail,
      isFallbackEmail: !hasRealEmail,
    });

    return issueSessionAndRedirect(c, user);
  } catch (err) {
    console.error('Facebook OAuth callback error:', err);
    return c.redirect('/login?error=oauth_failed', 302);
  }
});

export default oauth;
