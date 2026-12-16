import { and, eq } from 'drizzle-orm';
import {
  getDb,
  marketPlatforms,
  products,
  productVariants,
  shopMarketplaceConnections,
} from '../../db';

export type ShopeeEnvMode = 'MOCK_DEMO' | 'SANDBOX' | 'LIVE';

export interface ShopeeApiConfig {
  SHOPEE_PARTNER_ID: string;
  SHOPEE_PARTNER_KEY: string;
  SHOPEE_ENV: ShopeeEnvMode;
}

export interface RemoteShopeeModel {
  model_id: string;
  model_name: string;
  model_sku: string;
  price: number;
  stock: number;
}

export interface RemoteShopeeProduct {
  item_id: string;
  item_name: string;
  description: string;
  price: number;
  original_price: number;
  stock: number;
  image_url: string;
  item_sku: string;
  models: RemoteShopeeModel[];
}

export function getShopeeBaseHost(env: ShopeeEnvMode): string {
  if (env === 'LIVE') return 'https://partner.shopeemobile.com';
  return 'https://partner.test-stable.shopeemobile.com';
}

export function parseShopeeConfig(rawJson: string | null | undefined): ShopeeApiConfig {
  try {
    const parsed = JSON.parse(rawJson || '{}');
    const envRaw = String(parsed.SHOPEE_ENV || 'MOCK_DEMO').toUpperCase();
    const SHOPEE_ENV: ShopeeEnvMode =
      envRaw === 'LIVE' ? 'LIVE' : envRaw === 'SANDBOX' ? 'SANDBOX' : 'MOCK_DEMO';
    return {
      SHOPEE_PARTNER_ID: String(parsed.SHOPEE_PARTNER_ID || '').trim(),
      SHOPEE_PARTNER_KEY: String(parsed.SHOPEE_PARTNER_KEY || '').trim(),
      SHOPEE_ENV,
    };
  } catch {
    return { SHOPEE_PARTNER_ID: '', SHOPEE_PARTNER_KEY: '', SHOPEE_ENV: 'MOCK_DEMO' };
  }
}

export function isEffectiveMockMode(config: ShopeeApiConfig): boolean {
  return (
    config.SHOPEE_ENV === 'MOCK_DEMO' ||
    !config.SHOPEE_PARTNER_ID ||
    !config.SHOPEE_PARTNER_KEY
  );
}

/**
 * Shopee Open Platform API v2 HMAC-SHA256 Signer using Cloudflare Web Crypto API.
 * - Public API base string: partner_id + api_path + timestamp
 * - Shop API base string:   partner_id + api_path + timestamp + access_token + shop_id
 */
export async function signShopeeHmacSha256(
  partnerKey: string,
  baseString: string
): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(partnerKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signatureBuffer = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    encoder.encode(baseString)
  );
  return Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function getShopeePlatformAndConfig(db: ReturnType<typeof getDb>) {
  const [platform] = await db
    .select()
    .from(marketPlatforms)
    .where(eq(marketPlatforms.code, 'SHOPEE'))
    .limit(1);
  const config = parseShopeeConfig(platform?.apiConfigJson);
  return { platform: platform || null, config };
}

