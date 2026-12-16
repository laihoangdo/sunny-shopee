import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  Zap,
  ChevronLeft,
  ChevronRight,
  Tag,
  MapPin,
  Flame,
  Sparkles,
  ShoppingBag,
  Wheat,
  Milk,
  Cookie,
  Home,
  Baby,
  Apple,
  Coins,
  Users,
} from 'lucide-react';
import { ShopeeHeader } from '../../components/ShopeeHeader';
import { ProductCard, type ProductCardItem } from '../../components/ProductCard';
import { useLocationArea } from '../../context/LocationContext';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { formatVnd } from '../../lib/format';

const ICON_MAP: Record<string, React.ReactNode> = {
  Wheat: <Wheat className="w-6 h-6 text-amber-600" />,
  Flame: <Flame className="w-6 h-6 text-red-500" />,
  Milk: <Milk className="w-6 h-6 text-blue-500" />,
  Cookie: <Cookie className="w-6 h-6 text-orange-500" />,
  Sparkles: <Sparkles className="w-6 h-6 text-purple-500" />,
  Home: <Home className="w-6 h-6 text-teal-600" />,
  Baby: <Baby className="w-6 h-6 text-pink-500" />,
  Apple: <Apple className="w-6 h-6 text-emerald-600" />,
  ShoppingBag: <ShoppingBag className="w-6 h-6 text-[#ee4d2d]" />,
};

