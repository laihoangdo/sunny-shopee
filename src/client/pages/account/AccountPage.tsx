import React, { useEffect, useState, useCallback } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  User,
  MapPin,
  Package,
  Coins,
  Tag,
  BookOpen,
  Store,
  Bike,
  ChevronRight,
  ArrowLeft,
  Camera,
  Plus,
  Trash2,
  CheckCircle2,
  QrCode,
  MessageCircle,
  RotateCcw,
  Star,
  Clock,
  Truck,
  Box,
  LogOut,
  ShieldCheck,
  Image as ImageIcon,
} from 'lucide-react';
import { ShopeeHeader } from '../../components/ShopeeHeader';
import { ResponsiveModal } from '../../components/ResponsiveModal';
import { ThemeModeSelector } from '../../components/ThemeToggle';
import { useAuth } from '../../context/AuthContext';
import { useLocationArea } from '../../context/LocationContext';
import { useCart } from '../../context/CartContext';
import { useChat } from '../../context/ChatContext';
import { apiFetch, uploadImageToR2 } from '../../lib/api';
import { formatTime, formatVnd, googleMapsDirUrl, ORDER_STATUS_META } from '../../lib/format';

type AccountSection =
  | 'hub'
  | 'profile'
  | 'addresses'
  | 'orders'
  | 'coins'
  | 'vouchers'
  | 'debts'
  | 'upgrade';

function resolveSection(pathname: string): AccountSection {
  if (pathname.startsWith('/account/profile')) return 'profile';
  if (pathname.startsWith('/account/addresses')) return 'addresses';
  if (pathname.startsWith('/account/orders')) return 'orders';
  if (pathname.startsWith('/account/coins')) return 'coins';
  if (pathname.startsWith('/account/vouchers')) return 'vouchers';
  if (pathname.startsWith('/account/debts')) return 'debts';
  if (pathname.startsWith('/account/upgrade')) return 'upgrade';
  return 'hub';
}

const ORDER_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ xác nhận' },
  { key: 'PREPARING', label: 'Đang chuẩn bị' },
  { key: 'SHIPPING', label: 'Đang giao' },
  { key: 'COMPLETED', label: 'Hoàn thành' },
  { key: 'CANCELLED', label: 'Đã hủy' },
];

