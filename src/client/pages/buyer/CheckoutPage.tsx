import React, { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { MapPin, Store, Tag, CreditCard, CheckCircle2, QrCode } from 'lucide-react';
import { ShopeeHeader } from '../../components/ShopeeHeader';
import { useAuth } from '../../context/AuthContext';
import { useLocationArea } from '../../context/LocationContext';
import { useCart } from '../../context/CartContext';
import { apiFetch } from '../../lib/api';
import { formatVnd } from '../../lib/format';

export function CheckoutPage() {
  const { user } = useAuth();
  const { provinces, districts, wards, provinceId, districtId, wardId } = useLocationArea();
  const { groups, vouchers, refreshCart } = useCart();
  const location = useLocation();
  const cartItemIds: number[] | undefined = (location.state as any)?.cartItemIds;

  const [receiverName, setReceiverName] = useState(user?.fullName || '');
  const [receiverPhone, setReceiverPhone] = useState(user?.phone || '0909112233');
  const [pId, setPId] = useState(user?.provinceId || provinceId || 1);
  const [dId, setDId] = useState(user?.districtId || districtId || 1);
  const [wId, setWId] = useState(user?.wardId || wardId || 1);
  const [addressDetail, setAddressDetail] = useState('Thôn / Xóm / Số nhà chi tiết');
  const [deliveryMethod, setDeliveryMethod] = useState<'LOCAL_DRIVER' | 'BUS_STATION' | 'PICKUP'>('LOCAL_DRIVER');
  const [pickupSlot, setPickupSlot] = useState('17:00 - 18:00 hôm nay');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'VIETQR' | 'CREDIT_BOOK'>('COD');
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
  const [eligibleCreditShops, setEligibleCreditShops] = useState<number[]>([]);
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [platformVoucherCode, setPlatformVoucherCode] = useState(
    () => localStorage.getItem('choxa_qr_voucher') || ''
  );
  const [shopVoucherCodes, setShopVoucherCodes] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [placedOrders, setPlacedOrders] = useState<any[] | null>(null);

  const applySavedAddress = (addr: any) => {
    setSelectedAddressId(addr.id);
    setReceiverName(addr.recipientName);
    setReceiverPhone(addr.phone);
    setPId(addr.provinceId);
    setDId(addr.districtId);
    setWId(addr.wardId);
    setAddressDetail(addr.streetDetail);
  };

  React.useEffect(() => {
    apiFetch<{ eligibleShopIds: number[] }>('/api/orders/credit-eligibility')
      .then((res) => setEligibleCreditShops(res.eligibleShopIds || []))
      .catch(() => {});
    apiFetch<{ addresses: any[] }>('/api/user/addresses')
      .then((res) => {
        const list = res.addresses || [];
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault === 1) || list[0];
        if (def) applySavedAddress(def);
      })
      .catch(() => {});
  }, []);

  const activeGroups = groups
    .map((g) => ({
      ...g,
      items: cartItemIds ? g.items.filter((i) => cartItemIds.includes(i.id)) : g.items,
    }))
    .filter((g) => g.items.length > 0);

  const platformVouchers = vouchers.filter((v) => v.scope === 'PLATFORM');

  const estimatedTotal = Math.max(
    0,
    activeGroups.reduce((total, g) => {
      const sub = g.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
      const ship =
        deliveryMethod === 'PICKUP'
          ? 0
          : g.shopWardId === wId
            ? g.shippingFeeWard
            : g.shippingFeeDistrict;
      return total + sub + ship;
    }, 0) - (useLoyaltyPoints ? user?.loyaltyPoints || 0 : 0)
  );

  const canUseCreditBook =
    activeGroups.length > 0 &&
    activeGroups.every((g) => eligibleCreditShops.includes(g.shopId));

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ orders: any[] }>('/api/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          cartItemIds,
          receiverName,
          receiverPhone,
          provinceId: pId,
          districtId: dId,
          wardId: wId,
          addressDetail,
          deliveryMethod,
          pickupSlot,
          paymentMethod,
          useLoyaltyPoints,
          platformVoucherCode,
          shopVoucherCodes,
          referralSource: localStorage.getItem('choxa_qr_ref') || undefined,
          note,
        }),
      });
      localStorage.removeItem('choxa_qr_ref');
      localStorage.removeItem('choxa_qr_voucher');
      setPlacedOrders(res.orders);
      await refreshCart();
    } catch (err: any) {
      alert(err?.message || 'Đặt hàng thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  if (placedOrders) {
    return (
      <div className="min-h-screen">
        <ShopeeHeader />
        <main className="max-w-2xl mx-auto px-3 py-8">
          <div className="bg-white rounded-lg shadow p-6 text-center space-y-4">
            <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
            <h1 className="text-xl font-bold text-gray-900">Đặt Hàng Thành Công!</h1>
            <p className="text-xs text-gray-600">
              Đại lý địa phương đã nhận đơn và sẽ chuẩn bị giao hàng trong 15–30 phút.
            </p>

            <div className="space-y-4 text-left">
              {placedOrders.map((o) => (
                <div key={o.id} className="border rounded p-4 bg-gray-50 space-y-2">
                  <div className="flex justify-between text-sm font-bold">
                    <span>Đơn #{o.orderCode} ({o.shopName})</span>
                    <span className="text-[#ee4d2d]">{formatVnd(o.totalAmount)}</span>
                  </div>
                  <div className="text-xs text-gray-600">
                    Phương thức: {o.paymentMethod === 'VIETQR' ? 'Chuyển khoản VietQR' : 'Thanh toán khi nhận hàng (COD)'}
                  </div>
                  {o.vietQrUrl && (
                    <div className="mt-3 p-3 bg-white rounded border text-center">
                      <div className="text-xs font-bold text-[#ee4d2d] mb-2 flex items-center justify-center gap-1">
                        <QrCode className="w-4 h-4" /> Quét mã VietQR để thanh toán cho Đại lý
                      </div>
                      <img src={o.vietQrUrl} alt="VietQR" className="w-56 mx-auto rounded" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-center gap-3 pt-2">
              <Link to="/orders" className="bg-[#ee4d2d] text-white px-5 py-2.5 rounded text-sm font-bold">
                Xem Đơn Mua
              </Link>
              <Link to="/" className="border px-5 py-2.5 rounded text-sm font-semibold">
                Tiếp tục mua sắm
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] pb-32 md:pb-12 overflow-x-hidden">
      <ShopeeHeader />
      <main className="max-w-5xl mx-auto px-2.5 sm:px-3 py-4 sm:py-5">
        <form onSubmit={handleCheckout} className="space-y-4">
          {/* 3-level Address + Saved Address Book Switcher */}
          <div className="bg-white rounded-sm shadow-xs p-5 border-t-4 border-[#ee4d2d]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="font-bold text-sm text-[#ee4d2d] flex items-center gap-2">
                <MapPin className="w-4 h-4" /> Địa Chỉ Nhận Hàng (3 Cấp + Thôn/Xóm)
              </h2>
              <Link to="/account/addresses" className="text-xs text-blue-600 hover:underline font-semibold">
                Quản lý sổ địa chỉ →
              </Link>
            </div>
            {savedAddresses.length > 0 && (
              <div className="flex gap-2 overflow-x-auto scrollbar-none pb-3 mb-3 border-b">
                {savedAddresses.map((addr) => (
                  <button
                    type="button"
                    key={addr.id}
                    onClick={() => applySavedAddress(addr)}
                    className={`shrink-0 max-w-[260px] text-left p-2.5 rounded-lg border text-xs cursor-pointer ${
                      selectedAddressId === addr.id
                        ? 'border-[#ee4d2d] bg-orange-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="font-bold text-gray-900 truncate">
                      {addr.label === 'CO_QUAN' ? '🏢 Cơ quan' : '🏠 Nhà riêng'} • {addr.recipientName}
                    </div>
                    <div className="text-[11px] text-gray-500 truncate mt-0.5">{addr.fullAddress}</div>
                  </button>
                ))}
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-3 mb-3">
              <input
                required
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                placeholder="Họ tên người nhận"
                className="border rounded px-3 py-2 text-sm"
              />
              <input
                required
                value={receiverPhone}
                onChange={(e) => setReceiverPhone(e.target.value)}
                placeholder="Số điện thoại"
                className="border rounded px-3 py-2 text-sm"
              />
            </div>
            <div className="grid sm:grid-cols-3 gap-3 mb-3">
              <select
                value={pId}
                onChange={(e) => setPId(Number(e.target.value))}
                className="border rounded px-3 py-2 text-sm"
              >
                {provinces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={dId}
                onChange={(e) => setDId(Number(e.target.value))}
                className="border rounded px-3 py-2 text-sm"
              >
                {districts
                  .filter((d) => d.provinceId === pId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
              <select
                value={wId}
                onChange={(e) => setWId(Number(e.target.value))}
                className="border rounded px-3 py-2 text-sm"
              >
                {wards
                  .filter((w) => w.districtId === dId)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
              </select>
            </div>
            <input
              required
              value={addressDetail}
              onChange={(e) => setAddressDetail(e.target.value)}
              placeholder="Số nhà, Thôn, Xóm, Ngõ..."
              className="w-full border rounded px-3 py-2 text-sm"
            />
          </div>

          {/* Order Items Grouped By Shop */}
          {activeGroups.map((g) => {
            const shopVouchers = vouchers.filter((v) => v.scope === 'SHOP' && v.shopId === g.shopId);
            const ship = g.shopWardId === wId ? g.shippingFeeWard : g.shippingFeeDistrict;
            return (
              <div key={g.shopId} className="bg-white rounded-sm shadow-xs p-5 space-y-3">
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="font-bold text-sm flex items-center gap-1.5">
                    <Store className="w-4 h-4 text-[#ee4d2d]" /> {g.shopName}
                  </span>
                  <span className="text-xs text-emerald-700 font-semibold">
                    Phí ship địa phương: {formatVnd(ship)}
                  </span>
                </div>
                {g.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-3">
                      <img src={item.imageUrl} alt="" className="w-12 h-12 rounded object-cover border" />
                      <div>
                        <div className="font-medium text-gray-800">{item.productName}</div>
                        {item.variantName && (
                          <div className="text-xs text-gray-500">{item.variantName}</div>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-[#ee4d2d]">{formatVnd(item.unitPrice)}</div>
                      <div className="text-xs text-gray-500">x{item.quantity}</div>
                    </div>
                  </div>
                ))}

                {/* Shop Voucher */}
                <div className="pt-2 border-t flex flex-wrap items-center gap-2 text-xs">
                  <Tag className="w-4 h-4 text-[#ee4d2d]" />
                  <span className="font-semibold">Voucher của Shop:</span>
                  <input
                    value={shopVoucherCodes[String(g.shopId)] || ''}
                    onChange={(e) =>
                      setShopVoucherCodes((prev) => ({
                        ...prev,
                        [String(g.shopId)]: e.target.value,
                      }))
                    }
                    placeholder="Nhập mã giảm giá Shop"
                    className="border rounded px-2.5 py-1 text-xs"
                  />
                  {shopVouchers.map((sv) => (
                    <button
                      type="button"
                      key={sv.id}
                      onClick={() =>
                        setShopVoucherCodes((prev) => ({ ...prev, [String(g.shopId)]: sv.code }))
                      }
                      className="bg-orange-50 text-[#ee4d2d] border border-[#ee4d2d]/40 px-2 py-0.5 rounded font-semibold cursor-pointer"
                    >
                      Dùng {sv.code}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}

          {/* Platform Voucher & Payment Method */}
          <div className="bg-white rounded-sm shadow-xs p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Tag className="w-4 h-4 text-[#ee4d2d]" />
              <span className="font-bold text-gray-800">Mã Giảm Giá Toàn Sàn (Huyện/Tỉnh):</span>
              <input
                value={platformVoucherCode}
                onChange={(e) => setPlatformVoucherCode(e.target.value)}
                placeholder="VD: CHOXA15K"
                className="border rounded px-3 py-1.5 text-xs"
              />
              {platformVouchers.map((pv) => (
                <button
                  type="button"
                  key={pv.id}
                  onClick={() => setPlatformVoucherCode(pv.code)}
                  className="bg-orange-50 text-[#ee4d2d] border border-[#ee4d2d]/40 px-2.5 py-1 rounded font-bold cursor-pointer"
                >
                  {pv.code} ({pv.title})
                </button>
              ))}
            </div>

            {/* V2: 3 Flexible Local Delivery Methods */}
            <div className="border-t pt-4">
              <div className="font-bold text-sm mb-2">🚚 Phương Thức Giao Nhận Địa Phương</div>
              <div className="grid sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setDeliveryMethod('LOCAL_DRIVER')}
                  className={`p-3 rounded border text-left text-xs cursor-pointer ${
                    deliveryMethod === 'LOCAL_DRIVER'
                      ? 'border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]'
                      : 'border-gray-200'
                  }`}
                >
                  <div className="font-bold">1. Shipper / Xe ôm Xã</div>
                  <div className="text-[11px] text-gray-500">Giao nhanh 15–30 phút tận cổng</div>
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMethod('BUS_STATION')}
                  className={`p-3 rounded border text-left text-xs cursor-pointer ${
                    deliveryMethod === 'BUS_STATION'
                      ? 'border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]'
                      : 'border-gray-200'
                  }`}
                >
                  <div className="font-bold">2. Gửi Nhà Xe / Xe Buýt</div>
                  <div className="text-[11px] text-gray-500">Tuyến Huyện - Tỉnh (kèm SĐT phụ xe)</div>
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMethod('PICKUP')}
                  className={`p-3 rounded border text-left text-xs cursor-pointer ${
                    deliveryMethod === 'PICKUP'
                      ? 'border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]'
                      : 'border-gray-200'
                  }`}
                >
                  <div className="font-bold">3. Tự Ghé Tiệm Lấy (0đ Ship)</div>
                  <div className="text-[11px] text-emerald-700 font-semibold">Miễn phí ship 100%</div>
                </button>
              </div>
              {deliveryMethod === 'PICKUP' && (
                <input
                  value={pickupSlot}
                  onChange={(e) => setPickupSlot(e.target.value)}
                  placeholder="Khung giờ ghé tiệm lấy hàng (VD: 17h - 18h hôm nay)"
                  className="mt-2 w-full border rounded px-3 py-2 text-xs"
                />
              )}
            </div>

            <div className="border-t pt-4">
              <div className="font-bold text-sm mb-2 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#ee4d2d]" /> Phương Thức Thanh Toán
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('COD')}
                  className={`px-4 py-2.5 rounded border text-xs font-bold cursor-pointer ${
                    paymentMethod === 'COD'
                      ? 'border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]'
                      : 'border-gray-200'
                  }`}
                >
                  Thanh toán khi nhận hàng (COD)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('VIETQR')}
                  className={`px-4 py-2.5 rounded border text-xs font-bold cursor-pointer ${
                    paymentMethod === 'VIETQR'
                      ? 'border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]'
                      : 'border-gray-200'
                  }`}
                >
                  Chuyển khoản nhanh VietQR
                </button>
                {canUseCreditBook && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CREDIT_BOOK')}
                    className={`px-4 py-2.5 rounded border text-xs font-bold cursor-pointer ${
                      paymentMethod === 'CREDIT_BOOK'
                        ? 'border-amber-500 bg-amber-50 text-amber-900'
                        : 'border-gray-200'
                    }`}
                  >
                    📒 Ghi Sổ Nợ Tạp Hóa (Khách Quen)
                  </button>
                )}
              </div>

              {(user?.loyaltyPoints || 0) > 0 && (
                <label className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useLoyaltyPoints}
                    onChange={(e) => setUseLoyaltyPoints(e.target.checked)}
                  />
                  Dùng {(user?.loyaltyPoints || 0).toLocaleString('vi-VN')} Xu điểm danh (Giảm ngay{' '}
                  {formatVnd(user?.loyaltyPoints || 0)})
                </label>
              )}
            </div>

            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Lời nhắn cho Đại lý / Shipper địa phương..."
              className="w-full border rounded px-3 py-2 text-sm"
            />

            <div className="flex flex-wrap items-center justify-between pt-4 border-t gap-3">
              <div>
                <div className="text-xs text-gray-500">Tổng thanh toán dự kiến (chưa trừ voucher):</div>
                <div className="text-2xl font-black text-[#ee4d2d]">{formatVnd(estimatedTotal)}</div>
              </div>
              <button
                type="submit"
                disabled={submitting || activeGroups.length === 0}
                className="bg-[#ee4d2d] hover:bg-[#d73211] text-white font-bold px-8 py-3 rounded text-sm cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Đang đặt hàng...' : 'ĐẶT HÀNG NGAY'}
              </button>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