export function extractShopNameFromUrl(url: string): string {
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`);
    const seg = u.pathname.split('/').filter(Boolean)[0];
    if (seg && seg.length > 1) {
      return seg.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    }
  } catch {
    // ignore
  }
  return 'Shopee Official Store';
}

export async function buildShopeeOAuthUrl(params: {
  config: ShopeeApiConfig;
  origin: string;
  localShopId: number;
  externalShopUrl: string;
}) {
  const { config, origin, localShopId, externalShopUrl } = params;
  const path = '/api/v2/shop/auth_partner';
  const timestamp = Math.floor(Date.now() / 1000);
  const mockMode = isEffectiveMockMode(config);
  const partnerId = mockMode ? config.SHOPEE_PARTNER_ID || '2008899' : config.SHOPEE_PARTNER_ID;
  const partnerKey = mockMode
    ? config.SHOPEE_PARTNER_KEY || 'demo_shopee_partner_secret_key_choxa'
    : config.SHOPEE_PARTNER_KEY;

  const baseString = `${partnerId}${path}${timestamp}`;
  const sign = await signShopeeHmacSha256(partnerKey, baseString);

  const callbackUrl = `${origin}/api/shopee/callback?local_shop_id=${localShopId}&shop_url=${encodeURIComponent(externalShopUrl)}`;

  if (mockMode) {
    const demoUrl = `${origin}/shopee-oauth-demo?local_shop_id=${localShopId}&shop_url=${encodeURIComponent(externalShopUrl)}&partner_id=${encodeURIComponent(partnerId)}&timestamp=${timestamp}&sign=${sign}&redirect=${encodeURIComponent(callbackUrl)}`;
    return {
      authUrl: demoUrl,
      mode: 'MOCK_DEMO' as const,
      partnerId,
      timestamp,
      sign,
    };
  }

  const host = getShopeeBaseHost(config.SHOPEE_ENV);
  const authUrl = `${host}${path}?partner_id=${encodeURIComponent(partnerId)}&timestamp=${timestamp}&sign=${sign}&redirect=${encodeURIComponent(callbackUrl)}`;
  return {
    authUrl,
    mode: config.SHOPEE_ENV,
    partnerId,
    timestamp,
    sign,
  };
}

export async function exchangeShopeeAuthCode(params: {
  config: ShopeeApiConfig;
  code: string;
  externalShopId: string;
  externalShopUrl: string;
}) {
  const { config, code, externalShopId, externalShopUrl } = params;
  const now = Date.now();

  if (isEffectiveMockMode(config) || code.startsWith('MOCK_CODE_')) {
    const shopName = extractShopNameFromUrl(externalShopUrl);
    return {
      accessToken: `sp_mock_at_${externalShopId}_${now.toString(36)}`,
      refreshToken: `sp_mock_rt_${externalShopId}_${now.toString(36)}`,
      tokenExpiresAt: now + 4 * 3600 * 1000,
      externalShopName: `${shopName} (Shopee)`,
    };
  }

  const host = getShopeeBaseHost(config.SHOPEE_ENV);
  const path = '/api/v2/auth/token/get';
  const timestamp = Math.floor(now / 1000);
  const sign = await signShopeeHmacSha256(
    config.SHOPEE_PARTNER_KEY,
    `${config.SHOPEE_PARTNER_ID}${path}${timestamp}`
  );

  const res = await fetch(
    `${host}${path}?partner_id=${config.SHOPEE_PARTNER_ID}&timestamp=${timestamp}&sign=${sign}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        shop_id: Number(externalShopId),
        partner_id: Number(config.SHOPEE_PARTNER_ID),
      }),
    }
  );
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new Error(data.message || data.error || 'Không thể lấy Access Token từ Shopee Open API');
  }

  return {
    accessToken: String(data.access_token || ''),
    refreshToken: String(data.refresh_token || ''),
    tokenExpiresAt: now + Number(data.expire_in || 14400) * 1000,
    externalShopName: extractShopNameFromUrl(externalShopUrl),
  };
}

