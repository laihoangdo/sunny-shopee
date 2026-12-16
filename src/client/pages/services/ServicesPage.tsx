import React, { useEffect, useState, useCallback } from 'react';
import {
  Wrench,
  Phone,
  MapPin,
  Star,
  ShieldCheck,
  Plus,
  Crown,
  QrCode,
  Lock,
} from 'lucide-react';
import { ShopeeHeader } from '../../components/ShopeeHeader';
import { useAuth } from '../../context/AuthContext';
import { useLocationArea } from '../../context/LocationContext';
import { apiFetch } from '../../lib/api';
import { formatDistance, formatVnd, googleMapsDirUrl } from '../../lib/format';

const SERVICE_CATEGORIES = [
  { id: 'ALL', label: 'Tất cả thợ' },
  { id: 'SUA_DIEN_NUOC', label: 'Sửa điện nước' },
  { id: 'DIEN_LANH', label: 'Điều hòa / Điện lạnh' },
  { id: 'XE_TAI_CHO_HANG', label: 'Xe tải chở hàng' },
  { id: 'NAU_CO', label: 'Nấu cỗ tại gia' },
  { id: 'HUT_HAM_CAU', label: 'Hút bể phốt' },
  { id: 'SUA_XE', label: 'Cứu hộ / Sửa xe' },
  { id: 'KHAC', label: 'Dịch vụ khác' },
];

