import { Hono } from 'hono';
import { asc, eq } from 'drizzle-orm';
import type { AppEnv } from '../types';
import { districts, getDb, provinces, wards } from '../db';

const locations = new Hono<AppEnv>();

locations.get('/tree', async (c) => {
  const db = getDb(c.env.DB);
  const [provList, distList, wardList] = await Promise.all([
    db.select().from(provinces).orderBy(asc(provinces.id)),
    db.select().from(districts).orderBy(asc(districts.id)),
    db.select().from(wards).orderBy(asc(wards.id)),
  ]);
  return c.json({
    provinces: provList,
    districts: distList,
    wards: wardList,
  });
});

locations.get('/provinces', async (c) => {
  const db = getDb(c.env.DB);
  const data = await db.select().from(provinces).orderBy(asc(provinces.id));
  return c.json({ provinces: data });
});

locations.get('/districts', async (c) => {
  const provinceId = Number(c.req.query('provinceId') || 0);
  const db = getDb(c.env.DB);
  const data = provinceId
    ? await db.select().from(districts).where(eq(districts.provinceId, provinceId)).orderBy(asc(districts.id))
    : await db.select().from(districts).orderBy(asc(districts.id));
  return c.json({ districts: data });
});

locations.get('/wards', async (c) => {
  const districtId = Number(c.req.query('districtId') || 0);
  const db = getDb(c.env.DB);
  const data = districtId
    ? await db.select().from(wards).where(eq(wards.districtId, districtId)).orderBy(asc(wards.id))
    : await db.select().from(wards).orderBy(asc(wards.id));
  return c.json({ wards: data });
});

export default locations;
