const HOME_TTL_SECONDS = 90;

export function homeCacheKey(provinceId: number, districtId: number, wardId: number): string {
  return `home:p${provinceId}:d${districtId}:w${wardId}`;
}

export async function getHomeCache(
  kv: KVNamespace | undefined,
  provinceId: number,
  districtId: number,
  wardId: number
): Promise<any | null> {
  if (!kv) return null;
  try {
    const key = homeCacheKey(provinceId, districtId, wardId);
    const raw = await kv.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function setHomeCache(
  kv: KVNamespace | undefined,
  provinceId: number,
  districtId: number,
  wardId: number,
  data: any
): Promise<void> {
  if (!kv) return;
  try {
    const key = homeCacheKey(provinceId, districtId, wardId);
    await kv.put(key, JSON.stringify(data), { expirationTtl: HOME_TTL_SECONDS });
  } catch {
    // ignore KV write errors in local dev if unbound
  }
}

export async function invalidateWardCache(
  kv: KVNamespace | undefined,
  provinceId?: number | null,
  districtId?: number | null,
  wardId?: number | null
): Promise<void> {
  if (!kv) return;
  try {
    const keys = [
      homeCacheKey(provinceId || 0, districtId || 0, wardId || 0),
      homeCacheKey(provinceId || 0, districtId || 0, 0),
      homeCacheKey(0, 0, 0),
    ];
    await Promise.all(keys.map((k) => kv.delete(k)));
  } catch {
    // ignore
  }
}
