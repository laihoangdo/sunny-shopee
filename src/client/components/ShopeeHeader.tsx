import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  MapPin,
  Search,
  ShoppingCart,
  Store,
  ShieldCheck,
  User,
  LogOut,
  MessageCircle,
  Package,
  ChevronDown,
  Bell,
  Newspaper,
  Bike,
  Boxes,
  Coins,
  Wrench,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocationArea } from '../context/LocationContext';
import { useCart } from '../context/CartContext';
import { useChat } from '../context/ChatContext';
import { useRealtimeNotifications } from '../context/NotificationContext';
import { apiFetch } from '../lib/api';
import { formatTime } from '../lib/format';
import { ResponsiveModal } from './ResponsiveModal';
import { MobileBottomBar } from './MobileBottomBar';
import { ThemeToggle } from './ThemeToggle';

const QUICK_KEYWORDS = ['Gạo ST25', 'Sữa tươi TH', 'Nước mắm', 'Mì Hảo Hảo', 'Dầu ăn', 'Nước giặt'];

export function ShopeeHeader({
  searchQuery = '',
  onSearch,
}: {
  searchQuery?: string;
  onSearch?: (q: string) => void;
}) {
  const { user, logout } = useAuth();
  const {
    provinces,
    districts,
    wards,
    provinceId,
    districtId,
    wardId,
    setLocation,
    locationLabel,
    gpsSource,
    gpsLoading,
    requestGpsLocation,
  } = useLocationArea();
  const { totalItems } = useCart();
  const { openChat } = useChat();
  const { unreadChatCount, unreadSystemCount, setUnreadSystemCount } = useRealtimeNotifications();
  const navigate = useNavigate();

  const [q, setQ] = useState(searchQuery);
  const [showLocModal, setShowLocModal] = useState(false);
  const [tmpP, setTmpP] = useState<number | null>(provinceId);
  const [tmpD, setTmpD] = useState<number | null>(districtId);
  const [tmpW, setTmpW] = useState<number | null>(wardId);
  const [showNotif, setShowNotif] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);

  const loadNotifs = () => {
    if (!user) return;
    apiFetch<{ notifications: any[]; unreadCount: number }>('/api/notifications')
      .then((res) => {
        setNotifs(res.notifications || []);
        setUnreadSystemCount(res.unreadCount || 0);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifs();
  }, [user]);

  const filteredDistricts = districts.filter((d) => !tmpP || d.provinceId === tmpP);
  const filteredWards = wards.filter((w) => !tmpD || w.districtId === tmpD);

  const shortLocation =
    wards.find((w) => w.id === wardId)?.name ||
    districts.find((d) => d.id === districtId)?.name ||
    'Toàn quốc';

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearch) onSearch(q);
    else navigate(`/?q=${encodeURIComponent(q)}`);
  };

  const applyLocation = () => {
    setLocation({ provinceId: tmpP, districtId: tmpD, wardId: tmpW });
    setShowLocModal(false);
  };

  const openLocationPicker = () => {
    setTmpP(provinceId);
    setTmpD(districtId);
    setTmpW(wardId);
    setShowLocModal(true);
  };

  return (
    <>
      <header className="shopee-gradient text-white sticky top-0 z-40 shadow-md pt-safe">
        {/* Desktop & Tablet (>= 768px) Top Utility Bar */}
        <div className="hidden md:flex max-w-7xl mx-auto px-3 py-1.5 items-center justify-between text-xs gap-2 border-b border-white/15">
          <div className="flex items-center gap-3">
            <button
              onClick={openLocationPicker}
              className="flex items-center gap-1 bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-full transition cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-yellow-200" />
              <span className="font-medium truncate max-w-[220px]">Khu vực: {locationLabel}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={async () => {
                const ok = await requestGpsLocation();
                if (!ok) alert('Không lấy được GPS trình duyệt — đang dùng tọa độ tâm Xã của bạn.');
                else navigate('/?near=1');
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full font-bold transition cursor-pointer ${
                gpsSource === 'GPS'
                  ? 'bg-emerald-400 text-gray-900'
                  : 'bg-white/20 hover:bg-white/30 text-yellow-100'
              }`}
            >
              📍 {gpsLoading ? 'Đang định vị...' : gpsSource === 'GPS' ? 'GPS Quanh đây ✓' : 'Quanh đây'}
            </button>
            <Link to="/services" className="inline-flex items-center gap-1 hover:underline font-bold text-yellow-200">
              <Wrench className="w-3.5 h-3.5" /> Gọi Thợ Xã
            </Link>
            <Link to="/community" className="inline-flex items-center gap-1 hover:underline font-medium">
              <Newspaper className="w-3.5 h-3.5 text-yellow-200" /> Chợ Quê
            </Link>
            <Link to="/seller" className="inline-flex items-center gap-1 hover:underline">
              <Store className="w-3.5 h-3.5" /> Kênh Đại Lý
            </Link>
            {user?.role === 'SUB_ADMIN' && (
              <Link to="/partner" className="inline-flex items-center gap-1 bg-indigo-500 text-white font-semibold px-2 py-0.5 rounded">
                <Users className="w-3.5 h-3.5" /> Trưởng Trạm
              </Link>
            )}
            {(user?.role === 'VENDOR' || user?.role === 'ADMIN') && (
              <Link to="/b2b-wholesale" className="inline-flex items-center gap-1 hover:underline text-yellow-200 font-semibold">
                <Boxes className="w-3.5 h-3.5" /> Chợ Sỉ B2B
              </Link>
            )}
            {user?.role === 'DRIVER' && (
              <Link to="/driver" className="inline-flex items-center gap-1 bg-emerald-400 text-gray-900 font-semibold px-2 py-0.5 rounded">
                <Bike className="w-3.5 h-3.5" /> Shipper Xã
              </Link>
            )}
            {user?.role === 'ADMIN' && (
              <Link to="/admin" className="inline-flex items-center gap-1 bg-yellow-400 text-gray-900 font-semibold px-2 py-0.5 rounded">
                <ShieldCheck className="w-3.5 h-3.5" /> Quản Trị Sàn
              </Link>
            )}
          </div>

          <div className="flex items-center gap-3 relative">
            <ThemeToggle variant="header" showLabel />
            {user ? (
              <>
                <span className="inline-flex items-center gap-1 bg-white/15 px-2 py-0.5 rounded-full text-yellow-200 font-bold">
                  <Coins className="w-3.5 h-3.5" /> {(user.loyaltyPoints || 0).toLocaleString('vi-VN')} Xu
                </span>
                <button
                  onClick={async () => {
                    loadNotifs();
                    setShowNotif((s) => !s);
                    if (unreadSystemCount > 0) {
                      await apiFetch('/api/notifications/read-all', { method: 'POST' }).catch(() => {});
                      setUnreadSystemCount(0);
                    }
                  }}
                  className="relative inline-flex items-center gap-1 hover:underline cursor-pointer"
                  title="Thông báo toàn Xã"
                >
                  <Bell className="w-4 h-4" />
                  {unreadSystemCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 bg-yellow-300 text-gray-900 text-[9px] font-black min-w-[15px] h-4 px-1 rounded-full flex items-center justify-center">
                      {unreadSystemCount}
                    </span>
                  )}
                </button>
                {showNotif && (
                  <div className="absolute right-0 top-7 w-80 bg-white text-gray-900 rounded-lg shadow-2xl border z-50 overflow-hidden">
                    <div className="px-3 py-2 bg-orange-50 border-b font-bold text-xs text-[#ee4d2d] flex justify-between">
                      <span>Thông báo &amp; Tin đẩy toàn Xã</span>
                      <button onClick={() => setShowNotif(false)} className="cursor-pointer">✕</button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y">
                      {notifs.length === 0 ? (
                        <div className="p-4 text-center text-gray-400 text-xs">Chưa có thông báo</div>
                      ) : (
                        notifs.map((n) => (
                          <Link
                            key={n.id}
                            to={n.linkUrl || '/'}
                            onClick={() => setShowNotif(false)}
                            className="block p-3 hover:bg-gray-50"
                          >
                            <div className="font-bold text-xs text-gray-900">{n.title}</div>
                            <div className="text-[11px] text-gray-600 mt-0.5">{n.body}</div>
                            <div className="text-[10px] text-gray-400 mt-1">{formatTime(n.createdAt)}</div>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                )}
                <button
                  onClick={openChat}
                  className="relative inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Chat
                  {unreadChatCount > 0 && (
                    <span className="bg-red-600 ring-1 ring-white text-white text-[9px] font-black min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center animate-pulse">
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  )}
                </button>
                <Link to="/account/orders" className="inline-flex items-center gap-1 hover:underline">
                  <Package className="w-3.5 h-3.5" /> Đơn mua
                </Link>
                <Link
                  to="/account"
                  className="inline-flex items-center gap-1.5 font-bold text-yellow-100 hover:underline max-w-[160px]"
                  title="Quản lý tài khoản cá nhân"
                >
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{user.fullName}</span>
                </Link>
                <button
                  onClick={async () => {
                    await logout();
                    navigate('/login');
                  }}
                  className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Thoát
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1 font-semibold bg-white text-[#ee4d2d] px-2.5 py-0.5 rounded"
              >
                <User className="w-3.5 h-3.5" /> Đăng nhập / Đăng ký
              </Link>
            )}
          </div>
        </div>

        {/* Main Header Row (Compact Shopee App Bar on Mobile, Spacious on Desktop) */}
        <div className="max-w-7xl mx-auto px-2.5 md:px-3 py-2 md:py-3 flex items-center gap-2 md:gap-5">
          {/* Desktop Logo */}
          <Link to="/" className="hidden md:flex items-center gap-2 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-white text-[#ee4d2d] flex items-center justify-center font-black text-xl shadow">
              S
            </div>
            <div className="leading-tight">
              <div className="font-black text-lg tracking-tight">CHỢ XÃ</div>
              <div className="text-[10px] text-white/90">Shopee Địa Phương</div>
            </div>
          </Link>

          {/* Mobile Compact Location Pill */}
          <button
            type="button"
            onClick={openLocationPicker}
            className="md:hidden shrink-0 min-h-[40px] bg-white/20 hover:bg-white/30 px-2.5 py-1.5 rounded-full flex items-center gap-1 text-[11px] font-bold max-w-[116px] cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-yellow-200 shrink-0" />
            <span className="truncate">{shortLocation}</span>
            <ChevronDown className="w-3 h-3 shrink-0" />
          </button>

          {/* Smart Search Bar */}
          <div className="flex-1 min-w-0">
            <form
              onSubmit={handleSubmitSearch}
              className="flex items-center bg-white rounded-md md:rounded-sm p-0.5 md:p-1 shadow-sm"
            >
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tìm gạo, sữa, tạp hóa..."
                className="flex-1 min-w-0 px-2.5 py-1.5 text-sm text-gray-800 outline-none bg-transparent"
              />
              <button
                type="submit"
                className="min-h-[38px] min-w-[40px] bg-[#ee4d2d] hover:bg-[#d73211] text-white px-3 md:px-5 rounded-sm flex items-center justify-center gap-1 text-sm font-medium cursor-pointer shrink-0"
                aria-label="Tìm kiếm"
              >
                <Search className="w-4 h-4" />
                <span className="hidden md:inline">Tìm</span>
              </button>
            </form>
            <div className="hidden md:flex items-center gap-3 mt-1.5 text-[11px] text-white/90 overflow-x-auto scrollbar-none">
              {QUICK_KEYWORDS.map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => {
                    setQ(kw);
                    if (onSearch) onSearch(kw);
                    else navigate(`/?q=${encodeURIComponent(kw)}`);
                  }}
                  className="hover:underline whitespace-nowrap cursor-pointer"
                >
                  {kw}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Quick Theme Toggle */}
          <ThemeToggle variant="icon" className="md:hidden" />

          {/* Cart Button */}
          <Link
            to="/cart"
            className="relative min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-white/15 rounded-lg transition shrink-0"
            title="Giỏ hàng"
          >
            <ShoppingCart className="w-6 h-6" />
            {totalItems > 0 && (
              <span className="absolute top-0.5 right-0.5 bg-white text-[#ee4d2d] text-[10px] font-black min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center shadow">
                {totalItems}
              </span>
            )}
          </Link>
        </div>
      </header>

      {/* 3-Level Administrative Location Picker (Bottom Sheet on Mobile, Modal on Desktop) */}
      <ResponsiveModal
        open={showLocModal}
        onClose={() => setShowLocModal(false)}
        title={
          <span className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#ee4d2d]" /> Chọn Khu Vực Mua Sắm (3 Cấp)
          </span>
        }
        maxWidthClass="md:max-w-md"
      >
        <p className="text-xs text-gray-500 mb-4">
          Ưu tiên hiển thị đại lý &amp; sản phẩm ngay tại Xã/Phường của bạn để giao nhanh 15–30 phút.
        </p>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              1. Tỉnh / Thành phố
            </label>
            <select
              value={tmpP ?? ''}
              onChange={(e) => {
                const val = e.target.value ? Number(e.target.value) : null;
                setTmpP(val);
                setTmpD(null);
                setTmpW(null);
              }}
              className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Tất cả Tỉnh/Thành --</option>
              {provinces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              2. Quận / Huyện
            </label>
            <select
              value={tmpD ?? ''}
              onChange={(e) => {
                const val = e.target.value ? Number(e.target.value) : null;
                setTmpD(val);
                setTmpW(null);
              }}
              className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Tất cả Quận/Huyện --</option>
              {filteredDistricts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              3. Xã / Phường / Thị trấn
            </label>
            <select
              value={tmpW ?? ''}
              onChange={(e) => setTmpW(e.target.value ? Number(e.target.value) : null)}
              className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Tất cả Xã/Phường --</option>
              {filteredWards.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-5 pt-3 border-t">
          <button
            type="button"
            onClick={() => {
              setLocation({ provinceId: null, districtId: null, wardId: null });
              setShowLocModal(false);
            }}
            className="min-h-[44px] px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-lg cursor-pointer"
          >
            Xem toàn quốc
          </button>
          <button
            type="button"
            onClick={applyLocation}
            className="min-h-[44px] px-5 py-2 text-sm font-bold bg-[#ee4d2d] text-white rounded-lg hover:bg-[#d73211] cursor-pointer"
          >
            Áp dụng khu vực
          </button>
        </div>
      </ResponsiveModal>

      {/* Shopee Mobile 5-Tab Bottom Navigation Bar (< 768px) */}
      <MobileBottomBar />
    </>
  );
}