export function HomePage() {
  const { user, refreshUser } = useAuth();
  const {
    provinceId,
    districtId,
    wardId,
    locationLabel,
    userLat,
    userLng,
    gpsSource,
    gpsLoading,
    radiusKm,
    setRadiusKm,
    requestGpsLocation,
  } = useLocationArea();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const initialNear = searchParams.get('near') === '1';

  const [banners, setBanners] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [flashSales, setFlashSales] = useState<ProductCardItem[]>([]);
  const [platformVouchers, setPlatformVouchers] = useState<any[]>([]);
  const [groupBuys, setGroupBuys] = useState<any[]>([]);
  const [products, setProducts] = useState<ProductCardItem[]>([]);
  const [checkinMsg, setCheckinMsg] = useState('');
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const [bannerIdx, setBannerIdx] = useState(0);
  const [q, setQ] = useState(initialQ);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [sort, setSort] = useState(initialNear ? 'nearest' : 'seo');
  const [freeshipOnly, setFreeshipOnly] = useState(false);
  const [strictWard, setStrictWard] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Real-time Flash Sale Countdown
  const [countdown, setCountdown] = useState({ h: 2, m: 45, s: 19 });
  useEffect(() => {
    const t = setInterval(() => {
      setCountdown((prev) => {
        let total = prev.h * 3600 + prev.m * 60 + prev.s - 1;
        if (total < 0) total = 4 * 3600;
        return {
          h: Math.floor(total / 3600),
          m: Math.floor((total % 3600) / 60),
          s: total % 60,
        };
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Load home sections (banners, categories, flash sales, platform vouchers)
  useEffect(() => {
    const params = new URLSearchParams();
    if (provinceId) params.set('provinceId', String(provinceId));
    if (districtId) params.set('districtId', String(districtId));
    if (wardId) params.set('wardId', String(wardId));

    apiFetch<any>(`/api/marketplace/home?${params.toString()}`)
      .then((data) => {
        setBanners(data.banners || []);
        setCategories(data.categories || []);
        setFlashSales(data.flashSales || []);
        setPlatformVouchers(data.platformVouchers || []);
      })
      .catch(() => {});

    apiFetch<any>(`/api/group-buys${wardId ? `?wardId=${wardId}` : ''}`)
      .then((res) => setGroupBuys(res.groupBuys || []))
      .catch(() => {});
  }, [provinceId, districtId, wardId]);

  // Auto-advance banner slider
  useEffect(() => {
    if (banners.length <= 1) return;
    const t = setInterval(() => setBannerIdx((i) => (i + 1) % banners.length), 5000);
    return () => clearInterval(t);
  }, [banners.length]);

  // Load products (uses GPS Near Me Bounding Box + Haversine when sort === 'nearest' or radiusKm <= 10 with GPS)
  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      if (sort === 'nearest' || freeshipOnly) {
        const params = new URLSearchParams({
          lat: String(userLat),
          lng: String(userLng),
          radius_km: String(radiusKm),
          sort: sort === 'nearest' ? 'nearest' : sort,
        });
        if (q) params.set('q', q);
        if (categoryId) params.set('categoryId', String(categoryId));
        if (freeshipOnly) params.set('freeship', '1');
        const data = await apiFetch<any>(`/api/products/nearby?${params.toString()}`);
        setProducts(data.products || []);
        setPagination({ page: 1, totalPages: 1, total: data.total || 0 });
      } else {
        const params = new URLSearchParams({
          page: String(page),
          limit: '20',
          sort,
        });
        if (q) params.set('q', q);
        if (categoryId) params.set('categoryId', String(categoryId));
        if (provinceId) params.set('provinceId', String(provinceId));
        if (districtId) params.set('districtId', String(districtId));
        if (wardId) params.set('wardId', String(wardId));
        if (strictWard) params.set('strictWard', '1');

        const data = await apiFetch<any>(`/api/marketplace/products?${params.toString()}`);
        setProducts(data.products || []);
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
      }
    } finally {
      setLoading(false);
    }
  }, [page, sort, q, categoryId, provinceId, districtId, wardId, strictWard, userLat, userLng, radiusKm, freeshipOnly]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleSearch = (nextQ: string) => {
    setQ(nextQ);
    setPage(1);
    if (nextQ) setSearchParams({ q: nextQ });
    else setSearchParams({});
  };

  const activeBanner = banners[bannerIdx % Math.max(1, banners.length)];

  return (
    <div className="min-h-[100dvh] flex flex-col pb-20 md:pb-0 overflow-x-hidden">
      <ShopeeHeader searchQuery={q} onSearch={handleSearch} />

      <main className="max-w-7xl w-full mx-auto px-2.5 sm:px-3 py-3 sm:py-4 space-y-4 sm:space-y-5 flex-1">
        {/* V4 Quick GPS "Quanh đây" Filter Bar */}
        <section className="flex items-center gap-2 overflow-x-auto scrollbar-none py-0.5">
          <button
            type="button"
            onClick={async () => {
              await requestGpsLocation();
              setSort('nearest');
              setPage(1);
            }}
            className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border flex items-center gap-1 cursor-pointer shrink-0 ${
              sort === 'nearest'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-white text-gray-700 border-gray-200'
            }`}
          >
            📍 {gpsLoading ? 'Đang định vị...' : 'Gần nhất'}
          </button>
          <select
            value={radiusKm}
            onChange={(e) => {
              setRadiusKm(Number(e.target.value));
              setSort('nearest');
            }}
            className="min-h-[38px] bg-white border border-gray-200 rounded-full px-3 py-1.5 text-xs font-semibold text-gray-700 shrink-0"
          >
            <option value={1}>Bán kính: 1 km</option>
            <option value={3}>Bán kính: 3 km</option>
            <option value={5}>Bán kính: 5 km</option>
            <option value={10}>Bán kính: 10 km</option>
            <option value={30}>Toàn Huyện / Tỉnh</option>
          </select>
          <button
            type="button"
            onClick={() => setFreeshipOnly((f) => !f)}
            className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer shrink-0 ${
              freeshipOnly
                ? 'bg-[#ee4d2d] text-white border-[#ee4d2d]'
                : 'bg-white text-gray-700 border-gray-200'
            }`}
          >
            🚚 Freeship nội xã
          </button>
          <button
            type="button"
            onClick={() => {
              setSort('sales');
              setFreeshipOnly(false);
            }}
            className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer shrink-0 ${
              sort === 'sales'
                ? 'bg-[#ee4d2d] text-white border-[#ee4d2d]'
                : 'bg-white text-gray-700 border-gray-200'
            }`}
          >
            🔥 Bán chạy
          </button>
          {gpsSource === 'GPS' && (
            <span className="text-[11px] text-emerald-700 font-semibold whitespace-nowrap shrink-0">
              GPS thực tế ✓
            </span>
          )}
        </section>

        {/* Banner Slider */}
        {activeBanner && (
          <section className="relative rounded-md overflow-hidden shadow-sm bg-gray-900 h-44 sm:h-64 md:h-72">
            <img
              src={activeBanner.imageUrl}
              alt={activeBanner.title}
              className="w-full h-full object-cover opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/40 to-transparent flex flex-col justify-center px-6 sm:px-10 text-white">
              <span className="inline-flex items-center gap-1 text-[11px] bg-[#ee4d2d] px-2.5 py-0.5 rounded-full w-fit font-semibold mb-2">
                <MapPin className="w-3 h-3" /> Ưu đãi tại {locationLabel}
              </span>
              <h2 className="text-xl sm:text-3xl font-black max-w-xl leading-tight">
                {activeBanner.title}
              </h2>
              {activeBanner.subtitle && (
                <p className="text-xs sm:text-sm text-white/90 mt-1.5 max-w-lg">
                  {activeBanner.subtitle}
                </p>
              )}
              <Link
                to={activeBanner.linkUrl || '/'}
                className="mt-3 bg-[#ee4d2d] hover:bg-[#d73211] text-white text-xs sm:text-sm font-bold px-4 py-2 rounded w-fit shadow"
              >
                Xem ngay →
              </Link>
            </div>
            {banners.length > 1 && (
              <>
                <button
                  onClick={() => setBannerIdx((i) => (i - 1 + banners.length) % banners.length)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white p-1.5 rounded-full cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setBannerIdx((i) => (i + 1) % banners.length)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white p-1.5 rounded-full cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </section>
        )}

        {/* V2: Daily Check-in Loyalty Xu Banner + Active Group Buys */}
        <section className="grid md:grid-cols-12 gap-3">
          <div className="md:col-span-5 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-sm p-4 flex items-center justify-between gap-3 shadow-xs">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-yellow-100 flex items-center gap-1">
                <Coins className="w-4 h-4" /> Điểm Danh Nhận Xu Mỗi Ngày
              </div>
              <div className="text-sm font-black mt-0.5">
                {user
                  ? `Bạn đang có ${(user.loyaltyPoints || 0).toLocaleString('vi-VN')} Xu (Chuỗi ${user.checkinStreak || 0}/7 ngày)`
                  : 'Đăng nhập để nhận 100–500 Xu trừ tiền hàng!'}
              </div>
              {checkinMsg && <div className="text-[11px] text-yellow-100 mt-1">{checkinMsg}</div>}
            </div>
            <button
              onClick={async () => {
                if (!user) return;
                try {
                  const res = await apiFetch<any>('/api/loyalty/checkin', { method: 'POST' });
                  setCheckinMsg(`+${res.reward} Xu thành công! Chuỗi ${res.streak}/7 ngày.`);
                  refreshUser();
                } catch (err: any) {
                  setCheckinMsg(err?.message || 'Đã điểm danh hôm nay');
                }
              }}
              className="bg-white text-[#ee4d2d] hover:bg-yellow-50 px-3.5 py-2 rounded text-xs font-black shrink-0 shadow cursor-pointer"
            >
              Điểm Danh
            </button>
          </div>

          <div className="md:col-span-7 bg-white rounded-sm p-3.5 shadow-xs border border-orange-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black text-[#ee4d2d] flex items-center gap-1 uppercase">
                <Users className="w-4 h-4" /> Mua Chung Theo Xóm (Giá Sỉ)
              </span>
              <Link to="/community" className="text-[11px] text-[#ee4d2d] hover:underline font-semibold">
                Xem Chợ Quê →
              </Link>
            </div>
            {groupBuys.length === 0 ? (
              <div className="text-xs text-gray-500 py-2">
                Chưa có nhóm mua chung mở tại xã. Vào chi tiết sản phẩm để tạo nhóm mua chung cùng hàng xóm!
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2">
                {groupBuys.slice(0, 2).map((gb) => (
                  <div key={gb.id} className="border rounded p-2 flex items-center justify-between gap-2 bg-orange-50/40">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-gray-900 truncate">{gb.productName}</div>
                      <div className="text-[11px] text-gray-600">
                        {gb.hamletName} •{' '}
                        <strong className="text-[#ee4d2d]">{formatVnd(gb.groupPrice)}</strong> (Còn thiếu{' '}
                        {Math.max(0, gb.targetQty - gb.currentQty)} suất)
                      </div>
                    </div>
                    <Link
                      to={`/product/${gb.productId}`}
                      className="bg-[#ee4d2d] text-white text-[11px] font-bold px-2.5 py-1.5 rounded shrink-0"
                    >
                      Tham gia
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Platform Vouchers Strip */}
        {platformVouchers.length > 0 && (
          <section className="flex gap-2 overflow-x-auto no-scrollbar py-1">
            {platformVouchers.map((v) => (
              <div
                key={v.id}
                className="shrink-0 bg-white border border-dashed border-[#ee4d2d] rounded px-3 py-2 flex items-center gap-2.5 shadow-xs"
              >
                <Tag className="w-5 h-5 text-[#ee4d2d]" />
                <div>
                  <div className="text-xs font-bold text-[#ee4d2d]">Mã sàn: {v.code}</div>
                  <div className="text-[11px] text-gray-600">{v.title}</div>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Categories Grid: 2-row horizontal snap on Mobile, 9-column grid on Desktop */}
        <section className="bg-white rounded-sm shadow-xs p-3 sm:p-4">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2.5">
            Danh Mục Ngành Hàng
          </div>
          <div className="grid grid-rows-2 grid-flow-col auto-cols-[24%] sm:auto-cols-[16%] md:grid-rows-1 md:grid-flow-row md:grid-cols-9 gap-2 overflow-x-auto scrollbar-none snap-x">
            <button
              onClick={() => {
                setCategoryId(0);
                setPage(1);
              }}
              className={`snap-start flex flex-col items-center p-2 rounded border transition cursor-pointer ${
                categoryId === 0
                  ? 'border-[#ee4d2d] bg-orange-50'
                  : 'border-gray-100 hover:border-gray-300'
              }`}
            >
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-orange-100 flex items-center justify-center mb-1">
                <ShoppingBag className="w-5 h-5 text-[#ee4d2d]" />
              </div>
              <span className="text-[11px] text-center font-medium leading-tight line-clamp-2">Tất cả</span>
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  setCategoryId(cat.id);
                  setPage(1);
                }}
                className={`snap-start flex flex-col items-center p-2 rounded border transition cursor-pointer ${
                  categoryId === cat.id
                    ? 'border-[#ee4d2d] bg-orange-50'
                    : 'border-gray-100 hover:border-gray-300'
                }`}
              >
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gray-100 flex items-center justify-center mb-1">
                  {ICON_MAP[cat.icon] || <ShoppingBag className="w-5 h-5 text-[#ee4d2d]" />}
                </div>
                <span className="text-[11px] text-center font-medium leading-tight line-clamp-2">
                  {cat.name}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Flash Sale Section: Horizontal snap swipe on Mobile, 6-col grid on Desktop */}
        {flashSales.length > 0 && !q && !categoryId && (
          <section className="bg-white rounded-sm shadow-xs p-3 sm:p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 sm:gap-3">
                <span className="text-[#ee4d2d] font-black text-sm sm:text-lg flex items-center gap-1 italic">
                  <Zap className="w-4 h-4 sm:w-5 sm:h-5 fill-[#ee4d2d]" /> FLASH SALE ĐỊA PHƯƠNG
                </span>
                <div className="flex items-center gap-1 text-[11px] sm:text-xs font-bold">
                  <span className="bg-gray-900 text-white px-1.5 py-0.5 rounded">
                    {String(countdown.h).padStart(2, '0')}
                  </span>
                  :
                  <span className="bg-gray-900 text-white px-1.5 py-0.5 rounded">
                    {String(countdown.m).padStart(2, '0')}
                  </span>
                  :
                  <span className="bg-gray-900 text-white px-1.5 py-0.5 rounded">
                    {String(countdown.s).padStart(2, '0')}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex overflow-x-auto scrollbar-none snap-x gap-2.5 md:grid md:grid-cols-6">
              {flashSales.slice(0, 6).map((item) => (
                <Link
                  key={item.id}
                  to={`/product/${item.id}`}
                  className="w-[42%] sm:w-[28%] md:w-auto shrink-0 snap-start border border-gray-100 hover:border-[#ee4d2d] rounded-sm overflow-hidden transition group"
                >
                  <div className="aspect-square bg-gray-100 relative">
                    <img
                      src={item.images?.[0]}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-0 left-0 bg-[#ee4d2d] text-white text-[10px] font-bold px-1.5 py-0.5">
                      FLASH SALE
                    </span>
                  </div>
                  <div className="p-2 text-center">
                    <div className="text-[#ee4d2d] font-bold text-sm">
                      {formatVnd(item.flashSalePrice || item.price)}
                    </div>
                    <div className="text-[10px] text-gray-400 line-through">
                      {formatVnd(item.originalPrice || item.price)}
                    </div>
                    <div className="mt-1.5 bg-orange-100 rounded-full h-3.5 relative overflow-hidden">
                      <div
                        className="bg-[#ee4d2d] h-full rounded-full"
                        style={{ width: `${Math.min(92, 40 + (item.salesCount % 50))}%` }}
                      />
                      <span className="absolute inset-0 text-[9px] font-bold text-white leading-3.5">
                        ĐÃ BÁN {item.salesCount}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* SEO-Ranked Today's Recommendations */}
        <section>
          <div className="bg-white rounded-sm shadow-xs p-3 mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#ee4d2d]">
            <div>
              <h2 className="font-bold text-[#ee4d2d] text-sm sm:text-base uppercase">
                {q ? `Kết quả cho "${q}"` : 'Gợi Ý Hôm Nay (Xếp Hạng SEO Top Địa Phương)'}
              </h2>
              <p className="text-[11px] text-gray-500">
                Tìm thấy {pagination.total} sản phẩm ưu tiên đại lý gần {locationLabel}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {wardId && (
                <label className="flex items-center gap-1.5 bg-orange-50 border border-orange-200 px-2.5 py-1.5 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={strictWard}
                    onChange={(e) => {
                      setStrictWard(e.target.checked);
                      setPage(1);
                    }}
                  />
                  <span className="font-medium text-[#ee4d2d]">Chỉ trong Xã của tôi</span>
                </label>
              )}
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                className="border rounded px-2.5 py-1.5 bg-white"
              >
                <option value="seo">Phổ biến & SEO Top</option>
                <option value="sales">Bán chạy nhất</option>
                <option value="newest">Mới nhất</option>
                <option value="price_asc">Giá: Thấp đến Cao</option>
                <option value="price_desc">Giá: Cao đến Thấp</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div key={idx} className="bg-white rounded-sm h-64 animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white rounded-sm p-10 text-center text-gray-500 text-sm">
              Chưa có sản phẩm phù hợp tại khu vực này. Hãy thử chọn "Xem toàn quốc" hoặc từ khóa khác.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-2.5">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex justify-center gap-2 mt-6">
              {Array.from({ length: pagination.totalPages }).map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setPage(idx + 1)}
                  className={`px-3 py-1.5 text-xs rounded border cursor-pointer ${
                    page === idx + 1
                      ? 'bg-[#ee4d2d] text-white border-[#ee4d2d] font-bold'
                      : 'bg-white text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="bg-white border-t mt-10 py-6 px-4 text-center space-y-1.5">
        <div className="text-xs font-bold text-gray-700">
          © 2026 Chợ Xã V3 — Nền tảng TMĐT Bản Địa Hóa trên Cloudflare Workers + D1 + R2 + KV
        </div>
        <p className="text-[11px] text-gray-500 max-w-3xl mx-auto">
          Nền tảng phần mềm kết nối thương mại & quảng cáo địa phương (SaaS). Giao dịch hàng hóa thực hiện trực tiếp giữa Người mua và Hộ kinh doanh/Đại lý địa phương.
        </p>
      </footer>
    </div>
  );
}
