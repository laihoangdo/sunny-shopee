/**
 * SEO Top Ranking Score Formula:
 * Score = (is_pinned * 1000) + (boost_level * 500) + (package_tier * 200) + (local_match_ward * 150) + sales_count
 *
 * Stored `seoScore` in DB captures the static/base component (without viewer's ward match).
 * At query time, if product.wardId === viewerWardId, we add +150 in SQL ORDER BY.
 */
export function calculateBaseSeoScore(params: {
  isPinned: number;
  boostLevel: number;
  boostExpiresAt?: number | null;
  packageTier: number;
  salesCount: number;
}): number {
  const now = Date.now();
  const activeBoost =
    params.boostLevel > 0 && (!params.boostExpiresAt || params.boostExpiresAt > now)
      ? params.boostLevel
      : 0;

  return (
    (params.isPinned ? 1 : 0) * 1000 +
    activeBoost * 500 +
    (params.packageTier || 0) * 200 +
    (params.salesCount || 0)
  );
}

export function buildVietQrUrl(params: {
  bankId: string;
  accountNo: string;
  accountName: string;
  amount: number;
  addInfo: string;
}): string {
  const { bankId, accountNo, accountName, amount, addInfo } = params;
  const query = new URLSearchParams({
    amount: String(Math.max(0, Math.round(amount))),
    addInfo,
    accountName,
  });
  return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNo)}-compact2.png?${query.toString()}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
