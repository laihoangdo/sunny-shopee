export type UserRole = 'USER' | 'VENDOR' | 'ADMIN';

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
  shopId?: number | null;
}

export interface Bindings {
  DB: D1Database;
  BUCKET: R2Bucket;
  ASSETS?: Fetcher;
  APP_NAME: string;
  JWT_SECRET: string;
  ADMIN_BANK_ID: string;
  ADMIN_BANK_ACCOUNT: string;
  ADMIN_BANK_NAME: string;
}

export interface AppVariables {
  user: AuthUser | null;
}

export type AppEnv = {
  Bindings: Bindings;
  Variables: AppVariables;
};