export async function refreshShopeeToken(params: {
  config: ShopeeApiConfig;
  refreshToken: string;
  externalShopId: string;
}) {
  const { config, refreshToken, externalShopId } = params;
  const now = Date.now();

  if (isEffectiveMockMode(config) || refreshToken.startsWith('sp_mock_rt_')) {
    return {
      accessToken: `sp_mock_at_${externalShopId}_${now.toString(36)}`,
      refreshToken: `sp_mock_rt_${externalShopId}_${now.toString(36)}`,
      tokenExpiresAt: now + 4 * 3600 * 1000,
    };
  }

  const host = getShopeeBaseHost(config.SHOPEE_ENV);
  const path = '/api/v2/auth/access_token/get';
  const timestamp = Math.floor(now / 1000);
  const sign = await signShopeeHmacSha256(
    config.SHOPEE_PARTNER_KEY,
    `${config.SHOPEE_PARTNER_ID}${path}${timestamp}`
  );

  const res = await fetch(
    `${host}${path}?partner_id=${config.SHOPEE_PARTNER_ID}&timestamp=${timestamp}&sign=${sign}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refresh_token: refreshToken,
        shop_id: Number(externalShopId),
        partner_id: Number(config.SHOPEE_PARTNER_ID),
      }),
    }
  );
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new Error(data.message || data.error || 'Không thể làm mới Shopee Refresh Token');
  }

  return {
    accessToken: String(data.access_token || ''),
    refreshToken: String(data.refresh_token || refreshToken),
    tokenExpiresAt: now + Number(data.expire_in || 14400) * 1000,
  };
}

// 20 Realistic Grocery / FMCG Demo Products for MOCK_DEMO Shopee Store
const MOCK_SHOPEE_CATALOG: Array<{
  suffix: string;
  name: string;
  price: number;
  orig: number;
  stock: number;
  img: string;
  desc: string;
  variants?: Array<{ name: string; price: number; stock: number }>;
}> = [
  {
    suffix: '01',
    name: 'Gạo ST25 Ông Cua Sóc Trăng Chính Hãng Túi 5kg (Vụ Mới)',
    price: 185000,
    orig: 215000,
    stock: 48,
    img: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80',
    desc: 'Gạo ST25 thơm dẻo, cơm ngọt mềm, hàng chuẩn đại lý cấp 1.',
    variants: [
      { name: 'Túi 5kg', price: 185000, stock: 30 },
      { name: 'Bao 10kg', price: 360000, stock: 18 },
    ],
  },
  {
    suffix: '02',
    name: 'Thùng 30 Gói Mì Hảo Hảo Tôm Chua Cay Acecook 75g',
    price: 118000,
    orig: 135000,
    stock: 65,
    img: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=600&q=80',
    desc: 'Mì Hảo Hảo tôm chua cay quốc dân, date mới nhất tháng này.',
  },
  {
    suffix: '03',
    name: 'Thùng 48 Hộp Sữa Tươi Tiệt Trùng TH True Milk Ít Đường 180ml',
    price: 359000,
    orig: 395000,
    stock: 22,
    img: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=600&q=80',
    desc: 'Sữa tươi sạch 100% từ trang trại TH, tốt cho cả gia đình.',
    variants: [
      { name: 'Ít đường (Thùng 48)', price: 359000, stock: 14 },
      { name: 'Không đường (Thùng 48)', price: 359000, stock: 8 },
    ],
  },
  {
    suffix: '04',
    name: 'Nước Mắm Cốt Phú Quốc Khải Hoàn 40 Độ Đạm Chai 500ml',
    price: 82000,
    orig: 98000,
    stock: 40,
    img: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600&q=80',
    desc: 'Ủ chượp truyền thống từ cá cơm tươi Phú Quốc, vị đậm đà tự nhiên.',
  },
  {
    suffix: '05',
    name: 'Dầu Ăn Thực Vật Neptune Light Can 2 Lít (Tặng Chai 400ml)',
    price: 112000,
    orig: 129000,
    stock: 36,
    img: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=600&q=80',
    desc: 'Dầu ăn giảm hấp thụ cholesterol, chiên xào giòn ngon.',
  },
  {
    suffix: '06',
    name: 'Thùng 24 Lon Nước Ngọt Coca-Cola Nguyên Bản 320ml',
    price: 192000,
    orig: 220000,
    stock: 54,
    img: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&q=80',
    desc: 'Coca-Cola giải khát cực đã, thích hợp tiệc gia đình.',
  },
  {
    suffix: '07',
    name: 'Nước Giặt OMO Matic Bền Đẹp Cửa Trên Túi 3.6kg',
    price: 174000,
    orig: 205000,
    stock: 28,
    img: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?w=600&q=80',
    desc: 'Đánh bay vết bẩn cứng đầu chỉ trong 1 lần giặt, lưu hương lâu.',
    variants: [
      { name: 'Cửa trên 3.6kg', price: 174000, stock: 16 },
      { name: 'Cửa trước 3.6kg', price: 189000, stock: 12 },
    ],
  },
  {
    suffix: '08',
    name: 'Nước Rửa Chén Sunlight Chanh 100 Thiên Nhiên Can 3.6kg',
    price: 96000,
    orig: 115000,
    stock: 41,
    img: 'https://images.unsplash.com/photo-1585421514738-01798e348b17?w=600&q=80',
    desc: 'Sạch nhanh dầu mỡ cứng đầu, dịu nhẹ an toàn cho da tay.',
  },
  {
    suffix: '09',
    name: 'Cà Phê Hòa Tan G7 3in1 Trung Nguyên Hộp 50 Gói',
    price: 145000,
    orig: 168000,
    stock: 33,
    img: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=600&q=80',
    desc: 'Hương vị cà phê đậm đà năng lượng mỗi sáng.',
  },
  {
    suffix: '10',
    name: 'Lốc 10 Cuộn Giấy Vệ Sinh Bless You À La Vie 3 Lớp Không Lõi',
    price: 75000,
    orig: 89000,
    stock: 60,
    img: 'https://images.unsplash.com/photo-1584556812952-905ffd0c611a?w=600&q=80',
    desc: '100% bột giấy nguyên chất, mềm mịn và dai tự nhiên.',
  },
  {
    suffix: '11',
    name: 'Thùng 24 Lon Bia Heineken Silver Nhẹ Êm 330ml',
    price: 445000,
    orig: 480000,
    stock: 19,
    img: 'https://images.unsplash.com/photo-1608270586620-248524c67de9?w=600&q=80',
    desc: 'Bia Heineken Silver ướp lạnh cực ngon, hàng chính hãng.',
  },
  {
    suffix: '12',
    name: 'Bánh ChocoPie Orion Hộp 12 Cái (396g) Thơm Ngon',
    price: 54000,
    orig: 62000,
    stock: 72,
    img: 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=600&q=80',
    desc: 'Bánh phủ socola nhân marshmallow mềm mịn cả nhà yêu thích.',
  },
  {
    suffix: '13',
    name: 'Hạt Nêm Knorr Thịt Thăn Xương Ống & Tủy Gói 900g',
    price: 72000,
    orig: 84000,
    stock: 45,
    img: 'https://images.unsplash.com/photo-1532336414038-cf19250c5757?w=600&q=80',
    desc: 'Ngọt thanh tự nhiên từ xương ống hầm nhiều giờ.',
  },
  {
    suffix: '14',
    name: 'Tương Ớt Chin-su Cay Đậm Đà Chai Lớn 500g',
    price: 26000,
    orig: 32000,
    stock: 90,
    img: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600&q=80',
    desc: 'Chấm gì cũng ngon — phở, đồ chiên rán, hải sản.',
  },
  {
    suffix: '15',
    name: 'Sữa Đặc Có Đường Ông Thọ Đỏ Vinamilk Lon 380g (Lốc 3 Lon)',
    price: 74000,
    orig: 85000,
    stock: 52,
    img: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=600&q=80',
    desc: 'Sữa đặc sánh mịn pha cà phê, chấm bánh mì hoặc làm sữa chua.',
  },
  {
    suffix: '16',
    name: 'Nước Xả Vải Comfort Đậm Đặc Hương Ban Mai Túi 3.2 Lít',
    price: 182000,
    orig: 215000,
    stock: 27,
    img: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?w=600&q=80',
    desc: 'Khử mùi ẩm mốc ngày mưa, thơm mát suốt 100 giờ.',
  },
  {
    suffix: '17',
    name: 'Trà Xanh Không Độ Vị Chanh Chai 455ml (Thùng 24 Chai)',
    price: 186000,
    orig: 216000,
    stock: 34,
    img: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=600&q=80',
    desc: 'Chiết xuất lá trà xanh Thái Nguyên giàu EGCG giải nhiệt.',
  },
  {
    suffix: '18',
    name: 'Đường Tinh Luyện Biên Hòa Pure Gói 1kg (Combo 2 Gói)',
    price: 56000,
    orig: 66000,
    stock: 58,
    img: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=80',
    desc: 'Đường mía tinh khiết không chất tẩy trắng, ngọt thanh.',
  },
  {
    suffix: '19',
    name: 'Dầu Gội Clear Mát Lạnh Bạc Hà Chai 630g',
    price: 158000,
    orig: 185000,
    stock: 25,
    img: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=600&q=80',
    desc: 'Sạch gàu tức thì với tinh chất bạc hà mát lạnh sảng khoái.',
  },
  {
    suffix: '20',
    name: 'Xúc Xích Tiệt Trùng Vissan Heo Gói 5 Cây (Combo 4 Gói)',
    price: 88000,
    orig: 104000,
    stock: 44,
    img: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=80',
    desc: 'Xúc xích heo thơm ngon bổ dưỡng, tiện lợi cho bữa sáng nhanh.',
  },
];

export async function fetchShopeeRemoteProducts(params: {
  config: ShopeeApiConfig;
  connection: typeof shopMarketplaceConnections.$inferSelect;
}): Promise<RemoteShopeeProduct[]> {
  const { config, connection } = params;

  if (isEffectiveMockMode(config) || connection.accessToken.startsWith('sp_mock_at_')) {
    const baseNum = Number(connection.externalShopId.replace(/\D/g, '').slice(-4)) || 1000;
    return MOCK_SHOPEE_CATALOG.map((item, idx) => {
      const itemId = `${baseNum}${String(idx + 1).padStart(4, '0')}`;
      const models: RemoteShopeeModel[] = (item.variants || [
        { name: 'Phân loại chuẩn', price: item.price, stock: item.stock },
      ]).map((v, mIdx) => ({
        model_id: `${itemId}${mIdx + 1}`,
        model_name: v.name,
        model_sku: `SP-${item.suffix}-${mIdx + 1}`,
        price: v.price,
        stock: v.stock,
      }));

      return {
        item_id: itemId,
        item_name: item.name,
        description: item.desc,
        price: item.price,
        original_price: item.orig,
        stock: models.reduce((s, m) => s + m.stock, 0),
        image_url: item.img,
        item_sku: `SP-${item.suffix}`,
        models,
      };
    });
  }

  // LIVE / SANDBOX Shopee Open Platform API v2 Calls
  const host = getShopeeBaseHost(config.SHOPEE_ENV);
  const partnerId = config.SHOPEE_PARTNER_ID;
  const partnerKey = config.SHOPEE_PARTNER_KEY;
  const accessToken = connection.accessToken;
  const shopId = connection.externalShopId;

  const signedGet = async (path: string, extraQuery: string) => {
    const ts = Math.floor(Date.now() / 1000);
    const sign = await signShopeeHmacSha256(
      partnerKey,
      `${partnerId}${path}${ts}${accessToken}${shopId}`
    );
    const url = `${host}${path}?partner_id=${partnerId}&timestamp=${ts}&access_token=${encodeURIComponent(accessToken)}&shop_id=${shopId}&sign=${sign}${extraQuery ? `&${extraQuery}` : ''}`;
    const res = await fetch(url);
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || json.error) {
      throw new Error(json.message || json.error || `Shopee API error on ${path}`);
    }
    return json.response || {};
  };

  // 1. /api/v2/product/get_item_list
  const listResp = await signedGet(
    '/api/v2/product/get_item_list',
    'offset=0&page_size=50&item_status=NORMAL'
  );
  const itemIds: number[] = (listResp.item || []).map((i: any) => i.item_id).filter(Boolean);
  if (itemIds.length === 0) return [];

  // 2. /api/v2/product/get_item_base_info
  const infoResp = await signedGet(
    '/api/v2/product/get_item_base_info',
    `item_id_list=${itemIds.join(',')}`
  );
  const baseList: any[] = infoResp.item_list || [];

  const result: RemoteShopeeProduct[] = [];
  for (const item of baseList) {
    const itemIdStr = String(item.item_id);
    const priceObj = item.price_info?.[0] || {};
    const stockObj = item.stock_info_v2?.summary_info || {};
    const basePrice = Math.round(Number(priceObj.current_price || priceObj.original_price || 0));
    const origPrice = Math.round(Number(priceObj.original_price || basePrice));
    const totalStock = Number(stockObj.total_available_stock ?? item.stock_info?.[0]?.current_stock ?? 0);
    const imgUrl =
      item.image?.image_url_list?.[0] ||
      'https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=80';

    let models: RemoteShopeeModel[] = [];
    if (item.has_model) {
      try {
        // 3. /api/v2/product/get_model_list
        const modelResp = await signedGet('/api/v2/product/get_model_list', `item_id=${itemIdStr}`);
        models = (modelResp.model || []).map((m: any) => ({
          model_id: String(m.model_id),
          model_name: m.model_sku || `Phân loại #${m.model_id}`,
          model_sku: m.model_sku || `SP-${itemIdStr}-${m.model_id}`,
          price: Math.round(Number(m.price_info?.[0]?.current_price || basePrice)),
          stock: Number(m.stock_info_v2?.summary_info?.total_available_stock ?? 0),
        }));
      } catch {
        // fallback to base item
      }
    }

    if (models.length === 0) {
      models = [
        {
          model_id: '0',
          model_name: 'Phân loại chuẩn',
          model_sku: item.item_sku || `SP-${itemIdStr}`,
          price: basePrice,
          stock: totalStock,
        },
      ];
    }

    result.push({
      item_id: itemIdStr,
      item_name: String(item.item_name || `Sản phẩm Shopee #${itemIdStr}`),
      description: String(item.description || ''),
      price: basePrice || models[0]?.price || 50000,
      original_price: origPrice || basePrice || 50000,
      stock: totalStock || models.reduce((s, m) => s + m.stock, 0),
      image_url: imgUrl,
      item_sku: String(item.item_sku || `SP-${itemIdStr}`),
      models,
    });
  }

  return result;
}

