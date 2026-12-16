import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Store, User, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocationArea } from '../context/LocationContext';
import { ThemeToggle } from '../components/ThemeToggle';

export function LoginPage() {
  const { login, register } = useAuth();
  const { provinces, districts, wards } = useLocationArea();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'USER' | 'VENDOR'>('USER');
  const [shopName, setShopName] = useState('');
  const [provinceId, setProvinceId] = useState(1);
  const [districtId, setDistrictId] = useState(1);
  const [wardId, setWardId] = useState(1);
  const [addressDetail, setAddressDetail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'LOGIN') {
        const res = await login(email, password);
        navigate(res.redirectTo, { replace: true });
      } else {
        const res = await register({
          email,
          password,
          fullName,
          phone,
          role,
          shopName,
          provinceId,
          districtId,
          wardId,
          addressDetail,
        });
        navigate(res.redirectTo, { replace: true });
      }
    } catch (err: any) {
      setError(err?.message || 'Đăng nhập thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (demoEmail: string) => {
    setError('');
    setSubmitting(true);
    try {
      const res = await login(demoEmail, '123456');
      navigate(res.redirectTo, { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Đăng nhập nhanh thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f5f5f5]">
      <header className="bg-white border-b px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-[#ee4d2d] text-white flex items-center justify-center font-black text-xl">
              S
            </div>
            <div>
              <div className="font-black text-lg text-[#ee4d2d] leading-none">CHỢ XÃ</div>
              <div className="text-[11px] text-gray-500">Đăng nhập 1 cửa • Tự động phân quyền</div>
            </div>
          </Link>
          <div className="flex items-center gap-2.5">
            <ThemeToggle variant="surface" showLabel />
            <Link to="/" className="text-xs text-[#ee4d2d] hover:underline">
              ← Quay lại trang mua sắm
            </Link>
          </div>
        </div>
      </header>

      <div className="flex-1 shopee-gradient py-8 px-4 flex items-center justify-center">
        <div className="max-w-4xl w-full grid md:grid-cols-2 gap-8 items-center">
          {/* Brand Pitch */}
          <div className="text-white space-y-4">
            <h1 className="text-3xl font-black leading-tight">
              Sàn TMĐT Địa Phương Chuẩn Shopee — Giao Nhanh 15 Phút Tại Xã/Huyện
            </h1>
            <p className="text-sm text-white/90">
              Một tài khoản duy nhất — hệ thống tự động nhận diện vai trò Người Mua, Đại Lý Tạp Hóa hoặc Quản Trị Sàn.
            </p>

            {/* Demo Accounts Quick Login */}
            <div className="bg-white/15 backdrop-blur rounded-lg p-4 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-yellow-200">
                Đăng nhập nhanh tài khoản mẫu (Pass: 123456)
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => quickLogin('user1@san.vn')}
                  className="flex items-center justify-between bg-white text-gray-900 hover:bg-orange-50 px-3 py-2 rounded text-xs font-semibold cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <User className="w-4 h-4 text-[#ee4d2d]" /> Người Mua: user1@san.vn
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#ee4d2d]" />
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('daily1@san.vn')}
                  className="flex items-center justify-between bg-white text-gray-900 hover:bg-orange-50 px-3 py-2 rounded text-xs font-semibold cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Store className="w-4 h-4 text-orange-600" /> Đại Lý Tạp Hóa: daily1@san.vn
                  </span>
                  <ArrowRight className="w-4 h-4 text-orange-600" />
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('nhanvien1@san.vn')}
                  className="flex items-center justify-between bg-white/95 text-gray-900 hover:bg-orange-50 px-3 py-2 rounded text-xs font-semibold cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <User className="w-4 h-4 text-blue-600" /> Nhân Viên Thu Ngân: nhanvien1@san.vn
                  </span>
                  <ArrowRight className="w-4 h-4 text-blue-600" />
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('shipper1@san.vn')}
                  className="flex items-center justify-between bg-emerald-300 text-gray-900 hover:bg-emerald-200 px-3 py-2 rounded text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <User className="w-4 h-4 text-emerald-900" /> Shipper / Xe Ôm Xã: shipper1@san.vn
                  </span>
                  <ArrowRight className="w-4 h-4 text-emerald-900" />
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('truongtram@san.vn')}
                  className="flex items-center justify-between bg-indigo-300 text-gray-900 hover:bg-indigo-200 px-3 py-2 rounded text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-900" /> Trưởng Trạm Vùng (40%): truongtram@san.vn
                  </span>
                  <ArrowRight className="w-4 h-4 text-indigo-900" />
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('admin@san.vn')}
                  className="flex items-center justify-between bg-yellow-300 text-gray-900 hover:bg-yellow-200 px-3 py-2 rounded text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4" /> Chủ Sàn (Admin): admin@san.vn
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Auth Card */}
          <div className="bg-white rounded-lg shadow-xl p-6">
            <div className="flex border-b mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('LOGIN');
                  setError('');
                }}
                className={`flex-1 pb-2.5 text-sm font-bold cursor-pointer ${
                  mode === 'LOGIN'
                    ? 'text-[#ee4d2d] border-b-2 border-[#ee4d2d]'
                    : 'text-gray-400'
                }`}
              >
                Đăng Nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('REGISTER');
                  setError('');
                }}
                className={`flex-1 pb-2.5 text-sm font-bold cursor-pointer ${
                  mode === 'REGISTER'
                    ? 'text-[#ee4d2d] border-b-2 border-[#ee4d2d]'
                    : 'text-gray-400'
                }`}
              >
                Đăng Ký Tài Khoản
              </button>
            </div>

            {error && (
              <div className="mb-4 p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'REGISTER' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRole('USER')}
                      className={`p-2 rounded border text-xs font-semibold cursor-pointer ${
                        role === 'USER'
                          ? 'border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]'
                          : 'border-gray-200 text-gray-600'
                      }`}
                    >
                      Người Mua Hàng
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('VENDOR')}
                      className={`p-2 rounded border text-xs font-semibold cursor-pointer ${
                        role === 'VENDOR'
                          ? 'border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]'
                          : 'border-gray-200 text-gray-600'
                      }`}
                    >
                      Mở Đại Lý / Tạp Hóa
                    </button>
                  </div>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Họ và tên"
                    className="w-full border rounded px-3 py-2 text-sm"
                  />
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Số điện thoại"
                    className="w-full border rounded px-3 py-2 text-sm"
                  />
                  {role === 'VENDOR' && (
                    <input
                      required
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="Tên cửa hàng tạp hóa / Đại lý"
                      className="w-full border rounded px-3 py-2 text-sm"
                    />
                  )}
                  <div className="grid grid-cols-3 gap-1.5">
                    <select
                      value={provinceId}
                      onChange={(e) => setProvinceId(Number(e.target.value))}
                      className="border rounded px-2 py-2 text-xs"
                    >
                      {provinces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={districtId}
                      onChange={(e) => setDistrictId(Number(e.target.value))}
                      className="border rounded px-2 py-2 text-xs"
                    >
                      {districts
                        .filter((d) => d.provinceId === provinceId)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                    </select>
                    <select
                      value={wardId}
                      onChange={(e) => setWardId(Number(e.target.value))}
                      className="border rounded px-2 py-2 text-xs"
                    >
                      {wards
                        .filter((w) => w.districtId === districtId)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <input
                    value={addressDetail}
                    onChange={(e) => setAddressDetail(e.target.value)}
                    placeholder="Thôn / Xóm / Số nhà"
                    className="w-full border rounded px-3 py-2 text-sm"
                  />
                </>
              )}

              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (VD: user1@san.vn)"
                className="w-full border rounded px-3 py-2.5 text-sm outline-none focus:border-[#ee4d2d]"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mật khẩu"
                className="w-full border rounded px-3 py-2.5 text-sm outline-none focus:border-[#ee4d2d]"
              />

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#ee4d2d] hover:bg-[#d73211] text-white font-bold py-2.5 rounded text-sm transition cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Đang xử lý...'
                  : mode === 'LOGIN'
                    ? 'ĐĂNG NHẬP'
                    : 'ĐĂNG KÝ NGAY'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
