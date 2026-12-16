import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Store, User, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocationArea } from '../context/LocationContext';
import { ThemeToggle } from '../components/ThemeToggle';

function getOAuthErrorMessage(code: string | null, provider: string | null): string {
  if (!code) return '';
  if (code === 'oauth_cancelled') {
    return 'Bạn đã hủy ủy quyền đăng nhập bằng Google / Facebook.';
  }
  if (code === 'oauth_state_invalid') {
    return 'Phiên xác thực OAuth đã hết hạn hoặc không hợp lệ. Vui lòng thử đăng nhập lại!';
  }
  if (code === 'oauth_not_configured') {
    const label = provider === 'facebook' ? 'Facebook' : 'Google';
    return `Chưa cấu hình khóa OAuth cho ${label} trên máy chủ (GOOGLE_CLIENT_ID / FACEBOOK_APP_ID). Vui lòng thiết lập biến môi trường hoặc dùng đăng nhập Email.`;
  }
  if (code === 'account_locked') {
    return 'Tài khoản của bạn đang bị khóa. Vui lòng liên hệ Quản trị viên.';
  }
  return 'Đăng nhập mạng xã hội thất bại. Vui lòng thử lại hoặc dùng Email/Mật khẩu.';
}

export function LoginPage({ initialMode = 'LOGIN' }: { initialMode?: 'LOGIN' | 'REGISTER' }) {
  const { login, register } = useAuth();
  const { provinces, districts, wards } = useLocationArea();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>(initialMode);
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
  const [error, setError] = useState(() =>
    getOAuthErrorMessage(searchParams.get('error'), searchParams.get('provider'))
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const errMsg = getOAuthErrorMessage(searchParams.get('error'), searchParams.get('provider'));
    if (errMsg) setError(errMsg);
  }, [searchParams]);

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
                className="w-full min-h-[44px] bg-[#ee4d2d] hover:bg-[#d73211] text-white font-bold py-2.5 rounded text-sm transition cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Đang xử lý...'
                  : mode === 'LOGIN'
                    ? 'ĐĂNG NHẬP'
                    : 'ĐĂNG KÝ NGAY'}
              </button>
            </form>

            {/* Social OAuth 2.0 Login / Register (Google & Facebook) */}
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-gray-200" />
              <span className="text-xs text-gray-500 font-medium">Hoặc tiếp tục với</span>
              <div className="h-px flex-1 bg-gray-200" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href="/api/auth/google"
                className="min-h-[44px] w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs sm:text-sm transition shadow-xs"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.86z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.29v3.1A12 12 0 0 0 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.1z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.1C6.23 6.87 8.88 4.76 12 4.76z"
                  />
                </svg>
                <span>Tiếp tục với Google</span>
              </a>

              <a
                href="/api/auth/facebook"
                className="min-h-[44px] w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#1565d8] text-white font-bold text-xs sm:text-sm transition shadow-xs"
              >
                <svg className="w-5 h-5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073c0 6.026 4.388 11.022 10.125 11.927v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.514c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.095 24 18.099 24 12.073z" />
                </svg>
                <span>Tiếp tục với Facebook</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
