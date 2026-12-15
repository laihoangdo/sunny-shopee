import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { AppEnv } from './types';
import { attachUser } from './api/middleware';
import auth from './api/auth';
import locations from './api/locations';
import marketplace from './api/marketplace';
import cart from './api/cart';
import ordersApi from './api/orders';
import seller from './api/seller';
import admin from './api/admin';
import chat from './api/chat';
import upload from './api/upload';

const app = new Hono<AppEnv>();

app.use(
  '/api/*',
  cors({
    origin: (origin) => origin || '*',
    credentials: true,
  })
);

app.use('/api/*', attachUser);

app.get('/api/health', (c) =>
  c.json({
    status: 'ok',
    app: c.env.APP_NAME || 'Chợ Xã',
    timestamp: Date.now(),
  })
);

app.route('/api/auth', auth);
app.route('/api/locations', locations);
app.route('/api/marketplace', marketplace);
app.route('/api/cart', cart);
app.route('/api/orders', ordersApi);
app.route('/api/seller', seller);
app.route('/api/admin', admin);
app.route('/api/chat', chat);
app.route('/api', upload);

app.onError((err, c) => {
  console.error('Worker Error:', err);
  return c.json({ error: err.message || 'Lỗi máy chủ nội bộ' }, 500);
});

// Fallback to static SPA assets served by Cloudflare Workers Assets
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text('Not Found', 404);
});

export default app;
