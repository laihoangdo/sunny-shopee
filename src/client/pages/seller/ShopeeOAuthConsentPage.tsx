import React, { useState } from 'react';
import { useSearchParams, Link } from 'react-router';
import { ShieldCheck, CheckCircle2, Lock, Store, ArrowLeft, KeyRound } from 'lucide-react';
import { ThemeToggle } from '../../components/ThemeToggle';

export function ShopeeOAuthConsentPage() {
  const [params] = useSearchParams();
  const localShopId = params.get('local_shop_id') || '1';
  const shopUrl = params.get('shop_url') || 'https://shopee.vn/taphoacoba';
  const partnerId = params.get('partner_id') || '2008899';
  const sign = params.get('sign') || '';

  const [shopeeAccount, setShopeeAccount] = useState('chushop_taphoa@shopee.vn');
  const [shopeeShopId, setShopeeShopId] = useState('88412905');
  const [authorizing, setAuthorizing] = useState(false);

  const handleAuthorize = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthorizing(true);
    const mockCode = `MOCK_CODE_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const callbackUrl = `/api/shopee/callback?code=${encodeURIComponent(mockCode)}&shop_id=${encodeURIComponent(shopeeShopId)}&local_shop_id=${encodeURIComponent(localShopId)}&shop_url=${encodeURIComponent(shopUrl)}`;
    window.location.href = callbackUrl;
  };

  return (
    <div className="min-h-[100dvh] bg-[#f5f5f5] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-orange-200 overflow-hidden">
        {/* Shopee Open Platform Header */}
        <div className="bg-gradient-to-r from-[#ee4d2d] to-[#ff6633] text-white p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-black text-lg">
              <Store className="w-6 h-6" /> Shopee Open Platform
            </div>
            <div className="flex items-center gap-1.5">
              <span className="bg-white/20 text-[10px] font-bold px-2 py-0.5 rounded-full">
                MOCK DEMO OAUTH v2
              </span>
              <ThemeToggle variant="header" />
            </div>
          </div>
          <p className="text-xs text-white/90 mt-1">
            Cổng Ủy Quyền Kết Nối Shop Shopee chính thức (Chế độ Sandbox/Demo Simulator)
          </p>
        </div>

        <form onSubmit={handleAuthorize} className="p-5 space-y-4">
          <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 text-xs space-y-1">
            <div className="font-bold text-gray-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#ee4d2d]" /> Ứng dụng yêu cầu quyền: Chợ Xã Hyper-Local
            </div>
            <div className="text-gray-600">
              Link Shop: <strong className="text-[#ee4d2d] break-all">{shopUrl}</strong>
            </div>
            <div className="text-[11px] font-mono text-gray-500 flex items-center gap-1">
              <KeyRound className="w-3 h-3" /> Partner ID: {partnerId} • HMAC-SHA256:{' '}
              {sign ? `${sign.slice(0, 14)}...` : 'Verified'}
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Tài khoản Shopee Seller Center (Demo)
              </label>
              <input
                type="text"
                required
                value={shopeeAccount}
                onChange={(e) => setShopeeAccount(e.target.value)}
                className="w-full min-h-[42px] border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Shopee Shop ID
              </label>
              <input
                type="text"
                required
                value={shopeeShopId}
                onChange={(e) => setShopeeShopId(e.target.value)}
                className="w-full min-h-[42px] border rounded-lg px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="bg-gray-50 rounded-xl p-3 space-y-1.5 text-xs text-gray-700">
            <div className="font-bold text-gray-900 mb-1">Các quyền sẽ được cấp:</div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              Đọc danh sách 20 sản phẩm, giá bán &amp; biến thể SKU (product:read)
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              Đồng bộ tồn kho 2 chiều tự động khi có đơn hàng tại Xã (stock:sync)
            </div>
            <div className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              Tự động làm mới Access Token an toàn mỗi 4 giờ
            </div>
          </div>

          <button
            type="submit"
            disabled={authorizing}
            className="w-full min-h-[46px] bg-[#ee4d2d] hover:bg-[#d73211] text-white font-black rounded-xl text-sm shadow transition cursor-pointer disabled:opacity-60"
          >
            {authorizing ? 'Đang cấp quyền & tạo Token...' : 'Xác Nhận Ủy Quyền & Kết Nối Shopee'}
          </button>

          <Link
            to="/seller/multi-market"
            className="block text-center text-xs text-gray-500 hover:text-gray-800 pt-1"
          >
            <ArrowLeft className="w-3.5 h-3.5 inline mr-1" /> Hủy bỏ và quay lại Kênh Đại Lý
          </Link>
        </form>
      </div>
    </div>
  );
}
