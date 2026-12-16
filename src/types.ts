export type UserRole = 'USER' | 'VENDOR' | 'ADMIN' | 'DRIVER' | 'STAFF' | 'SUB_ADMIN';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  avatarUrl: string | null;
  provinceId: number | null;
  districtId: number | null;
  wardId: number | null;
  loyaltyPoints?: number;
  checkinStreak?: number;
  lastCheckinAt?: number | null;
  shopId?: number | null;
  partnerId?: number | null;
  staffPermissions?: string[];
  authProvider?: 'LOCAL' | 'GOOGLE' | 'FACEBOOK';
  googleId?: string | null;
  facebookId?: string | null;
  emailVerified?: number;
  hasPassword?: boolean;
}

export interface Bindings {
  DB: D1Database;
  BUCKET: R2Bucket;
  CACHE_KV?: KVNamespace;
  ASSETS?: Fetcher;
  APP_NAME: string;
  APP_URL?: string;
  JWT_SECRET: string;
  PAYMENT_WEBHOOK_SECRET: string;
  ADMIN_BANK_ID: string;
  ADMIN_BANK_ACCOUNT: string;
  ADMIN_BANK_NAME: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  FACEBOOK_APP_ID?: string;
  FACEBOOK_APP_SECRET?: string;
}

export interface AppVariables {
  user: AuthUser | null;
}

export type AppEnv = {
  Bindings: Bindings;
  Variables: AppVariables;
};