export function ServicesPage() {
  const { user } = useAuth();
  const { provinceId, districtId, wardId, locationLabel, userLat, userLng, radiusKm } = useLocationArea();

  const [category, setCategory] = useState('ALL');
  const [services, setServices] = useState<any[]>([]);
  const [showPostModal, setShowPostModal] = useState(false);
  const [form, setForm] = useState({
    category: 'SUA_DIEN_NUOC',
    title: '',
    description: '',
    priceFrom: 100000,
    phone: user?.phone || '',
  });
  const [upgradeQr, setUpgradeQr] = useState<{
    transferContent: string;
    amount: number;
    vietQrUrl: string;
  } | null>(null);

  const loadServices = useCallback(async () => {
    const params = new URLSearchParams({
      category,
      lat: String(userLat),
      lng: String(userLng),
      radius_km: String(Math.max(15, radiusKm)),
    });
    const res = await apiFetch<{ services: any[] }>(`/api/services/nearby?${params.toString()}`);
    setServices(res.services || []);
  }, [category, userLat, userLng, radiusKm]);

  useEffect(() => {
    loadServices().catch(() => {});
  }, [loadServices]);

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/services', {
      method: 'POST',
      body: JSON.stringify({ ...form, provinceId, districtId, wardId }),
    });
    setShowPostModal(false);
    setForm({ category: 'SUA_DIEN_NUOC', title: '', description: '', priceFrom: 100000, phone: '' });
    loadServices();
  };

  const handleUpgradePro = async (serviceId: number) => {
    try {
      const res = await apiFetch<any>(`/api/services/${serviceId}/upgrade`, { method: 'POST' });
      setUpgradeQr({
        transferContent: res.transaction.transferContent,
        amount: res.transaction.amount,
        vietQrUrl: res.vietQrUrl,
      });
    } catch (err: any) {
      alert(err?.message || 'Lỗi tạo mã nâng cấp');
    }
  };

  const handleCall = async (sv: any) => {
    await apiFetch(`/api/services/${sv.id}/call`, { method: 'POST' }).catch(() => {});
    window.location.href = `tel:${sv.phone}`;
  };

  return (
    <div className="min-h-[100dvh] pb-24 md:pb-12 overflow-x-hidden">
      <ShopeeHeader />
      <main className="max-w-6xl mx-auto px-2.5 sm:px-3 py-4 sm:py-5 space-y-4">
        <div className="bg-white rounded-sm shadow-xs p-5 flex flex-wrap items-center justify-between gap-3 border-t-4 border-[#ee4d2d]">
          <div>
            <h1 className="text-xl font-black text-gray-900 flex items-center gap-2">
              <Wrench className="w-5 h-5 text-[#ee4d2d]" /> Gọi Thợ Quanh Đây (Dịch Vụ Xã/Huyện)
            </h1>
            <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#ee4d2d]" /> Thợ uy tín tại {locationLabel} — Gọi có mặt sau 15 phút
            </p>
          </div>
          {user && (
            <button
              onClick={() => setShowPostModal(true)}
              className="bg-[#ee4d2d] hover:bg-[#d73211] text-white px-4 py-2 rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Đăng Tin Thợ / Dịch Vụ
            </button>
          )}
        </div>

        {/* Category Filter Chips */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {SERVICE_CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
                category === c.id
                  ? 'bg-[#ee4d2d] text-white border-[#ee4d2d]'
                  : 'bg-white text-gray-700 hover:border-[#ee4d2d]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Services List */}
        <div className="grid md:grid-cols-2 gap-4">
          {services.map((sv) => {
            const isMine = user && user.id === sv.providerId;
            return (
              <div
                key={sv.id}
                className={`bg-white rounded shadow-xs p-4 flex flex-col justify-between gap-3 border ${
                  sv.isVerifiedPro ? 'border-amber-400 ring-1 ring-amber-200' : 'border-gray-200'
                }`}
              >
                <div className="flex gap-3">
                  <img
                    src={
                      sv.images?.[0] ||
                      'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=300&q=80'
                    }
                    alt={sv.title}
                    className="w-24 h-24 rounded object-cover shrink-0 border"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      {sv.isVerifiedPro === 1 ? (
                        <span className="bg-amber-400 text-gray-900 text-[10px] font-black px-2 py-0.5 rounded flex items-center gap-0.5">
                          <ShieldCheck className="w-3 h-3" /> Thợ Uy Tín Xã/Huyện
                        </span>
                      ) : (
                        <span className="bg-gray-100 text-gray-600 text-[10px] px-2 py-0.5 rounded">
                          Tin miễn phí
                        </span>
                      )}
                      <span className="text-[11px] text-amber-500 font-bold flex items-center gap-0.5">
                        <Star className="w-3 h-3 fill-amber-400" /> {sv.rating}
                      </span>
                    </div>
                    <h2 className="font-bold text-sm text-gray-900 line-clamp-2">{sv.title}</h2>
                    <p className="text-xs text-gray-600 line-clamp-2 mt-1">{sv.description}</p>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="font-black text-[#ee4d2d]">
                        Giá từ {formatVnd(sv.priceFrom)}
                      </span>
                      <span className="text-[11px] text-gray-500 flex items-center gap-1.5">
                        {sv.distanceKm !== undefined && (
                          <span className="bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded">
                            📍 {formatDistance(sv.distanceKm)}
                          </span>
                        )}
                        {sv.wardName} • {sv.callCount} lượt gọi
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2">
                  {sv.phoneUnlocked ? (
                    <button
                      onClick={() => handleCall(sv)}
                      className="flex-1 min-h-[42px] bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-4 rounded text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Phone className="w-4 h-4" /> Gọi Ngay: {sv.phone}
                    </button>
                  ) : (
                    <div className="flex-1 min-h-[42px] bg-gray-100 text-gray-600 py-2 px-3 rounded text-xs flex items-center justify-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" /> SĐT: {sv.phone}
                    </div>
                  )}
                  {sv.latitude && sv.longitude && (
                    <a
                      href={googleMapsDirUrl(sv.latitude, sv.longitude)}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[42px] border border-blue-200 bg-blue-50 text-blue-700 px-3 py-2 rounded text-xs font-bold flex items-center gap-1"
                    >
                      🗺️ Chỉ đường
                    </a>
                  )}

                  {isMine && sv.isVerifiedPro === 0 && (
                    <button
                      onClick={() => handleUpgradePro(sv.id)}
                      className="bg-[#ee4d2d] text-white px-3 py-2 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Crown className="w-3.5 h-3.5" /> Lên Thợ Uy Tín (99k/th)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Post Service Modal */}
      {showPostModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleCreateService} className="bg-white rounded-lg max-w-md w-full p-5 space-y-3">
            <h3 className="font-bold text-base text-[#ee4d2d]">Đăng Tin Thợ / Dịch Vụ Quanh Đây</h3>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full border rounded px-3 py-2 text-xs font-semibold"
            >
              {SERVICE_CATEGORIES.filter((c) => c.id !== 'ALL').map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Tiêu đề (VD: Thợ sửa điện nước 24/7 tại Xã...)"
              className="w-full border rounded px-3 py-2 text-sm"
            />
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Mô tả kinh nghiệm, khu vực phục vụ, bảng giá..."
              className="w-full border rounded px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                value={form.priceFrom}
                onChange={(e) => setForm({ ...form, priceFrom: Number(e.target.value) })}
                placeholder="Giá tham khảo từ (đ)"
                className="border rounded px-3 py-2 text-sm"
              />
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="Số điện thoại"
                className="border rounded px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPostModal(false)}
                className="px-4 py-2 text-xs text-gray-600 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="bg-[#ee4d2d] text-white px-5 py-2 rounded text-xs font-bold cursor-pointer"
              >
                Đăng Tin Miễn Phí
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VietQR Upgrade Pro Modal */}
      {upgradeQr && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-sm w-full p-5 text-center space-y-3">
            <h3 className="font-bold text-base text-[#ee4d2d] flex items-center justify-center gap-1">
              <QrCode className="w-5 h-5" /> Nâng Cấp Gói Thợ Uy Tín (99k/tháng)
            </h3>
            <p className="text-xs text-gray-600">
              Mở khóa nút Gọi 1 Chạm + Ghim đầu trang Xã/Huyện! Nội dung CK:
              <br />
              <strong className="font-mono text-gray-900">{upgradeQr.transferContent}</strong>
            </p>
            <img src={upgradeQr.vietQrUrl} alt="VietQR" className="w-56 mx-auto rounded border" />
            <div className="text-lg font-black text-[#ee4d2d]">{formatVnd(upgradeQr.amount)}</div>
            <button
              onClick={() => setUpgradeQr(null)}
              className="w-full py-2 border rounded text-xs font-bold cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
