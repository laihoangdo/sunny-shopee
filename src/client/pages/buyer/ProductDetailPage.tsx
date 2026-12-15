import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  MapPin,
  Star,
  ShoppingCart,
  MessageCircle,
  Phone,
  Store,
  Award,
  Truck,
  ShieldCheck,
  ZoomIn,
} from 'lucide-react';
import { ShopeeHeader } from '../../components/ShopeeHeader';
import { apiFetch } from '../../lib/api';
import { formatTime, formatVnd } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useChat } from '../../context/ChatContext';

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToCart } = useCart();
  const { openChatWithShop } = useChat();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeImg, setActiveImg] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState<any>(null);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);
  const [groupBuys, setGroupBuys] = useState<any[]>([]);
  const [hamletName, setHamletName] = useState('Xóm 3 - Thôn Đản Dị');

  const loadGroupBuys = () =>
    apiFetch<{ groupBuys: any[] }>(`/api/group-buys?productId=${id}`)
      .then((res) => setGroupBuys(res.groupBuys || []))
      .catch(() => {});

  useEffect(() => {
    setLoading(true);
    apiFetch<any>(`/api/marketplace/products/${id}`)
      .then((res) => {
        setData(res);
        if (res.variants?.length > 0) setSelectedVariant(res.variants[0]);
      })
      .finally(() => setLoading(false));
    loadGroupBuys();
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen">
        <ShopeeHeader />
        <div className="max-w-6xl mx-auto p-6 text-center text-sm text-gray-500">
          Đang tải chi tiết sản phẩm...
        </div>
      </div>
    );
  }

  if (!data?.product) {
    return (
      <div className="min-h-screen">
        <ShopeeHeader />
        <div className="max-w-6xl mx-auto p-10 text-center text-gray-500">
          Không tìm thấy sản phẩm.
        </div>
      </div>
    );
  }

  const { product, variants, shop, reviews, shopVouchers } = data;
  const images: string[] = product.images?.length
    ? product.images
    : ['https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=80'];

  const activePrice = selectedVariant
    ? selectedVariant.price
    : product.isFlashSale && product.flashSalePrice
      ? product.flashSalePrice
      : product.price;
  const activeStock = selectedVariant ? selectedVariant.stock : product.stock;

  const handleAddToCart = async (buyNow = false) => {
    if (!user) {
      navigate('/login');
      return;
    }
    setAdding(true);
    try {
      await addToCart(product.id, selectedVariant?.id || null, qty);
      if (buyNow) navigate('/cart');
      else alert('Đã thêm sản phẩm vào giỏ hàng!');
    } catch (err: any) {
      alert(err?.message || 'Không thể thêm vào giỏ');
    } finally {
      setAdding(false);
    }
  };

  const handleChatNow = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    await openChatWithShop(shop.id, {
      type: 'PRODUCT_CARD',
      metadata: {
        id: product.id,
        name: product.name,
        price: activePrice,
        image: images[0],
      },
    });
  };

  return (
    <div className="min-h-[100dvh] pb-24 md:pb-12 overflow-x-hidden">
      <ShopeeHeader />

      <main className="max-w-6xl mx-auto md:px-3 md:py-4 space-y-3 sm:space-y-4">
        {/* Main Product Card */}
        <div className="bg-white md:rounded-sm shadow-xs md:p-6 grid md:grid-cols-12 gap-4 md:gap-6">
          {/* Gallery */}
          <div className="md:col-span-5">
            <div
              onClick={() => setZoomed(true)}
              className="aspect-square bg-gray-100 md:rounded overflow-hidden relative cursor-zoom-in md:border"
            >
              <img
                src={images[activeImg] || images[0]}
                alt={product.name}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-2 left-2 bg-black/55 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">
                {activeImg + 1}/{images.length}
              </span>
              <span className="absolute bottom-2 right-2 bg-black/50 text-white text-[11px] px-2 py-1 rounded flex items-center gap-1">
                <ZoomIn className="w-3.5 h-3.5" /> Phóng to
              </span>
            </div>
            {images.length > 1 && (
              <div className="flex gap-2 mt-2 px-3 md:px-0 overflow-x-auto scrollbar-none">
                {images.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveImg(i)}
                    className={`w-16 h-16 rounded border-2 overflow-hidden shrink-0 cursor-pointer ${
                      i === activeImg ? 'border-[#ee4d2d]' : 'border-transparent'
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info & Variant Selection */}
          <div className="md:col-span-7 px-3 pb-4 md:px-0 md:pb-0 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {shop.badgeText && (
                  <span className="bg-[#ee4d2d] text-white text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" /> {shop.badgeText}
                  </span>
                )}
                {product.isSponsored && (
                  <span className="bg-amber-100 text-amber-800 text-[11px] font-semibold px-2 py-0.5 rounded">
                    Tài trợ SEO Top
                  </span>
                )}
                <span className="text-xs text-gray-500">{product.categoryName}</span>
              </div>

              <h1 className="text-lg sm:text-xl font-bold text-gray-900 leading-snug">
                {product.name}
              </h1>

              <div className="flex items-center gap-4 text-xs text-gray-600">
                <span className="flex items-center gap-1 text-amber-500 font-bold">
                  {product.ratingAvg?.toFixed(1) || '5.0'}
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                </span>
                <span>{product.ratingCount} Đánh giá</span>
                <span>Đã bán {product.salesCount}</span>
              </div>

              {/* Price Box */}
              <div className="bg-gray-50 p-4 rounded flex items-baseline gap-3">
                <span className="text-2xl sm:text-3xl font-black text-[#ee4d2d]">
                  {formatVnd(activePrice)}
                </span>
                {product.originalPrice && product.originalPrice > activePrice && (
                  <span className="text-sm text-gray-400 line-through">
                    {formatVnd(product.originalPrice)}
                  </span>
                )}
                {product.isFlashSale === 1 && (
                  <span className="bg-[#ee4d2d] text-white text-[11px] font-bold px-2 py-0.5 rounded">
                    FLASH SALE
                  </span>
                )}
              </div>

              {/* Local Shipping Info */}
              <div className="flex items-start gap-2 text-xs text-gray-600 bg-orange-50/60 p-3 rounded border border-orange-100">
                <Truck className="w-4 h-4 text-[#ee4d2d] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-gray-800">
                    Giao nhanh 15–30 phút từ {shop.wardName}, {shop.districtName}
                  </div>
                  <div>
                    Nội xã: {formatVnd(shop.shippingFeeWard)} • Nội huyện:{' '}
                    {formatVnd(shop.shippingFeeDistrict)}
                  </div>
                </div>
              </div>

              {/* Shop Vouchers */}
              {shopVouchers?.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-gray-500">Mã giảm giá Shop:</span>
                  {shopVouchers.map((v: any) => (
                    <span
                      key={v.id}
                      className="bg-orange-50 text-[#ee4d2d] border border-[#ee4d2d]/40 px-2 py-0.5 rounded font-semibold"
                    >
                      {v.code}
                    </span>
                  ))}
                </div>
              )}

              {/* Variants */}
              {variants?.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-gray-600 mb-2">Phân loại hàng:</div>
                  <div className="flex flex-wrap gap-2">
                    {variants.map((v: any) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariant(v)}
                        className={`px-3 py-1.5 text-xs rounded border transition cursor-pointer ${
                          selectedVariant?.id === v.id
                            ? 'border-[#ee4d2d] bg-orange-50 text-[#ee4d2d] font-bold'
                            : 'border-gray-200 hover:border-gray-400'
                        }`}
                      >
                        {v.name} ({formatVnd(v.price)})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quantity */}
              <div className="flex items-center gap-4 pt-1">
                <span className="text-xs font-semibold text-gray-600">Số lượng:</span>
                <div className="flex items-center border rounded">
                  <button
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="px-3 py-1 hover:bg-gray-100 cursor-pointer"
                  >
                    -
                  </button>
                  <span className="px-4 py-1 text-sm font-semibold">{qty}</span>
                  <button
                    onClick={() => setQty((q) => Math.min(activeStock || 99, q + 1))}
                    className="px-3 py-1 hover:bg-gray-100 cursor-pointer"
                  >
                    +
                  </button>
                </div>
                <span className="text-xs text-gray-500">{activeStock} sản phẩm có sẵn</span>
              </div>
            </div>

            {/* V3 Anti-Leakage In-App Reward Badge */}
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-3 py-2 rounded flex items-center gap-2">
              🎁 Đặt qua App nhận ngay +500 Xu &amp; Freeship nội xã (Tích điểm đổi quà trực tiếp)
            </div>

            {/* Desktop Action Buttons */}
            <div className="hidden md:flex flex-wrap gap-3 pt-2">
              <button
                onClick={() => handleAddToCart(false)}
                disabled={adding}
                className="flex-1 min-w-[160px] min-h-[46px] border-2 border-[#ee4d2d] bg-orange-50 hover:bg-orange-100 text-[#ee4d2d] font-bold py-3 rounded flex items-center justify-center gap-2 text-sm cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4" /> Thêm Vào Giỏ Hàng
              </button>
              <button
                onClick={() => handleAddToCart(true)}
                disabled={adding}
                className="flex-1 min-w-[160px] min-h-[46px] bg-[#ee4d2d] hover:bg-[#d73211] text-white font-bold py-3 rounded text-sm cursor-pointer"
              >
                Mua Ngay
              </button>
            </div>
          </div>
        </div>

        {/* V2: Group Buy (Mua chung theo Xóm / Thôn) */}
        {product.groupBuyMinQty > 0 && product.groupBuyPrice && (
          <div className="bg-white rounded-sm shadow-xs p-4 sm:p-5 border-l-4 border-[#ee4d2d] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-[#ee4d2d]">
                  🤝 MUA CHUNG THEO XÓM — GIÁ SỈ CHỈ {formatVnd(product.groupBuyPrice)} (Tối thiểu {product.groupBuyMinQty} suất)
                </h3>
                <p className="text-xs text-gray-500">
                  Rủ hàng xóm cùng gom đơn trong 24h để được giá sỉ & miễn phí giao chung 1 điểm!
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={hamletName}
                  onChange={(e) => setHamletName(e.target.value)}
                  placeholder="Tên Xóm / Thôn"
                  className="border rounded px-2.5 py-1.5 text-xs"
                />
                <button
                  onClick={async () => {
                    if (!user) return navigate('/login');
                    await apiFetch('/api/group-buys', {
                      method: 'POST',
                      body: JSON.stringify({ productId: product.id, hamletName, quantity: qty }),
                    });
                    alert('Đã mở nhóm Mua chung 24h! Chia sẻ link trang này cho hàng xóm cùng tham gia nhé.');
                    loadGroupBuys();
                  }}
                  className="bg-[#ee4d2d] text-white px-3.5 py-1.5 rounded text-xs font-bold cursor-pointer"
                >
                  + Mở Nhóm Mua Chung
                </button>
              </div>
            </div>

            {groupBuys.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
                {groupBuys.map((gb) => (
                  <div key={gb.id} className="border rounded p-3 flex items-center justify-between bg-orange-50/50">
                    <div className="text-xs">
                      <div className="font-bold text-gray-900">
                        Nhóm {gb.hamletName} ({gb.creatorName})
                      </div>
                      <div className="text-gray-600">
                        Đã gom <strong>{gb.currentQty}/{gb.targetQty}</strong> suất • Giá{' '}
                        <strong className="text-[#ee4d2d]">{formatVnd(gb.groupPrice)}</strong>
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        if (!user) return navigate('/login');
                        const res = await apiFetch<any>(`/api/group-buys/${gb.id}/join`, {
                          method: 'POST',
                          body: JSON.stringify({ quantity: 1 }),
                        });
                        alert(
                          res.completed
                            ? '🎉 Nhóm đã đủ người! Hệ thống đã tự động chốt đơn giá sỉ cho cả nhóm.'
                            : 'Đã tham gia nhóm mua chung thành công!'
                        );
                        loadGroupBuys();
                      }}
                      className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                    >
                      Góp 1 suất
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Shop Card */}
        <div className="bg-white rounded-sm shadow-xs p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src={
                shop.logoUrl ||
                'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=120&q=80'
              }
              alt={shop.name}
              className="w-16 h-16 rounded-full object-cover border-2 border-[#ee4d2d]"
            />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-gray-900">{shop.name}</h2>
                {shop.badgeText && (
                  <span className="bg-[#ee4d2d] text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                    {shop.badgeText}
                  </span>
                )}
              </div>
              <div className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-[#ee4d2d]" />
                {shop.addressDetail}, {shop.wardName}, {shop.districtName}
              </div>
              <div className="text-xs text-emerald-600 mt-1 flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Tỷ lệ phản hồi: {shop.responseRate}%
                </span>
                <span>Đánh giá: {shop.ratingAvg} ★</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleChatNow}
              className="bg-orange-50 border border-[#ee4d2d] text-[#ee4d2d] hover:bg-orange-100 px-4 py-2 rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" /> Chat Ngay
            </button>
            {shop.phoneUnlocked ? (
              <a
                href={`tel:${shop.phone}`}
                className="border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded text-xs font-semibold flex items-center gap-1.5"
              >
                <Phone className="w-4 h-4" /> {shop.phone}
              </a>
            ) : (
              <button
                type="button"
                onClick={handleChatNow}
                className="border border-gray-300 bg-gray-50 text-gray-600 px-4 py-2 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                title="Đặt hàng hoặc Chat qua App để mở khóa số điện thoại đầy đủ"
              >
                <Phone className="w-4 h-4" /> {shop.phone} (Chat để mở khóa)
              </button>
            )}
            <Link
              to={`/shop/${shop.id}`}
              className="border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded text-xs font-semibold flex items-center gap-1.5"
            >
              <Store className="w-4 h-4" /> Xem Shop
            </Link>
          </div>
        </div>

        {/* Description */}
        <div className="bg-white rounded-sm shadow-xs p-4 sm:p-6">
          <h3 className="font-bold text-sm uppercase text-gray-700 mb-3 pb-2 border-b">
            Mô Tả Sản Phẩm
          </h3>
          <p className="text-sm text-gray-700 whitespace-pre-line leading-relaxed">
            {product.description || 'Sản phẩm chính hãng được phân phối bởi đại lý địa phương uy tín.'}
          </p>
        </div>

        {/* Reviews */}
        <div className="bg-white rounded-sm shadow-xs p-4 sm:p-6">
          <h3 className="font-bold text-sm uppercase text-gray-700 mb-4 pb-2 border-b">
            Đánh Giá Sản Phẩm ({reviews?.length || 0})
          </h3>
          {reviews?.length === 0 ? (
            <p className="text-xs text-gray-500">Chưa có đánh giá nào.</p>
          ) : (
            <div className="space-y-4">
              {reviews.map((r: any) => (
                <div key={r.id} className="border-b pb-4 last:border-b-0">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold text-xs text-gray-900">{r.userName}</div>
                    <div className="text-[11px] text-gray-400">{formatTime(r.createdAt)}</div>
                  </div>
                  <div className="flex items-center gap-0.5 text-amber-400 my-1">
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 fill-amber-400" />
                    ))}
                  </div>
                  <p className="text-xs text-gray-700">{r.comment}</p>
                  {r.images?.length > 0 && (
                    <div className="flex gap-2 mt-2">
                      {r.images.map((img: string, idx: number) => (
                        <img
                          key={idx}
                          src={img}
                          alt="review"
                          className="w-16 h-16 rounded object-cover border"
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Mobile Sticky 3-Button Action Bar (Shopee App Style) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 pb-safe shadow-[0_-2px_10px_rgba(0,0,0,0.08)]">
        <div className="grid grid-cols-12 h-14">
          <button
            type="button"
            onClick={handleChatNow}
            className="col-span-3 flex flex-col items-center justify-center text-[#ee4d2d] border-r border-gray-200 text-[10px] font-bold cursor-pointer"
          >
            <MessageCircle className="w-5 h-5" />
            <span>Chat ngay</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddToCart(false)}
            disabled={adding}
            className="col-span-4 bg-orange-50 text-[#ee4d2d] font-bold text-xs flex flex-col items-center justify-center cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4 mb-0.5" />
            <span>Thêm giỏ</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddToCart(true)}
            disabled={adding}
            className="col-span-5 bg-[#ee4d2d] text-white font-black text-sm flex items-center justify-center cursor-pointer"
          >
            MUA NGAY
          </button>
        </div>
      </div>

      {/* Lightbox Zoom */}
      {zoomed && (
        <div
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={images[activeImg] || images[0]}
            alt={product.name}
            className="max-w-full max-h-[90vh] rounded shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
