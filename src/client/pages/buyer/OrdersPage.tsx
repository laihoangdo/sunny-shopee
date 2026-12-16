import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router';
import {
  Package,
  MessageCircle,
  RotateCcw,
  Star,
  AlertTriangle,
  Store,
  Image as ImageIcon,
} from 'lucide-react';
import { ShopeeHeader } from '../../components/ShopeeHeader';
import { apiFetch, uploadImageToR2 } from '../../lib/api';
import { formatTime, formatVnd, googleMapsDirUrl, ORDER_STATUS_META } from '../../lib/format';
import { useCart } from '../../context/CartContext';
import { useChat } from '../../context/ChatContext';

const TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ xác nhận' },
  { key: 'PREPARING', label: 'Đang chuẩn bị' },
  { key: 'SHIPPING', label: 'Đang giao' },
  { key: 'COMPLETED', label: 'Hoàn thành' },
  { key: 'CANCELLED', label: 'Đã hủy' },
];

export function OrdersPage() {
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { openChatWithShop } = useChat();

  const [tab, setTab] = useState('ALL');
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Review Modal state
  const [reviewTarget, setReviewTarget] = useState<{
    orderId: number;
    productId: number;
    productName: string;
  } | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewImages, setReviewImages] = useState<string[]>([]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ orders: any[] }>(`/api/orders?status=${tab}`);
      setOrders(data.orders || []);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleReorder = async (order: any) => {
    for (const item of order.items || []) {
      await addToCart(item.productId, item.variantId, item.quantity);
    }
    navigate('/cart');
  };

  const handleCancel = async (orderId: number) => {
    if (!confirm('Bạn chắc chắn muốn hủy đơn hàng này?')) return;
    await apiFetch(`/api/orders/${orderId}/cancel`, { method: 'POST' });
    loadOrders();
  };

  const handleDispute = async (orderId: number) => {
    const reason = prompt('Nhập lý do khiếu nại gửi Admin Sàn:');
    if (!reason) return;
    await apiFetch(`/api/orders/${orderId}/dispute`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    loadOrders();
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    await apiFetch(`/api/orders/${reviewTarget.orderId}/reviews`, {
      method: 'POST',
      body: JSON.stringify({
        productId: reviewTarget.productId,
        rating,
        comment,
        images: reviewImages,
      }),
    });
    alert('Cảm ơn bạn đã đánh giá sản phẩm!');
    setReviewTarget(null);
    setComment('');
    setReviewImages([]);
  };

  return (
    <div className="min-h-[100dvh] pb-24 md:pb-12 overflow-x-hidden">
      <ShopeeHeader />
      <main className="max-w-5xl mx-auto px-2.5 sm:px-3 py-4 sm:py-5 space-y-4">
        <h1 className="text-lg font-bold flex items-center gap-2">
          <Package className="w-5 h-5 text-[#ee4d2d]" /> Đơn Mua Của Tôi
        </h1>

        {/* Status Tabs */}
        <div className="bg-white rounded-sm shadow-xs flex overflow-x-auto no-scrollbar border-b">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition cursor-pointer ${
                tab === t.key
                  ? 'border-[#ee4d2d] text-[#ee4d2d]'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="bg-white p-8 text-center text-sm text-gray-500">Đang tải đơn hàng...</div>
        ) : orders.length === 0 ? (
          <div className="bg-white p-10 text-center text-sm text-gray-500">
            Chưa có đơn hàng nào ở trạng thái này.
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const statusMeta = ORDER_STATUS_META[order.status] || {
                label: order.status,
                color: 'bg-gray-100',
              };
              return (
                <div key={order.id} className="bg-white rounded-sm shadow-xs p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <Store className="w-4 h-4 text-[#ee4d2d]" />
                      <span>{order.shopName}</span>
                      <span className="text-xs font-normal text-gray-400">#{order.orderCode}</span>
                    </div>
                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded ${statusMeta.color}`}>
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="divide-y">
                    {(order.items || []).map((item: any) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={item.imageUrl}
                            alt=""
                            className="w-14 h-14 rounded object-cover border"
                          />
                          <div>
                            <div className="text-sm font-medium">{item.productName}</div>
                            {item.variantName && (
                              <div className="text-xs text-gray-500">Phân loại: {item.variantName}</div>
                            )}
                            <div className="text-xs text-gray-500">x{item.quantity}</div>
                          </div>
                        </div>
                        <div className="text-right space-y-1">
                          <div className="font-bold text-sm text-[#ee4d2d]">
                            {formatVnd(item.unitPrice * item.quantity)}
                          </div>
                          {order.status === 'COMPLETED' && (
                            <button
                              onClick={() =>
                                setReviewTarget({
                                  orderId: order.id,
                                  productId: item.productId,
                                  productName: item.productName,
                                })
                              }
                              className="text-[11px] text-amber-600 hover:underline flex items-center gap-1 ml-auto cursor-pointer"
                            >
                              <Star className="w-3 h-3" /> Đánh giá
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-gray-500 space-y-0.5">
                      <div>Giao tới: {order.fullAddress}</div>
                      <div>Đặt lúc: {formatTime(order.createdAt)} • Thanh toán: {order.paymentMethod}</div>
                      {order.deliveryMethod === 'PICKUP' && (
                        <div className="text-emerald-700 font-semibold">
                          🏪 Tự ghé tiệm lấy: {order.pickupSlot || 'Trong hôm nay'}
                        </div>
                      )}
                      {order.busInfoJson && (() => {
                        try {
                          const b = JSON.parse(order.busInfoJson);
                          return (
                            <div className="text-blue-700 font-semibold">
                              🚌 Gửi nhà xe {b.busName} • Biển số: {b.licensePlate} • SĐT phụ xe: {b.phone} • Giờ chạy: {b.departureTime}
                            </div>
                          );
                        } catch {
                          return null;
                        }
                      })()}
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-gray-500">Thành tiền:</div>
                      <div className="text-lg font-black text-[#ee4d2d]">
                        {formatVnd(order.totalAmount)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    {order.shopLat && order.shopLng && (
                      <a
                        href={googleMapsDirUrl(order.shopLat, order.shopLng)}
                        target="_blank"
                        rel="noreferrer"
                        className="border border-blue-200 bg-blue-50 text-blue-700 px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1"
                      >
                        🗺️ Chỉ đường tới tiệm
                      </a>
                    )}
                    <button
                      onClick={() =>
                        openChatWithShop(order.shopId, {
                          type: 'ORDER_CARD',
                          metadata: {
                            orderCode: order.orderCode,
                            totalAmount: order.totalAmount,
                            status: statusMeta.label,
                          },
                        })
                      }
                      className="border border-[#ee4d2d] text-[#ee4d2d] px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Chat với Đại lý
                    </button>
                    <button
                      onClick={() => handleReorder(order)}
                      className="bg-[#ee4d2d] text-white px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Mua lại
                    </button>
                    {order.status === 'PENDING' && (
                      <button
                        onClick={() => handleCancel(order.id)}
                        className="border border-gray-300 text-gray-600 px-3 py-1.5 rounded text-xs cursor-pointer"
                      >
                        Hủy đơn
                      </button>
                    )}
                    {['SHIPPING', 'COMPLETED'].includes(order.status) && (
                      <button
                        onClick={() => handleDispute(order.id)}
                        className="border border-red-300 text-red-600 px-3 py-1.5 rounded text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" /> Khiếu nại
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={submitReview} className="bg-white rounded-lg max-w-md w-full p-5 space-y-3">
            <h3 className="font-bold text-sm">Đánh giá: {reviewTarget.productName}</h3>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setRating(s)}
                  className="p-1 cursor-pointer"
                >
                  <Star
                    className={`w-6 h-6 ${
                      s <= rating ? 'text-amber-400 fill-amber-400' : 'text-gray-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              required
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Chia sẻ trải nghiệm về sản phẩm và tốc độ giao hàng của Đại lý..."
              className="w-full border rounded p-2.5 text-sm"
            />
            <div>
              <label className="inline-flex items-center gap-1.5 text-xs text-[#ee4d2d] border border-dashed border-[#ee4d2d] px-3 py-1.5 rounded cursor-pointer">
                <ImageIcon className="w-4 h-4" /> Thêm ảnh thực tế (R2 WebP)
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await uploadImageToR2(f, 'reviews');
                    setReviewImages((prev) => [...prev, url]);
                  }}
                />
              </label>
              {reviewImages.length > 0 && (
                <div className="flex gap-2 mt-2">
                  {reviewImages.map((u, i) => (
                    <img key={i} src={u} alt="" className="w-12 h-12 rounded object-cover border" />
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 text-xs text-gray-600 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="bg-[#ee4d2d] text-white px-5 py-2 rounded text-xs font-bold cursor-pointer"
              >
                Gửi Đánh Giá
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