export function AccountPage() {
  const { user, refreshUser, logout } = useAuth();
  const { provinces, districts, wards } = useLocationArea();
  const { refreshCart } = useCart();
  const { openChatWithShop, openChat } = useChat();
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const section = resolveSection(pathname);
  // On desktop, /account defaults to showing 'profile' in the right pane
  const desktopSection: AccountSection = section === 'hub' ? 'profile' : section;

  const [summary, setSummary] = useState<any>(null);
  const [profileForm, setProfileForm] = useState<any>(null);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Addresses
  const [addresses, setAddresses] = useState<any[]>([]);
  const [showAddrModal, setShowAddrModal] = useState(false);
  const [addrForm, setAddrForm] = useState({
    recipientName: '',
    phone: '',
    provinceId: 1,
    districtId: 1,
    wardId: 1,
    streetDetail: '',
    latitude: null as number | null,
    longitude: null as number | null,
    label: 'NHA_RIENG' as 'NHA_RIENG' | 'CO_QUAN',
    isDefault: true,
  });

  // Orders
  const [orderStatus, setOrderStatus] = useState(searchParams.get('status') || 'ALL');
  const [orders, setOrders] = useState<any[]>([]);
  const [reviewTarget, setReviewTarget] = useState<{
    orderId: number;
    productId: number;
    productName: string;
  } | null>(null);
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '', images: [] as string[] });

  // Coins, Vouchers, Debts
  const [coinsData, setCoinsData] = useState<any>({ loyaltyPoints: 0, checkinStreak: 0, history: [] });
  const [vouchersData, setVouchersData] = useState<any>({ vouchers: [], shopLoyalties: [] });
  const [debtsData, setDebtsData] = useState<any>({ totalUnpaid: 0, debts: [] });
  const [debtQr, setDebtQr] = useState<any>(null);

  // Role Upgrade
  const [upgradeForm, setUpgradeForm] = useState({
    targetRole: 'VENDOR' as 'VENDOR' | 'DRIVER',
    shopName: '',
    phone: user?.phone || '',
    provinceId: 1,
    districtId: 1,
    wardId: 1,
    addressDetail: '',
    latitude: 21.1408,
    longitude: 105.8475,
  });

  const loadSummary = useCallback(async () => {
    const res = await apiFetch<any>('/api/user/summary');
    setSummary(res);
    if (res.profile) {
      setProfileForm(res.profile);
    }
  }, []);

  useEffect(() => {
    loadSummary().catch(() => {});
  }, [loadSummary]);

  useEffect(() => {
    const st = searchParams.get('status');
    if (st) setOrderStatus(st);
  }, [searchParams]);

  const loadSectionData = useCallback(async () => {
    if (desktopSection === 'addresses' || section === 'addresses') {
      const res = await apiFetch<{ addresses: any[] }>('/api/user/addresses');
      setAddresses(res.addresses || []);
    } else if (desktopSection === 'orders' || section === 'orders') {
      const res = await apiFetch<{ orders: any[] }>(`/api/user/orders?status=${orderStatus}`);
      setOrders(res.orders || []);
    } else if (desktopSection === 'coins' || section === 'coins') {
      const res = await apiFetch<any>('/api/user/coins');
      setCoinsData(res);
    } else if (desktopSection === 'vouchers' || section === 'vouchers') {
      const res = await apiFetch<any>('/api/user/vouchers');
      setVouchersData(res);
    } else if (desktopSection === 'debts' || section === 'debts') {
      const res = await apiFetch<any>('/api/user/debts');
      setDebtsData(res);
    }
  }, [desktopSection, section, orderStatus]);

  useEffect(() => {
    loadSectionData().catch(() => {});
  }, [loadSectionData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/user/profile', {
      method: 'PUT',
      body: JSON.stringify(profileForm),
    });
    await refreshUser();
    await loadSummary();
    alert('Đã cập nhật hồ sơ cá nhân!');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ ok: boolean; createdFirstPassword?: boolean }>(
        '/api/user/change-password',
        {
          method: 'POST',
          body: JSON.stringify(pwdForm),
        }
      );
      setPwdForm({ currentPassword: '', newPassword: '' });
      await loadSummary();
      await refreshUser();
      alert(
        res.createdFirstPassword
          ? 'Đã tạo mật khẩu đăng nhập thành công! Bạn có thể dùng Email + Mật khẩu hoặc Google/Facebook.'
          : 'Đổi mật khẩu thành công!'
      );
    } catch (err: any) {
      alert(err?.message || 'Lỗi đổi mật khẩu');
    }
  };

  const handleCreateAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/user/addresses', {
      method: 'POST',
      body: JSON.stringify(addrForm),
    });
    setShowAddrModal(false);
    setAddrForm({
      recipientName: user?.fullName || '',
      phone: user?.phone || '',
      provinceId: 1,
      districtId: 1,
      wardId: 1,
      streetDetail: '',
      latitude: null,
      longitude: null,
      label: 'NHA_RIENG',
      isDefault: false,
    });
    loadSectionData();
  };

  const handleCancelOrder = async (orderId: number) => {
    const reason = prompt('Lý do hủy đơn hàng (VD: Đổi ý, đặt nhầm địa chỉ):', 'Đổi ý');
    if (reason === null) return;
    await apiFetch(`/api/user/orders/${orderId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    alert('Đã hủy đơn hàng & hoàn lại tồn kho / Xu (nếu có)!');
    loadSummary();
    loadSectionData();
    refreshUser();
  };

  const handleConfirmReceived = async (orderId: number) => {
    if (!confirm('Xác nhận bạn đã nhận đủ hàng? Bạn sẽ nhận ngay +500 Xu thưởng!')) return;
    await apiFetch(`/api/user/orders/${orderId}/confirm-received`, { method: 'POST' });
    alert('🎉 Cảm ơn bạn! Đã cộng +500 Xu vào Ví Xu của bạn.');
    loadSummary();
    loadSectionData();
    refreshUser();
  };

  const handleReorder = async (orderId: number) => {
    await apiFetch(`/api/user/orders/${orderId}/reorder`, { method: 'POST' });
    await refreshCart();
    navigate('/cart');
  };

  const handlePayDebtQr = async (debtId: number) => {
    const res = await apiFetch<any>(`/api/user/debts/${debtId}/pay-qr`, { method: 'POST' });
    setDebtQr(res);
  };

  const menuItems = [
    { id: 'profile', path: '/account/profile', label: 'Hồ sơ cá nhân', icon: User },
    { id: 'addresses', path: '/account/addresses', label: 'Sổ địa chỉ nhận hàng', icon: MapPin },
    { id: 'orders', path: '/account/orders', label: 'Đơn mua của tôi', icon: Package },
    { id: 'coins', path: '/account/coins', label: 'Ví Xu & Điểm danh', icon: Coins },
    { id: 'vouchers', path: '/account/vouchers', label: 'Kho Voucher cá nhân', icon: Tag },
    { id: 'debts', path: '/account/debts', label: 'Sổ ghi nợ tạp hóa', icon: BookOpen },
    { id: 'upgrade', path: '/account/upgrade', label: 'Mở Đại Lý / Shipper Xã', icon: Store },
  ];

  const renderSectionContent = (activeSec: AccountSection) => {
    // 1. PROFILE
    if (activeSec === 'profile' && profileForm) {
      const hasPassword = profileForm.hasPassword !== false && profileForm.has_password !== false;
      const isSocialAccount =
        profileForm.authProvider === 'GOOGLE' ||
        profileForm.authProvider === 'FACEBOOK' ||
        Boolean(profileForm.googleId) ||
        Boolean(profileForm.facebookId);
      const missingContactOrAddr =
        !profileForm.phone?.trim() || !profileForm.addressDetail?.trim();

      return (
        <div className="space-y-5">
          {isSocialAccount && missingContactOrAddr && (
            <div className="bg-orange-50 border border-orange-300 rounded-xl p-3.5 text-xs text-[#c23b1e] font-semibold flex items-start gap-2">
              <span className="text-base leading-none">⚠️</span>
              <span>
                Vui lòng cập nhật <strong>Số điện thoại</strong> &amp; <strong>Địa chỉ Xã/Huyện</strong> để đặt hàng nhanh hơn!
              </span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="bg-white rounded-xl shadow-xs p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
              <h2 className="font-bold text-base">Hồ Sơ Cá Nhân</h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {(profileForm.googleId || profileForm.authProvider === 'GOOGLE') && (
                  <span className="inline-flex items-center gap-1 bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    ✓ Đã liên kết Google
                  </span>
                )}
                {(profileForm.facebookId || profileForm.authProvider === 'FACEBOOK') && (
                  <span className="inline-flex items-center gap-1 bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    ✓ Đã liên kết Facebook
                  </span>
                )}
                {profileForm.emailVerified === 1 && (
                  <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    Email đã xác thực
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="relative">
                <img
                  src={
                    profileForm.avatarUrl ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(profileForm.fullName || 'U')}&background=ee4d2d&color=fff`
                  }
                  alt="Avatar"
                  className="w-18 h-18 rounded-full object-cover border-2 border-[#ee4d2d]"
                />
                <label className="absolute -bottom-1 -right-1 bg-[#ee4d2d] text-white p-1.5 rounded-full shadow cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingAvatar}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingAvatar(true);
                      try {
                        const url = await uploadImageToR2(f, 'avatars');
                        setProfileForm({ ...profileForm, avatarUrl: url });
                      } finally {
                        setUploadingAvatar(false);
                      }
                    }}
                  />
                </label>
              </div>
              <div className="text-xs text-gray-500">
                <div className="font-bold text-sm text-gray-900">{profileForm.email}</div>
                <div>{uploadingAvatar ? 'Đang nén WebP & tải lên R2...' : 'Ảnh đại diện lưu tối ưu trên Cloudflare R2'}</div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-600">Họ và tên</label>
                <input
                  required
                  value={profileForm.fullName || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                  className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600">Số điện thoại</label>
                <input
                  value={profileForm.phone || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600">Giới tính</label>
                <select
                  value={profileForm.gender || 'OTHER'}
                  onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}
                  className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm mt-1 bg-white"
                >
                  <option value="MALE">Nam</option>
                  <option value="FEMALE">Nữ</option>
                  <option value="OTHER">Khác</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600">Ngày sinh</label>
                <input
                  type="date"
                  value={profileForm.birthday || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, birthday: e.target.value })}
                  className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={profileForm.provinceId || 1}
                onChange={(e) => setProfileForm({ ...profileForm, provinceId: Number(e.target.value) })}
                className="min-h-[44px] border rounded-lg px-2.5 py-2 text-sm bg-white"
              >
                {provinces.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <select
                value={profileForm.districtId || 1}
                onChange={(e) => setProfileForm({ ...profileForm, districtId: Number(e.target.value) })}
                className="min-h-[44px] border rounded-lg px-2.5 py-2 text-sm bg-white"
              >
                {districts
                  .filter((d) => d.provinceId === (profileForm.provinceId || 1))
                  .map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
              </select>
              <select
                value={profileForm.wardId || 1}
                onChange={(e) => setProfileForm({ ...profileForm, wardId: Number(e.target.value) })}
                className="min-h-[44px] border rounded-lg px-2.5 py-2 text-sm bg-white"
              >
                {wards
                  .filter((w) => w.districtId === (profileForm.districtId || 1))
                  .map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600">Địa chỉ chi tiết (Thôn / Xóm / Số nhà)</label>
              <input
                value={profileForm.addressDetail || ''}
                onChange={(e) => setProfileForm({ ...profileForm, addressDetail: e.target.value })}
                placeholder="VD: Số 12 Xóm 3, Thôn Đản Dị"
                className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm mt-1"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 p-3 rounded-lg">
              <div className="text-xs text-emerald-900">
                <strong>📍 Tọa độ GPS mặc định:</strong>{' '}
                {profileForm.latitude
                  ? `${profileForm.latitude}, ${profileForm.longitude}`
                  : 'Chưa ghim GPS'}
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.geolocation?.getCurrentPosition(
                    (pos) =>
                      setProfileForm({
                        ...profileForm,
                        latitude: Number(pos.coords.latitude.toFixed(6)),
                        longitude: Number(pos.coords.longitude.toFixed(6)),
                      }),
                    () => alert('Vui lòng cấp quyền định vị GPS trên trình duyệt.')
                  );
                }}
                className="min-h-[38px] bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
              >
                Cập nhật GPS hiện tại
              </button>
            </div>

            <button
              type="submit"
              className="min-h-[44px] bg-[#ee4d2d] hover:bg-[#d73211] text-white px-6 py-2.5 rounded-lg text-sm font-bold cursor-pointer"
            >
              Lưu Hồ Sơ
            </button>
          </form>

          {/* Theme Light/Dark Selector */}
          <ThemeModeSelector />

          {/* Change Password / Create First Password for Social Accounts */}
          <form onSubmit={handleChangePassword} className="bg-white rounded-xl shadow-xs p-4 sm:p-6 space-y-3">
            <div>
              <h3 className="font-bold text-sm">
                {hasPassword ? 'Đổi Mật Khẩu An Toàn' : 'Tạo Mật Khẩu Đăng Nhập'}
              </h3>
              {!hasPassword && (
                <p className="text-xs text-gray-500 mt-0.5">
                  Tài khoản của bạn đăng nhập bằng mạng xã hội nên chưa có mật khẩu. Tạo mật khẩu mới để có thể đăng nhập thêm bằng Email.
                </p>
              )}
            </div>
            <div className={`grid gap-3 ${hasPassword ? 'sm:grid-cols-2' : 'sm:grid-cols-1'}`}>
              {hasPassword && (
                <input
                  type="password"
                  required
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                  placeholder="Mật khẩu hiện tại"
                  className="min-h-[44px] border rounded-lg px-3 py-2 text-sm"
                />
              )}
              <input
                type="password"
                required
                minLength={6}
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
                className="min-h-[44px] border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-[42px] border border-[#ee4d2d] text-[#ee4d2d] px-5 py-2 rounded-lg text-xs font-bold cursor-pointer"
            >
              {hasPassword ? 'Cập Nhật Mật Khẩu' : 'Tạo Mật Khẩu Ngay'}
            </button>
          </form>
        </div>
      );
    }

    // 2. ADDRESS BOOK
    if (activeSec === 'addresses') {
      return (
        <div className="space-y-4">
          <div className="bg-white rounded-xl shadow-xs p-4 flex items-center justify-between">
            <h2 className="font-bold text-base">Sổ Địa Chỉ Nhận Hàng</h2>
            <button
              onClick={() => {
                setAddrForm({
                  ...addrForm,
                  recipientName: user?.fullName || '',
                  phone: user?.phone || '',
                });
                setShowAddrModal(true);
              }}
              className="min-h-[40px] bg-[#ee4d2d] text-white px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Thêm Địa Chỉ
            </button>
          </div>

          <div className="space-y-3">
            {addresses.map((a) => (
              <div
                key={a.id}
                className={`bg-white rounded-xl p-4 shadow-xs border ${
                  a.isDefault ? 'border-[#ee4d2d]' : 'border-gray-100'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{a.recipientName}</span>
                      <span className="text-xs text-gray-500">| {a.phone}</span>
                      <span className="text-[10px] bg-gray-100 px-2 py-0.5 rounded font-semibold">
                        {a.label === 'CO_QUAN' ? 'Cơ quan' : 'Nhà riêng'}
                      </span>
                      {a.isDefault === 1 && (
                        <span className="text-[10px] bg-orange-100 text-[#ee4d2d] px-2 py-0.5 rounded font-bold">
                          Mặc định
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-600 mt-1">{a.fullAddress}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.isDefault === 0 && (
                      <button
                        onClick={async () => {
                          await apiFetch(`/api/user/addresses/${a.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ isDefault: true }),
                          });
                          loadSectionData();
                        }}
                        className="text-xs border border-gray-300 px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                      >
                        Đặt mặc định
                      </button>
                    )}
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/user/addresses/${a.id}`, { method: 'DELETE' });
                        loadSectionData();
                      }}
                      className="text-red-500 p-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 3. ORDERS
    if (activeSec === 'orders') {
      return (
        <div className="space-y-4">
          <div className="bg-white rounded-xl shadow-xs flex overflow-x-auto scrollbar-none border-b">
            {ORDER_TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => {
                  setOrderStatus(t.key);
                  setSearchParams(t.key === 'ALL' ? {} : { status: t.key });
                }}
                className={`min-h-[44px] px-4 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition cursor-pointer ${
                  orderStatus === t.key
                    ? 'border-[#ee4d2d] text-[#ee4d2d]'
                    : 'border-transparent text-gray-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {orders.length === 0 ? (
            <div className="bg-white rounded-xl p-10 text-center text-sm text-gray-500">
              Chưa có đơn hàng nào ở trạng thái này.
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const meta = ORDER_STATUS_META[order.status] || { label: order.status, color: 'bg-gray-100' };
                return (
                  <div key={order.id} className="bg-white rounded-xl shadow-xs p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                      <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                        <Store className="w-4 h-4 text-[#ee4d2d]" />
                        <Link to={`/shop/${order.shopId}`} className="hover:text-[#ee4d2d]">
                          {order.shopName}
                        </Link>
                        <span className="text-[11px] font-normal text-gray-400">#{order.orderCode}</span>
                      </div>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded ${meta.color}`}>
                        {meta.label}
                      </span>
                    </div>

                    <div className="divide-y">
                      {(order.items || []).map((item: any) => (
                        <div key={item.id} className="py-2 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img src={item.imageUrl} alt="" className="w-14 h-14 rounded object-cover border shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-semibold line-clamp-2">{item.productName}</div>
                              {item.variantName && <div className="text-[11px] text-gray-500">{item.variantName}</div>}
                              <div className="text-xs text-gray-500">x{item.quantity}</div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-bold text-sm text-[#ee4d2d]">{formatVnd(item.unitPrice * item.quantity)}</div>
                            {order.status === 'COMPLETED' && (
                              <button
                                onClick={() =>
                                  setReviewTarget({
                                    orderId: order.id,
                                    productId: item.productId,
                                    productName: item.productName,
                                  })
                                }
                                className="text-[11px] text-amber-600 font-bold hover:underline flex items-center gap-0.5 ml-auto mt-1 cursor-pointer"
                              >
                                <Star className="w-3 h-3" /> Đánh giá
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t flex flex-wrap justify-between items-center gap-2 text-xs">
                      <div className="text-gray-500">
                        <div>{order.fullAddress}</div>
                        {order.deliveryMethod === 'PICKUP' && (
                          <div className="text-emerald-700 font-bold">🏪 Lấy tại tiệm ({order.pickupSlot})</div>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-gray-500 mr-1">Tổng thanh toán:</span>
                        <strong className="text-base font-black text-[#ee4d2d]">{formatVnd(order.totalAmount)}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                      <button
                        onClick={() =>
                          openChatWithShop(order.shopId, {
                            type: 'ORDER_CARD',
                            metadata: { orderCode: order.orderCode, totalAmount: order.totalAmount, status: meta.label },
                          })
                        }
                        className="min-h-[40px] border border-[#ee4d2d] text-[#ee4d2d] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Chat Shop
                      </button>
                      {order.shopLat && order.shopLng && (
                        <a
                          href={googleMapsDirUrl(order.shopLat, order.shopLng)}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[40px] border border-blue-200 bg-blue-50 text-blue-700 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1"
                        >
                          🗺️ Chỉ đường
                        </a>
                      )}
                      {order.status === 'PENDING' && (
                        <button
                          onClick={() => handleCancelOrder(order.id)}
                          className="min-h-[40px] border border-red-200 text-red-600 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Hủy đơn
                        </button>
                      )}
                      {['SHIPPING', 'PREPARING', 'WAITING_DRIVER'].includes(order.status) && (
                        <button
                          onClick={() => handleConfirmReceived(order.id)}
                          className="min-h-[40px] bg-emerald-600 text-white px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Đã nhận được hàng (+500 Xu)
                        </button>
                      )}
                      {['COMPLETED', 'CANCELLED'].includes(order.status) && (
                        <button
                          onClick={() => handleReorder(order.id)}
                          className="min-h-[40px] bg-[#ee4d2d] text-white px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Mua lại
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    // 4. COINS
    if (activeSec === 'coins') {
      return (
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div>
              <div className="text-xs opacity-90">Số dư Chợ Xã Xu hiện tại</div>
              <div className="text-3xl font-black flex items-center gap-2 mt-1">
                <Coins className="w-7 h-7 text-yellow-200" />{' '}
                {(coinsData.loyaltyPoints || 0).toLocaleString('vi-VN')} Xu
              </div>
              <div className="text-xs mt-1">Chuỗi điểm danh: {coinsData.checkinStreak || 0}/7 ngày • 1 Xu = 1₫ khi Checkout</div>
            </div>
            <button
              onClick={async () => {
                try {
                  const res = await apiFetch<any>('/api/loyalty/checkin', { method: 'POST' });
                  alert(`🎉 Nhận thành công +${res.reward} Xu!`);
                  refreshUser();
                  loadSectionData();
                } catch (err: any) {
                  alert(err?.message || 'Hôm nay bạn đã điểm danh rồi!');
                }
              }}
              className="min-h-[44px] bg-white text-[#ee4d2d] px-5 py-2.5 rounded-xl font-black text-xs shadow cursor-pointer"
            >
              Điểm Danh Hôm Nay
            </button>
          </div>

          <div className="bg-white rounded-xl shadow-xs p-4 space-y-2">
            <h3 className="font-bold text-sm mb-2">Lịch Sử Cộng / Trừ Xu</h3>
            {coinsData.history?.length === 0 ? (
              <div className="text-xs text-gray-400 py-4 text-center">Chưa có giao dịch Xu nào.</div>
            ) : (
              coinsData.history.map((h: any) => (
                <div key={h.id} className="flex justify-between items-center py-2.5 border-b last:border-b-0 text-xs">
                  <div>
                    <div className="font-semibold text-gray-900">{h.description}</div>
                    <div className="text-[11px] text-gray-400">{formatTime(h.createdAt)}</div>
                  </div>
                  <span className={`font-black text-sm ${h.amount >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {h.amount >= 0 ? `+${h.amount}` : h.amount} Xu
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    // 5. VOUCHERS
    if (activeSec === 'vouchers') {
      return (
        <div className="space-y-4">
          <h2 className="font-bold text-base">Kho Voucher &amp; Tích Điểm Đại Lý</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {(vouchersData.vouchers || []).map((v: any) => (
              <div key={v.id} className="bg-white rounded-xl p-4 shadow-xs border-l-4 border-[#ee4d2d] flex justify-between items-center gap-3">
                <div>
                  <div className="text-[10px] font-bold text-gray-400 uppercase">{v.shopName}</div>
                  <div className="font-black text-[#ee4d2d] text-base">{v.code}</div>
                  <div className="text-xs text-gray-700 mt-0.5">{v.title}</div>
                </div>
                <Link
                  to="/cart"
                  onClick={() => localStorage.setItem('choxa_qr_voucher', v.code)}
                  className="min-h-[38px] bg-[#ee4d2d] text-white px-3.5 py-2 rounded-lg text-xs font-bold shrink-0 flex items-center"
                >
                  Dùng ngay
                </Link>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 6. USER DEBTS (SỔ GHI NỢ TẠP HÓA)
    if (activeSec === 'debts') {
      return (
        <div className="space-y-4">
          <div className="bg-white rounded-xl p-4 shadow-xs border-l-4 border-red-500 flex items-center justify-between">
            <div>
              <div className="text-xs text-gray-500">Tổng dư nợ tạp hóa chưa thanh toán</div>
              <div className="text-2xl font-black text-red-600">{formatVnd(debtsData.totalUnpaid)}</div>
            </div>
            <BookOpen className="w-8 h-8 text-red-200" />
          </div>

          <div className="space-y-3">
            {(debtsData.debts || []).length === 0 ? (
              <div className="bg-white rounded-xl p-8 text-center text-xs text-gray-500">
                Bạn không có khoản ghi nợ nào tại các Đại lý.
              </div>
            ) : (
              debtsData.debts.map((d: any) => (
                <div key={d.id} className="bg-white rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm text-gray-900">{d.shopName}</div>
                    <div className="text-xs text-gray-600 mt-0.5">{d.note}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5">{formatTime(d.createdAt)}</div>
                  </div>
                  <div className="text-right space-y-1.5">
                    <div className="text-lg font-black text-[#ee4d2d]">{formatVnd(d.amount)}</div>
                    {d.status === 'UNPAID' ? (
                      <button
                        onClick={() => handlePayDebtQr(d.id)}
                        className="min-h-[38px] bg-[#ee4d2d] text-white px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" /> Trả nợ VietQR
                      </button>
                    ) : (
                      <span className="inline-block bg-emerald-100 text-emerald-700 text-xs font-bold px-2.5 py-0.5 rounded">
                        Đã thanh toán
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    // 7. ROLE UPGRADE CTA (MỞ ĐẠI LÝ / SHIPPER XÃ)
    if (activeSec === 'upgrade') {
      return (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await apiFetch<any>('/api/user/upgrade-role', {
                method: 'POST',
                body: JSON.stringify(upgradeForm),
              });
              alert(res.message);
              await refreshUser();
              navigate(upgradeForm.targetRole === 'VENDOR' ? '/seller' : '/driver');
            } catch (err: any) {
              alert(err?.message || 'Lỗi gửi hồ sơ');
            }
          }}
          className="bg-white rounded-xl shadow-xs p-5 space-y-4"
        >
          <h2 className="font-bold text-base text-[#ee4d2d]">
            Đăng Ký Mở Đại Lý Tạp Hóa / Shipper Xã
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setUpgradeForm({ ...upgradeForm, targetRole: 'VENDOR' })}
              className={`min-h-[54px] p-3 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                upgradeForm.targetRole === 'VENDOR'
                  ? 'border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]'
                  : 'border-gray-200'
              }`}
            >
              <Store className="w-5 h-5" /> Mở Đại Lý / Tạp Hóa
            </button>
            <button
              type="button"
              onClick={() => setUpgradeForm({ ...upgradeForm, targetRole: 'DRIVER' })}
              className={`min-h-[54px] p-3 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                upgradeForm.targetRole === 'DRIVER'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-gray-200'
              }`}
            >
              <Bike className="w-5 h-5" /> Làm Shipper / Xe Ôm Xã
            </button>
          </div>

          {upgradeForm.targetRole === 'VENDOR' && (
            <input
              required
              value={upgradeForm.shopName}
              onChange={(e) => setUpgradeForm({ ...upgradeForm, shopName: e.target.value })}
              placeholder="Tên Cửa hàng Tạp hóa / Đại lý của bạn"
              className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm"
            />
          )}
          <input
            required
            value={upgradeForm.phone}
            onChange={(e) => setUpgradeForm({ ...upgradeForm, phone: e.target.value })}
            placeholder="Số điện thoại liên hệ"
            className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm"
          />
          <input
            required
            value={upgradeForm.addressDetail}
            onChange={(e) => setUpgradeForm({ ...upgradeForm, addressDetail: e.target.value })}
            placeholder="Địa chỉ Thôn / Xóm / Số nhà"
            className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => {
              navigator.geolocation?.getCurrentPosition((pos) => {
                setUpgradeForm({
                  ...upgradeForm,
                  latitude: Number(pos.coords.latitude.toFixed(6)),
                  longitude: Number(pos.coords.longitude.toFixed(6)),
                });
                alert('Đã ghim tọa độ GPS thành công!');
              });
            }}
            className="min-h-[40px] border border-emerald-300 bg-emerald-50 text-emerald-800 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer"
          >
            📍 Ghim tọa độ GPS hiện tại ({upgradeForm.latitude}, {upgradeForm.longitude})
          </button>

          <button
            type="submit"
            className="w-full min-h-[46px] bg-[#ee4d2d] text-white font-bold rounded-lg text-sm cursor-pointer"
          >
            Gửi Hồ Sơ Đăng Ký Ngay
          </button>
        </form>
      );
    }

    return null;
  };

  return (
    <div className="min-h-[100dvh] pb-24 md:pb-12 bg-[#f5f5f5] overflow-x-hidden">
      <ShopeeHeader />

      {/* ==================== MOBILE SHOPEE "TÔI" HUB (< 768px) ==================== */}
      {section === 'hub' && (
        <div className="md:hidden space-y-3">
          {/* Orange Shopee Profile Banner */}
          <div className="shopee-gradient text-white px-4 pt-4 pb-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={
                    summary?.profile?.avatarUrl ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || 'U')}&background=fff&color=ee4d2d`
                  }
                  alt=""
                  className="w-15 h-15 rounded-full object-cover border-2 border-white shadow shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-black text-base truncate">{user?.fullName}</div>
                  <div className="text-xs text-white/90">{user?.phone || user?.email}</div>
                  <span className="inline-block mt-1 bg-white/20 text-[10px] font-bold px-2 py-0.5 rounded-full">
                    Thành viên Chợ Xã • {user?.role}
                  </span>
                </div>
              </div>
              <Link
                to="/account/profile"
                className="bg-white/20 px-3 py-1.5 rounded-full text-xs font-bold shrink-0"
              >
                Sửa hồ sơ
              </Link>
            </div>

            {/* 3 Quick Summary Pills */}
            <div className="grid grid-cols-3 gap-2 mt-4">
              <Link to="/account/coins" className="bg-white/15 rounded-lg p-2.5 text-center">
                <div className="text-sm font-black text-yellow-200">
                  {(summary?.profile?.loyaltyPoints || 0).toLocaleString('vi-VN')}
                </div>
                <div className="text-[10px]">Xu tích lũy</div>
              </Link>
              <Link to="/account/vouchers" className="bg-white/15 rounded-lg p-2.5 text-center">
                <div className="text-sm font-black">{summary?.voucherCount || 0}</div>
                <div className="text-[10px]">Kho Voucher</div>
              </Link>
              <Link to="/account/debts" className="bg-white/15 rounded-lg p-2.5 text-center">
                <div className="text-sm font-black text-yellow-100">
                  {formatVnd(summary?.unpaidDebtTotal || 0)}
                </div>
                <div className="text-[10px]">Sổ nợ tiệm</div>
              </Link>
            </div>
          </div>

          <div className="px-3 -mt-3 space-y-3">
            {/* 4-Icon Quick Order Status Bar */}
            <div className="bg-white rounded-xl shadow-xs p-3.5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-xs text-gray-900">Đơn Mua Của Tôi</span>
                <Link to="/account/orders" className="text-[11px] text-gray-500 flex items-center">
                  Xem lịch sử <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-4 gap-1 text-center">
                {[
                  { status: 'PENDING', label: 'Chờ xác nhận', count: summary?.orderCounts?.pending, icon: Clock },
                  { status: 'PREPARING', label: 'Chờ lấy hàng', count: summary?.orderCounts?.preparing, icon: Box },
                  { status: 'SHIPPING', label: 'Đang giao', count: summary?.orderCounts?.shipping, icon: Truck },
                  { status: 'COMPLETED', label: 'Đánh giá', count: summary?.orderCounts?.completed, icon: Star },
                ].map((st) => {
                  const Icon = st.icon;
                  return (
                    <Link
                      key={st.status}
                      to={`/account/orders?status=${st.status}`}
                      className="flex flex-col items-center gap-1 py-1 relative"
                    >
                      <div className="relative">
                        <Icon className="w-6 h-6 text-gray-700" />
                        {st.count > 0 && (
                          <span className="absolute -top-1.5 -right-2 bg-[#ee4d2d] text-white text-[9px] font-black min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center">
                            {st.count}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-gray-700 font-medium">{st.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Light / Dark / System Theme Switcher */}
            <ThemeModeSelector />

            {/* Thumb-friendly Menu Cards */}
            <div className="bg-white rounded-xl shadow-xs divide-y">
              {menuItems.map((m) => {
                const Icon = m.icon;
                return (
                  <Link
                    key={m.id}
                    to={m.path}
                    className="min-h-[50px] px-4 py-3 flex items-center justify-between text-sm font-semibold text-gray-800"
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-5 h-5 text-[#ee4d2d]" /> {m.label}
                    </span>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </Link>
                );
              })}
              <button
                onClick={openChat}
                className="w-full min-h-[50px] px-4 py-3 flex items-center justify-between text-sm font-semibold text-gray-800 cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <MessageCircle className="w-5 h-5 text-orange-500" /> Trung tâm Chat với Đại lý
                </span>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </button>
            </div>

            {/* Quick Portal Switcher for non-USER roles */}
            {user?.role !== 'USER' && (
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" /> Chuyển sang trang quản lý ({user?.role})
                </span>
                <Link
                  to={
                    user?.role === 'ADMIN'
                      ? '/admin'
                      : user?.role === 'SUB_ADMIN'
                        ? '/partner'
                        : user?.role === 'DRIVER'
                          ? '/driver'
                          : '/seller'
                  }
                  className="bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold"
                >
                  Mở ngay →
                </Link>
              </div>
            )}

            <button
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="w-full min-h-[46px] bg-white border border-red-200 text-red-600 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Đăng Xuất Tài Khoản
            </button>
          </div>
        </div>
      )}

      {/* ==================== MOBILE SUB-PAGE VIEW (< 768px) ==================== */}
      {section !== 'hub' && (
        <div className="md:hidden px-3 py-3 space-y-3">
          <Link
            to="/account"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#ee4d2d] bg-white px-3 py-2 rounded-lg shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" /> Quay lại Tài khoản của tôi
          </Link>
          {renderSectionContent(section)}
        </div>
      )}

      {/* ==================== DESKTOP 2-COLUMN SHOPEE LAYOUT (>= 768px) ==================== */}
      <main className="hidden md:grid max-w-6xl mx-auto px-3 py-6 grid-cols-12 gap-6">
        {/* Left Sidebar (w-64 / 3 cols) */}
        <aside className="col-span-3 space-y-4">
          <div className="flex items-center gap-3 pb-4 border-b">
            <img
              src={
                summary?.profile?.avatarUrl ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || 'U')}&background=ee4d2d&color=fff`
              }
              alt=""
              className="w-12 h-12 rounded-full object-cover border border-[#ee4d2d]"
            />
            <div className="min-w-0">
              <div className="font-bold text-sm truncate">{user?.fullName}</div>
              <div className="text-xs text-amber-600 font-bold flex items-center gap-1">
                <Coins className="w-3.5 h-3.5" /> {(summary?.profile?.loyaltyPoints || 0).toLocaleString('vi-VN')} Xu
              </div>
              <Link to="/account/profile" className="text-[11px] text-gray-500 hover:text-[#ee4d2d]">
                ✎ Sửa hồ sơ
              </Link>
            </div>
          </div>

          <nav className="space-y-1">
            {menuItems.map((m) => {
              const Icon = m.icon;
              const active = desktopSection === m.id;
              return (
                <Link
                  key={m.id}
                  to={m.path}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition ${
                    active ? 'bg-orange-50 text-[#ee4d2d] font-bold' : 'text-gray-700 hover:bg-white'
                  }`}
                >
                  <Icon className="w-4 h-4" /> {m.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Right Detail Panel (9 cols) */}
        <section className="col-span-9">{renderSectionContent(desktopSection)}</section>
      </main>

      {/* Bottom Sheet / Modal: Add Address */}
      <ResponsiveModal
        open={showAddrModal}
        onClose={() => setShowAddrModal(false)}
        title="Thêm Địa Chỉ Nhận Hàng Mới"
      >
        <form onSubmit={handleCreateAddress} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={addrForm.recipientName}
              onChange={(e) => setAddrForm({ ...addrForm, recipientName: e.target.value })}
              placeholder="Họ tên người nhận"
              className="min-h-[44px] border rounded-lg px-3 py-2 text-sm"
            />
            <input
              required
              value={addrForm.phone}
              onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
              placeholder="Số điện thoại"
              className="min-h-[44px] border rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={addrForm.provinceId}
              onChange={(e) => setAddrForm({ ...addrForm, provinceId: Number(e.target.value) })}
              className="min-h-[44px] border rounded-lg px-2 py-2 text-sm bg-white"
            >
              {provinces.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <select
              value={addrForm.districtId}
              onChange={(e) => setAddrForm({ ...addrForm, districtId: Number(e.target.value) })}
              className="min-h-[44px] border rounded-lg px-2 py-2 text-sm bg-white"
            >
              {districts
                .filter((d) => d.provinceId === addrForm.provinceId)
                .map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
            </select>
            <select
              value={addrForm.wardId}
              onChange={(e) => setAddrForm({ ...addrForm, wardId: Number(e.target.value) })}
              className="min-h-[44px] border rounded-lg px-2 py-2 text-sm bg-white"
            >
              {wards
                .filter((w) => w.districtId === addrForm.districtId)
                .map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
            </select>
          </div>
          <input
            required
            value={addrForm.streetDetail}
            onChange={(e) => setAddrForm({ ...addrForm, streetDetail: e.target.value })}
            placeholder="Số nhà, Thôn, Xóm, Đường..."
            className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-2">
              {(['NHA_RIENG', 'CO_QUAN'] as const).map((lb) => (
                <button
                  type="button"
                  key={lb}
                  onClick={() => setAddrForm({ ...addrForm, label: lb })}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                    addrForm.label === lb
                      ? 'border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]'
                      : 'border-gray-200'
                  }`}
                >
                  {lb === 'NHA_RIENG' ? 'Nhà riêng' : 'Cơ quan'}
                </button>
              ))}
            </div>
            <label className="text-xs flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={addrForm.isDefault}
                onChange={(e) => setAddrForm({ ...addrForm, isDefault: e.target.checked })}
              />
              Đặt mặc định
            </label>
          </div>
          <button
            type="submit"
            className="w-full min-h-[46px] bg-[#ee4d2d] text-white font-bold rounded-lg text-sm cursor-pointer"
          >
            Lưu Địa Chỉ
          </button>
        </form>
      </ResponsiveModal>

      {/* Bottom Sheet / Modal: Debt VietQR Payment */}
      <ResponsiveModal
        open={Boolean(debtQr)}
        onClose={() => setDebtQr(null)}
        title="Thanh Toán Sổ Nợ Bằng VietQR"
        maxWidthClass="md:max-w-sm"
      >
        {debtQr && (
          <div className="text-center space-y-3">
            <div className="text-xs text-gray-600">
              Trả nợ cho <strong>{debtQr.shopName}</strong>
              <br />
              Nội dung CK: <strong className="font-mono text-gray-900">{debtQr.transferContent}</strong>
            </div>
            <img src={debtQr.vietQrUrl} alt="VietQR" className="w-56 mx-auto rounded border" />
            <div className="text-xl font-black text-[#ee4d2d]">{formatVnd(debtQr.amount)}</div>
          </div>
        )}
      </ResponsiveModal>

      {/* Bottom Sheet / Modal: Review Product */}
      <ResponsiveModal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={reviewTarget ? `Đánh giá: ${reviewTarget.productName}` : ''}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!reviewTarget) return;
            await apiFetch(`/api/orders/${reviewTarget.orderId}/reviews`, {
              method: 'POST',
              body: JSON.stringify({ productId: reviewTarget.productId, ...reviewForm }),
            });
            alert('Cảm ơn bạn đã đánh giá!');
            setReviewTarget(null);
            setReviewForm({ rating: 5, comment: '', images: [] });
          }}
          className="space-y-3"
        >
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((s) => (
              <button
                type="button"
                key={s}
                onClick={() => setReviewForm({ ...reviewForm, rating: s })}
                className="p-1 cursor-pointer"
              >
                <Star
                  className={`w-7 h-7 ${
                    s <= reviewForm.rating ? 'text-amber-400 fill-amber-400' : 'text-gray-300'
                  }`}
                />
              </button>
            ))}
          </div>
          <textarea
            required
            rows={3}
            value={reviewForm.comment}
            onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
            placeholder="Nhận xét về chất lượng sản phẩm và tốc độ giao hàng..."
            className="w-full border rounded-lg p-2.5 text-sm"
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-[#ee4d2d] border border-dashed border-[#ee4d2d] px-3 py-2 rounded-lg cursor-pointer">
            <ImageIcon className="w-4 h-4" /> Thêm ảnh thực tế (R2 WebP)
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const url = await uploadImageToR2(f, 'reviews');
                setReviewForm((prev) => ({ ...prev, images: [...prev.images, url] }));
              }}
            />
          </label>
          <button
            type="submit"
            className="w-full min-h-[46px] bg-[#ee4d2d] text-white font-bold rounded-lg text-sm cursor-pointer"
          >
            Gửi Đánh Giá
          </button>
        </form>
      </ResponsiveModal>
    </div>
  );
}
