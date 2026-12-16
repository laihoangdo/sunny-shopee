import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router';
import { Bike, MapPin, Phone, CheckCircle2, LogOut, RefreshCw, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { formatVnd, googleMapsDirUrl } from '../../lib/format';
import { ThemeToggle } from '../../components/ThemeToggle';

export function DriverPortalPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [available, setAvailable] = useState<any[]>([]);
  const [myJobs, setMyJobs] = useState<any[]>([]);
  const [earnings, setEarnings] = useState(0);

  const loadJobs = useCallback(async () => {
    const data = await apiFetch<any>('/api/driver/jobs');
    setAvailable(data.available || []);
    setMyJobs(data.myJobs || []);
    setEarnings(data.earnings || 0);
  }, []);

  useEffect(() => {
    loadJobs().catch(() => {});
    const t = setInterval(() => loadJobs().catch(() => {}), 8000);
    return () => clearInterval(t);
  }, [loadJobs]);

  const acceptJob = async (id: number) => {
    try {
      await apiFetch(`/api/driver/jobs/${id}/accept`, { method: 'POST' });
      alert('Đã nhận đơn! Hãy tới cửa hàng tạp hóa lấy hàng ngay.');
      loadJobs();
    } catch (err: any) {
      alert(err?.message || 'Không thể nhận đơn');
    }
  };

  const completeJob = async (id: number) => {
    await apiFetch(`/api/driver/jobs/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'COMPLETED' }),
    });
    alert('Đã giao thành công! Phí ship đã cộng vào thu nhập.');
    loadJobs();
  };

  return (
    <div className="min-h-screen bg-[#f5f5f5] pb-12">
      <header className="shopee-gradient text-white px-4 py-3 shadow">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bike className="w-6 h-6" />
            <div>
              <div className="font-black text-base leading-none">SHIPPER / XE ÔM XÃ</div>
              <div className="text-[11px] text-white/90">{user?.fullName}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-xs">
            <ThemeToggle variant="header" showLabel />
            <Link to="/" className="hover:underline">
              Trang chủ
            </Link>
            <button
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="flex items-center gap-1 bg-white/20 px-2.5 py-1 rounded cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Thoát
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-3 py-5 space-y-5">
        <div className="bg-white rounded p-4 shadow-xs flex items-center justify-between border-l-4 border-emerald-500">
          <div>
            <div className="text-xs text-gray-500">Tổng thu nhập phí ship đã giao</div>
            <div className="text-2xl font-black text-emerald-700 flex items-center gap-1.5 mt-0.5">
              <Wallet className="w-5 h-5" /> {formatVnd(earnings)}
            </div>
          </div>
          <button
            onClick={loadJobs}
            className="border px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Làm mới
          </button>
        </div>

        {/* Available Jobs */}
        <section className="space-y-3">
          <h2 className="font-bold text-sm uppercase text-[#ee4d2d]">
            🔔 Đơn Đang Chờ Shipper Xã ({available.length})
          </h2>
          {available.length === 0 ? (
            <div className="bg-white p-6 rounded text-center text-xs text-gray-500">
              Hiện chưa có đơn mới gọi Shipper trong khu vực của bạn.
            </div>
          ) : (
            available.map((job) => (
              <div key={job.id} className="bg-white p-4 rounded shadow-xs border-l-4 border-[#ee4d2d] space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-sm">Đơn #{job.orderCode}</span>
                  <span className="bg-emerald-100 text-emerald-800 text-xs font-black px-2.5 py-0.5 rounded">
                    Phí ship: {formatVnd(job.shippingFee)}
                  </span>
                </div>
                <div className="text-xs text-gray-700 space-y-1">
                  <div className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-orange-500" />
                    <strong>Lấy hàng:</strong> {job.shopName} ({job.shopAddress})
                  </div>
                  <div className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                    <strong>Giao tới:</strong> {job.receiverName} — {job.addressDetail}, {job.wardName}
                  </div>
                  <div>
                    <strong>Thu hộ COD:</strong>{' '}
                    <span className="text-[#ee4d2d] font-bold">
                      {job.paymentMethod === 'COD' ? formatVnd(job.totalAmount) : '0đ (Đã thanh toán)'}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {job.shopLat && job.shopLng && (
                    <a
                      href={googleMapsDirUrl(job.shopLat, job.shopLng)}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[42px] border border-blue-200 bg-blue-50 text-blue-700 font-bold py-2 rounded text-xs flex items-center justify-center gap-1"
                    >
                      🗺️ Chỉ đường tới Shop
                    </a>
                  )}
                  <button
                    onClick={() => acceptJob(job.id)}
                    className="min-h-[42px] bg-[#ee4d2d] hover:bg-[#d73211] text-white font-bold py-2 rounded text-xs cursor-pointer"
                  >
                    NHẬN ĐƠN NGAY
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        {/* My Accepted Jobs */}
        <section className="space-y-3">
          <h2 className="font-bold text-sm uppercase text-gray-700">
            📦 Đơn Của Tôi ({myJobs.length})
          </h2>
          {myJobs.map((job) => (
            <div key={job.id} className="bg-white p-4 rounded shadow-xs space-y-2">
              <div className="flex justify-between items-center">
                <span className="font-bold text-sm">
                  #{job.orderCode} • {job.shopName}
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                    job.status === 'COMPLETED'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-indigo-100 text-indigo-700'
                  }`}
                >
                  {job.status === 'COMPLETED' ? 'Đã giao' : 'Đang giao'}
                </span>
              </div>
              <div className="text-xs text-gray-600">
                Khách: {job.receiverName} (
                <a href={`tel:${job.receiverPhone}`} className="text-blue-600 underline inline-flex items-center gap-0.5">
                  <Phone className="w-3 h-3" /> {job.receiverPhone}
                </a>
                ) — {job.addressDetail}
              </div>
              {job.status !== 'COMPLETED' && (
                <button
                  onClick={() => completeJob(job.id)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Xác Nhận Đã Giao Thành Công
                </button>
              )}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