/**
 * Push stock update back to Shopee Open Platform (/api/v2/product/update_stock)
 * when a local hyper-local order is placed for a synced product.
 */
export async function pushShopeeStockUpdate(params: {
  config: ShopeeApiConfig;
  connection: typeof shopMarketplaceConnections.$inferSelect;
  externalItemId: string;
  externalModelId?: string | null;
  newStock: number;
}) {
  const { config, connection, externalItemId, externalModelId, newStock } = params;
  const safeStock = Math.max(0, Math.floor(newStock));

  if (isEffectiveMockMode(config) || connection.accessToken.startsWith('sp_mock_at_')) {
    return { ok: true, simulated: true, itemId: externalItemId, newStock: safeStock };
  }

  const host = getShopeeBaseHost(config.SHOPEE_ENV);
  const path = '/api/v2/product/update_stock';
  const ts = Math.floor(Date.now() / 1000);
  const sign = await signShopeeHmacSha256(
    config.SHOPEE_PARTNER_KEY,
    `${config.SHOPEE_PARTNER_ID}${path}${ts}${connection.accessToken}${connection.externalShopId}`
  );

  const url = `${host}${path}?partner_id=${config.SHOPEE_PARTNER_ID}&timestamp=${ts}&access_token=${encodeURIComponent(connection.accessToken)}&shop_id=${connection.externalShopId}&sign=${sign}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      item_id: Number(externalItemId),
      stock_list: [
        {
          model_id: Number(externalModelId || 0),
          seller_stock: [{ stock: safeStock }],
        },
      ],
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  return { ok: res.ok && !data.error, data };
}

/**
 * Scheduled Cloudflare Cron Job (runs every 4 hours):
 * 1. Refreshes Shopee OAuth refresh_token for connected shops before expiration.
 * 2. Syncs latest product prices & stock from Shopee -> local D1 for shops with auto_sync_stock = 1.
 */
export async function runShopeeCronSync(db: ReturnType<typeof getDb>) {
  const { platform, config } = await getShopeePlatformAndConfig(db);
  if (!platform || !platform.isEnabled) return { syncedShops: 0, refreshedTokens: 0 };

  const connections = await db
    .select()
    .from(shopMarketplaceConnections)
    .where(
      and(
        eq(shopMarketplaceConnections.platformCode, 'SHOPEE'),
        eq(shopMarketplaceConnections.status, 'CONNECTED')
      )
    );

  const now = Date.now();
  let refreshedTokens = 0;
  let syncedShops = 0;

  for (const conn of connections) {
    let activeConn = conn;

    // Refresh token if expiring within 2 hours
    if (conn.tokenExpiresAt < now + 2 * 3600 * 1000) {
      try {
        const refreshed = await refreshShopeeToken({
          config,
          refreshToken: conn.refreshToken,
          externalShopId: conn.externalShopId,
        });
        const [updated] = await db
          .update(shopMarketplaceConnections)
          .set({
            accessToken: refreshed.accessToken,
            refreshToken: refreshed.refreshToken,
            tokenExpiresAt: refreshed.tokenExpiresAt,
            updatedAt: now,
          })
          .where(eq(shopMarketplaceConnections.id, conn.id))
          .returning();
        if (updated) activeConn = updated;
        refreshedTokens++;
      } catch {
        await db
          .update(shopMarketplaceConnections)
          .set({ status: 'EXPIRED', updatedAt: now })
          .where(eq(shopMarketplaceConnections.id, conn.id));
        continue;
      }
    }

    // Auto sync stock & price if enabled
    if (activeConn.autoSyncStock === 1) {
      try {
        const remoteList = await fetchShopeeRemoteProducts({ config, connection: activeConn });
        const remoteMap = new Map(remoteList.map((r) => [r.item_id, r]));
        const localProds = await db
          .select()
          .from(products)
          .where(
            and(
              eq(products.shopId, activeConn.shopId),
              eq(products.externalPlatform, 'SHOPEE')
            )
          );

        for (const lp of localProds) {
          if (!lp.externalItemId) continue;
          const remote = remoteMap.get(lp.externalItemId);
          if (!remote) continue;
          await db
            .update(products)
            .set({
              price: remote.price,
              stock: remote.stock,
              lastSyncedAt: now,
              syncStatus: 'SYNCED',
              updatedAt: now,
            })
            .where(eq(products.id, lp.id));

          const localVars = await db
            .select()
            .from(productVariants)
            .where(eq(productVariants.productId, lp.id));
          for (const lv of localVars) {
            const rm = remote.models.find((m) => m.model_id === lv.externalModelId);
            if (rm) {
              await db
                .update(productVariants)
                .set({ price: rm.price, stock: rm.stock, lastSyncedAt: now })
                .where(eq(productVariants.id, lv.id));
            }
          }
        }

        await db
          .update(shopMarketplaceConnections)
          .set({ lastSyncedAt: now, updatedAt: now })
          .where(eq(shopMarketplaceConnections.id, activeConn.id));
        syncedShops++;
      } catch {
        // continue with next shop
      }
    }
  }

  return { syncedShops, refreshedTokens };
}
