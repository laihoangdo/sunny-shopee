import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { requireAuth } from './middleware';

const upload = new Hono<AppEnv>();

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB for images & voice notes

upload.post('/upload', requireAuth, async (c) => {
  const user = c.get('user')!;
  const formData = await c.req.formData();
  const file = formData.get('file');
  const folder = String(formData.get('folder') || 'general').replace(/[^a-z0-9_-]/gi, '');

  if (!(file instanceof File)) {
    return c.json({ error: 'Không tìm thấy tệp tải lên' }, 400);
  }
  if (file.size > MAX_FILE_SIZE) {
    return c.json({ error: 'Dung lượng tệp vượt quá 10MB' }, 400);
  }
  const isImage = file.type.startsWith('image/');
  const isAudio = file.type.startsWith('audio/');
  if (!isImage && !isAudio) {
    return c.json({ error: 'Chỉ hỗ trợ ảnh (WebP/JPEG/PNG) hoặc ghi âm giọng nói (WebM/MP3/OGG)' }, 400);
  }

  let ext = 'bin';
  if (file.type === 'image/webp') ext = 'webp';
  else if (file.type === 'image/png') ext = 'png';
  else if (isImage) ext = 'jpg';
  else if (file.type.includes('webm')) ext = 'webm';
  else if (file.type.includes('mpeg') || file.type.includes('mp3')) ext = 'mp3';
  else if (file.type.includes('ogg')) ext = 'ogg';
  else ext = 'm4a';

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
