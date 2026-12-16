import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  MapPin,
  Store,
  Wallet,
  Crown,
  Plus,
  LogOut,
  ArrowUpRight,
  CheckCircle2,
  Percent,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLocationArea } from '../../context/LocationContext';
import { apiFetch } from '../../lib/api';
import { formatTime, formatVnd } from '../../lib/format';
import { ResponsiveDataList } from '../../components/ResponsiveDataList';
import { ResponsiveModal } from '../../components/ResponsiveModal';
import { ThemeToggle } from '../../components/ThemeToggle';

export function PartnerPortalPage() {
  const { user, logout } = useAuth();
  const { wards } = useLocationArea();
  const navigate = useNavigate();

  const [data, setData] = useState<any>(null);
  const [showCreateShop, setShowCreateShop] = useState(false);
  const [shopForm, setShopForm] = useState({
    ownerName: '',
    shopName: '',
    phone: '',
    email: '',
    password: '',
    wardId: 1,
    addressDetail: '',
  });
  const [payoutAmount, setPayoutAmount] = useState(100000);
  const [bankInfo, setBankInfo] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<any>('/api/partner/dashboard');
    setData(res);
    setBankInfo(res.partner?.bankInfo || '');
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleQuickCreateShop = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<any>('/api/partner/quick-shop', {
        method: 'POST',
        body: JSON.stringify(shopForm),
      });
      alert(
        `Đã tạo thành công Đại lý "${res.shop.name}"!\nTài khoản: ${res.credentials.email} / ${res.credentials.password}\nĐã tự động tặng Gói Pro 14 ngày + 2 lượt Broadcast!`
      );
      setShowCreateShop(false);
      setShopForm({
        ownerName: '',
        shopName: '',
        phone: '',
        email: '',
        password: '',
        wardId: 1,
        addressDetail: '',
      });
      load();
    } catch (err: any) {
      alert(err?.message || 'Lỗi tạo đại lý');
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/partner/payouts', {
        method: 'POST',
        body: JSON.stringify({ amount: payoutAmount, bankInfo }),
      });
      alert('Đã gửi yêu cầu rút hoa hồng cho Admin duyệt chi!');
      load();
    } catch (err: any) {
      alert(err?.message || 'Không thể tạo lệnh rút tiền');
    }
  };

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-gray-500">
        Đang tải Dashboard Trưởng Trạm Vùng...
      </div>
    );
  }

  const { partner, stats, shops, commissions, payouts } = data;
  const regionWards = wards.filter(
    (w) => !partner.districtId || w.districtId === partner.districtId
  );

  return (
    <div className="min-h-screen bg-[#f5f5f5] pb-12">
      <header className="bg-gradient-to-r from-indigo-900 to-[#ee4d2d] text-white px-4 py-3.5 shadow">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-lg">TRƯỞNG TRẠM VÙNG</span>
              <span className="bg-yellow-300 text-gray-900 text-[10px] font-black px-2 py-0.5 rounded">
                SUB-ADMIN • {stats.commissionRatePercent}% HOA HỒNG
              </span>
            </div>
            <div className="text-xs text-white/90 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3.5 h-3.5" /> Phụ trách: {partner.regionLabel} • {user?.fullName}
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs flex-wrap">
            <ThemeToggle variant="header" showLabel />
            <button
              onClick={() => setShowCreateShop(true)}
              className="bg-white text-[#ee4d2d] hover:bg-orange-50 px-3.5 py-2 rounded font-bold flex items-center gap-1 shadow cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Tạo Nhanh Đại Lý (Tặng 14N Pro)
            </button>
            <Link to="/" className="hover:underline">
              Trang chủ
            </Link>
            <button
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="flex items-center gap-1 bg-white/15 px-2.5 py-1.5 rounded cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Thoát
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 py-5 space-y-6">
        {/* KPI Grid */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded shadow-xs border-t-4 border-[#ee4d2d]">
            <div className="text-xs text-gray-500 flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5" /> Ví hoa hồng khả dụng
            </div>
            <div className="text-2xl font-black text-[#ee4d2d] mt-1">
              {formatVnd(stats.walletBalance)}
            </div>
          </div>
          <div className="bg-white p-4 rounded shadow-xs border-t-4 border-emerald-500">
            <div className="text-xs text-gray-500 flex items-center gap-1">
              <Percent className="w-3.5 h-3.5" /> Tổng hoa hồng đã kiếm
            </div>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              {formatVnd(stats.totalEarned)}
            </div>
          </div>
          <div className="bg-white p-4 rounded shadow-xs border-t-4 border-blue-500">
            <div className="text-xs text-gray-500 flex items-center gap-1">
              <Store className="w-3.5 h-3.5" /> Đại lý trong vùng
            </div>
            <div className="text-2xl font-black text-blue-700 mt-1">{stats.totalShops} shop</div>
          </div>
          <div className="bg-white p-4 rounded shadow-xs border-t-4 border-amber-500">
            <div className="text-xs text-gray-500 flex items-center gap-1">
              <Crown className="w-3.5 h-3.5" /> Đại lý đang dùng gói trả phí
            </div>
            <div className="text-2xl font-black text-amber-600 mt-1">
              {stats.paidShopsCount} shop
            </div>
          </div>
        </section>

        {/* Payout Request + Region Shops */}
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Payout Box */}
          <form
            onSubmit={handleRequestPayout}
            className="lg:col-span-4 bg-white rounded shadow-xs p-5 space-y-3 h-fit"
          >
            <h2 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
              <ArrowUpRight className="w-4 h-4 text-[#ee4d2d]" /> Rút Tiền Hoa Hồng Về VietQR
            </h2>
            <div>
              <label className="text-xs text-gray-500">Số tiền muốn rút (tối thiểu 50.000đ)</label>
              <input
                type="number"
                min={50000}
                max={stats.walletBalance}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(Number(e.target.value))}
                className="w-full border rounded px-3 py-2 text-sm mt-1 font-bold"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500">Tài khoản nhận tiền (Ngân hàng - STK - Tên)</label>
              <input
                required
                value={bankInfo}
                onChange={(e) => setBankInfo(e.target.value)}
                placeholder="VD: MB - 0989123456 - NGUYEN QUOC BAO"
                className="w-full border rounded px-3 py-2 text-xs mt-1"
              />
            </div>
            <button
              type="submit"
              disabled={stats.walletBalance < 50000}
              className="w-full bg-[#ee4d2d] hover:bg-[#d73211] text-white font-bold py-2.5 rounded text-xs cursor-pointer disabled:opacity-50"
            >
              Gửi Yêu Cầu Rút Tiền
            </button>

            {payouts.length > 0 && (
              <div className="pt-3 border-t space-y-1.5">
                <div className="text-xs font-bold text-gray-600">Lịch sử rút tiền:</div>
                {payouts.map((po: any) => (
                  <div key={po.id} className="flex justify-between text-xs bg-gray-50 p-2 rounded">
                    <span className="font-bold">{formatVnd(po.amount)}</span>
                    <span
                      className={`font-bold text-[10px] px-2 py-0.5 rounded ${
                        po.status === 'PAID'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {po.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* Shops in Region (Desktop Table <-> Mobile Action Cards) */}
          <div className="lg:col-span-8 space-y-3">
            <h2 className="font-bold text-sm">Danh Sách Đại Lý / Tạp Hóa Trong Vùng Quản Lý</h2>
            <ResponsiveDataList
              items={shops}
              emptyText="Chưa có đại lý nào trong vùng quản lý."
              columns={[
                {
                  key: 'name',
                  header: 'Cửa hàng',
                  render: (s: any) => (
                    <div>
                      <div className="font-bold">{s.name}</div>
                      <div className="text-gray-500">{s.phone}</div>
                    </div>
                  ),
                },
                { key: 'ward', header: 'Xã / Phường', render: (s: any) => s.wardName },
                {
                  key: 'plan',
                  header: 'Gói cước',
                  render: (s: any) => <span className="font-semibold text-[#ee4d2d]">{s.planName}</span>,
                },
                {
                  key: 'qr',
                  header: 'Quét QR / Đơn QR',
                  render: (s: any) => (
                    <span>
                      {s.qrScansCount} lượt • <strong>{s.qrOrdersCount} đơn</strong>
                    </span>
                  ),
                },
              ]}
              renderMobileCard={(s: any) => (
                <div className="bg-white rounded-lg p-3.5 shadow-xs border border-gray-100 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm text-gray-900">{s.name}</div>
                    <span className="bg-orange-100 text-[#ee4d2d] text-[10px] font-bold px-2 py-0.5 rounded shrink-0">
                      {s.planName}
                    </span>
                  </div>
                  <div className="text-xs text-gray-500">
                    {s.wardName} • {s.phone}
                  </div>
                  <div className="text-xs pt-1.5 border-t flex justify-between">
                    <span>Quét QR: <strong>{s.qrScansCount}</strong></span>
                    <span className="text-emerald-700 font-bold">Đơn từ QR: {s.qrOrdersCount}</span>
                  </div>
                </div>
              )}
            />
          </div>
        </div>

        {/* Commissions History */}
        <section className="space-y-3">
          <h2 className="font-bold text-sm flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Lịch Sử Chia Doanh Thu Tự Động (
            {stats.commissionRatePercent}%)
          </h2>
          <ResponsiveDataList
            items={commissions}
            emptyText="Chưa có giao dịch hoa hồng nào."
            columns={[
              { key: 'shop', header: 'Đại lý / Nguồn thu', render: (cm: any) => <span className="font-semibold">{cm.shopName}</span> },
              { key: 'gross', header: 'Doanh thu gốc', render: (cm: any) => formatVnd(cm.grossAmount) },
              {
                key: 'comm',
                header: 'Hoa hồng nhận được',
                render: (cm: any) => <span className="font-black text-emerald-700">+{formatVnd(cm.commissionAmount)}</span>,
              },
              { key: 'time', header: 'Thời gian', render: (cm: any) => <span className="text-gray-500">{formatTime(cm.createdAt)}</span> },
            ]}
            renderMobileCard={(cm: any) => (
              <div className="bg-white rounded-lg p-3.5 shadow-xs border-l-4 border-emerald-500 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-xs text-gray-900">{cm.shopName}</div>
                  <div className="text-[11px] text-gray-500">
                    Gốc: {formatVnd(cm.grossAmount)} • {formatTime(cm.createdAt)}
                  </div>
                </div>
                <div className="text-base font-black text-emerald-700 shrink-0">
                  +{formatVnd(cm.commissionAmount)}
                </div>
              </div>
            )}
          />
        </section>
      </main>

      {/* Bottom Sheet / Modal: Quick Create Shop on Mobile */}
      <ResponsiveModal
        open={showCreateShop}
        onClose={() => setShowCreateShop(false)}
        title={<span className="text-[#ee4d2d]">Tạo Nhanh Đại Lý Tạp Hóa (Đi Thị Trường)</span>}
        maxWidthClass="md:max-w-md"
      >
        <form onSubmit={handleQuickCreateShop} className="space-y-3">
          <p className="text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">
            🎁 Tự động gắn mã Trưởng Trạm + kích hoạt <strong>Gói Pro Dùng Thử 14 Ngày</strong> +{' '}
            <strong>2 lượt Broadcast toàn Xã</strong> miễn phí!
          </p>
          <input
            required
            value={shopForm.shopName}
            onChange={(e) => setShopForm({ ...shopForm, shopName: e.target.value })}
            placeholder="Tên Cửa Hàng Tạp Hóa"
            className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm"
          />
          <input
            required
            value={shopForm.ownerName}
            onChange={(e) => setShopForm({ ...shopForm, ownerName: e.target.value })}
            placeholder="Họ tên Chủ tạp hóa"
            className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              required
              value={shopForm.phone}
              onChange={(e) => setShopForm({ ...shopForm, phone: e.target.value })}
              placeholder="SĐT chủ shop"
              className="min-h-[44px] border rounded-lg px-3 py-2 text-sm"
            />
            <select
              value={shopForm.wardId}
              onChange={(e) => setShopForm({ ...shopForm, wardId: Number(e.target.value) })}
              className="min-h-[44px] border rounded-lg px-2 py-2 text-sm bg-white"
            >
              {regionWards.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <input
            type="email"
            required
            value={shopForm.email}
            onChange={(e) => setShopForm({ ...shopForm, email: e.target.value })}
            placeholder="Email đăng nhập cho chủ shop"
            className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm"
          />
          <input
            value={shopForm.addressDetail}
            onChange={(e) => setShopForm({ ...shopForm, addressDetail: e.target.value })}
            placeholder="Địa chỉ Thôn / Xóm / Số nhà"
            className="w-full min-h-[44px] border rounded-lg px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full min-h-[46px] bg-[#ee4d2d] text-white rounded-lg text-sm font-bold cursor-pointer"
          >
            Tạo Shop &amp; Kích Hoạt 14N Pro
          </button>
        </form>
      </ResponsiveModal>
    </div>
  );
}
