import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { requireAuth } from './middleware';

const upload = new Hono<AppEnv>();

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

upload.post('/upload', requireAuth, async (c) => {
  const user = c.get('user')!;
  const formData = await c.req.formData();
  const file = formData.get('file');
  const folder = String(formData.get('folder') || 'general').replace(/[^a-z0-9_-]/gi, '');

  if (!(file instanceof File)) {
    return c.json({ error: 'Không tìm thấy tệp ảnh tải lên' }, 400);
  }
  if (file.size > MAX_FILE_SIZE) {
    return c.json({ error: 'Dung lượng ảnh vượt quá 5MB' }, 400);
  }
  if (!file.type.startsWith('image/')) {
    return c.json({ error: 'Chỉ hỗ trợ định dạng ảnh (WebP, JPEG, PNG)' }, 400);
  }

  const ext = file.type === 'image/webp' ? 'webp' : file.type === 'image/png' ? 'png' : 'jpg';
  const key = `${folder}/${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  await c.env.BUCKET.put(key, await file.arrayBuffer(), {
    httpMetadata: {
      contentType: file.type,
      cacheControl: 'public, max-age=31536000',
    },
  });

  return c.json({
    key,
    url: `/api/media/${key}`,
  });
});

upload.get('/media/*', async (c) => {
  const key = c.req.path.replace(/^\/api\/media\//, '');
  if (!key) return c.notFound();

  const object = await c.env.BUCKET.get(key);
  if (!object) {
    return c.notFound();
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', 'public, max-age=31536000, immutable');

  return new Response(object.body, { headers });
});

export default upload;
