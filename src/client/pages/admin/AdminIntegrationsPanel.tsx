import React, { useEffect, useState, useCallback } from 'react';
import {
  RefreshCw,
  Crown,
  CheckCircle2,
  XCircle,
  Plug,
  KeyRound,
  Eye,
  EyeOff,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatTime } from '../../lib/format';
import { ResponsiveDataList } from '../../components/ResponsiveDataList';

export function AdminIntegrationsPanel() {
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [showKey, setShowKey] = useState(false);
  const [savingShopee, setSavingShopee] = useState(false);

  // Shopee Open Platform API v2 config
  const [shopeePlatformId, setShopeePlatformId] = useState<number | null>(null);
  const [shopeeCfg, setShopeeCfg] = useState({
    SHOPEE_PARTNER_ID: '',
    SHOPEE_PARTNER_KEY: '',
    SHOPEE_ENV: 'MOCK_DEMO' as 'MOCK_DEMO' | 'SANDBOX' | 'LIVE',
  });

  const load = useCallback(async () => {
    const res = await apiFetch<{ platforms: any[]; logs: any[] }>('/api/admin/platforms');
    const plats = res.platforms || [];
    setPlatforms(plats);
    setLogs(res.logs || []);

    const sp = plats.find((p) => p.code === 'SHOPEE');
    if (sp) {
      setShopeePlatformId(sp.id);
      try {
        const parsed = JSON.parse(sp.apiConfigJson || '{}');
        setShopeeCfg({
          SHOPEE_PARTNER_ID: parsed.SHOPEE_PARTNER_ID || '',
          SHOPEE_PARTNER_KEY: parsed.SHOPEE_PARTNER_KEY || '',
          SHOPEE_ENV:
            parsed.SHOPEE_ENV === 'LIVE'
              ? 'LIVE'
              : parsed.SHOPEE_ENV === 'SANDBOX'
                ? 'SANDBOX'
                : 'MOCK_DEMO',
        });
      } catch {
        // default MOCK_DEMO
      }
    }
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const updatePlatform = async (id: number, patch: Record<string, any>) => {
    await apiFetch(`/api/admin/platforms/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    load();
  };

  const handleSaveShopeeConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopeePlatformId) return;
    setSavingShopee(true);
    try {
      await apiFetch(`/api/admin/platforms/${shopeePlatformId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          syncMode: 'OFFICIAL_API',
          apiConfigJson: JSON.stringify(shopeeCfg),
        }),
      });
      alert('Đã lưu cấu hình Shopee Open Platform API v2 thành công!');
      load();
    } catch (err: any) {
      alert(err?.message || 'Lỗi lưu cấu hình');
    } finally {
      setSavingShopee(false);
    }
  };

  const callbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/shopee/callback`
      : '/api/shopee/callback';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Plug className="w-5 h-5 text-[#ee4d2d]" /> Kết Nối Sàn TMĐT &amp; Shopee Open API v2
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Bật/Tắt tức thì từng nền tảng, cấu hình Partner ID/Key Shopee Open Platform và khóa tính năng cho Gói Pro.
          </p>
        </div>
        <button
          onClick={load}
          className="min-h-[40px] border bg-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Làm mới
        </button>
      </div>

      {/* Shopee Open Platform API v2 Configuration Card */}
      <form
        onSubmit={handleSaveShopeeConfig}
        className="bg-white rounded-xl shadow-xs border-2 border-orange-200 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <div>
            <h2 className="font-bold text-sm sm:text-base text-gray-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#ee4d2d]" /> Cấu Hình Shopee Open Platform API v2 (OAuth + HMAC-SHA256)
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Chế độ <strong>MOCK_DEMO</strong> cho phép Đại lý test ngay luồng Kết nối Shop Shopee → Kéo 20 SP → Đồng bộ tồn kho 2 chiều mà chưa cần duyệt App Shopee. Nhập Partner ID/Key thật &amp; chọn LIVE/SANDBOX để gọi API thật.
            </p>
          </div>
          <span
            className={`text-[11px] font-black px-2.5 py-1 rounded-full ${
              shopeeCfg.SHOPEE_ENV === 'LIVE'
                ? 'bg-emerald-100 text-emerald-800'
                : shopeeCfg.SHOPEE_ENV === 'SANDBOX'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-amber-100 text-amber-800'
            }`}
          >
            ENV: {shopeeCfg.SHOPEE_ENV}
          </span>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Môi trường (SHOPEE_ENV)
            </label>
            <select
              value={shopeeCfg.SHOPEE_ENV}
              onChange={(e) =>
                setShopeeCfg({
                  ...shopeeCfg,
                  SHOPEE_ENV: e.target.value as 'MOCK_DEMO' | 'SANDBOX' | 'LIVE',
                })
              }
              className="w-full min-h-[42px] border rounded-lg px-3 py-2 text-xs bg-white font-semibold"
            >
              <option value="MOCK_DEMO">MOCK_DEMO (Giả lập OAuth + 20 SP mẫu test ngay)</option>
              <option value="SANDBOX">SANDBOX (partner.test-stable.shopeemobile.com)</option>
              <option value="LIVE">LIVE Production (partner.shopeemobile.com)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              SHOPEE_PARTNER_ID
            </label>
            <input
              type="text"
              value={shopeeCfg.SHOPEE_PARTNER_ID}
              onChange={(e) => setShopeeCfg({ ...shopeeCfg, SHOPEE_PARTNER_ID: e.target.value })}
              placeholder="VD: 2008899 (để trống nếu dùng MOCK_DEMO)"
              className="w-full min-h-[42px] border rounded-lg px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              SHOPEE_PARTNER_KEY (Secret HMAC-SHA256)
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={shopeeCfg.SHOPEE_PARTNER_KEY}
                onChange={(e) =>
                  setShopeeCfg({ ...shopeeCfg, SHOPEE_PARTNER_KEY: e.target.value })
                }
                placeholder="shpk..."
                className="w-full min-h-[42px] border rounded-lg pl-3 pr-9 py-2 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 rounded-lg px-3 py-2 text-xs">
          <div className="text-gray-600 flex items-center gap-1.5 min-w-0">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">
              OAuth Redirect Callback URL: <strong className="font-mono text-gray-900">{callbackUrl}</strong>
            </span>
          </div>
          <button
            type="submit"
            disabled={savingShopee}
            className="min-h-[40px] bg-[#ee4d2d] hover:bg-[#d73211] text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {savingShopee ? 'Đang lưu...' : 'Lưu Cấu Hình Shopee API'}
          </button>
        </div>
      </form>

      {/* Platform Toggle Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {platforms.map((pl) => {
          const enabled = pl.isEnabled === 1;
          const reqPro = pl.requiresProPlan === 1;
          return (
            <div
              key={pl.id}
              className={`bg-white rounded-xl p-4 shadow-xs border-2 space-y-3 transition ${
                enabled ? 'border-emerald-200' : 'border-gray-200 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{pl.iconUrl || '🛒'}</span>
                  <div>
                    <div className="font-bold text-sm text-gray-900">{pl.name}</div>
                    <div className="text-[10px] font-mono text-gray-400">{pl.code}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updatePlatform(pl.id, { isEnabled: !enabled })}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition cursor-pointer ${
                    enabled ? 'bg-emerald-500' : 'bg-gray-300'
                  }`}
                  title={enabled ? 'Đang bật — bấm để tắt' : 'Đang tắt — bấm để bật'}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                      enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="text-xs flex items-center justify-between pt-2 border-t">
                <span className="flex items-center gap-1 font-semibold text-gray-700">
                  <Crown className="w-3.5 h-3.5 text-amber-500" /> Bắt buộc Gói Pro
                </span>
                <input
                  type="checkbox"
                  checked={reqPro}
                  onChange={(e) => updatePlatform(pl.id, { requiresProPlan: e.target.checked })}
                  className="w-4 h-4 accent-[#ee4d2d] cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] text-gray-500 mb-1">Chế độ đồng bộ</label>
                <select
                  value={pl.syncMode}
                  onChange={(e) => updatePlatform(pl.id, { syncMode: e.target.value })}
                  className="w-full min-h-[38px] border rounded-lg px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="OFFICIAL_API">Official Open API v2</option>
                  <option value="LINK_PARSER">Link Parser + CSV</option>
                  <option value="CSV_IMPORT">CSV Seller Center</option>
                </select>
              </div>

              <div className="text-[11px] font-semibold">
                {enabled ? (
                  <span className="text-emerald-700">● Đang mở cho Đại lý</span>
                ) : (
                  <span className="text-red-600">● Đang tạm khóa bảo trì</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Global Sync Logs */}
      <div className="space-y-3">
        <h2 className="font-bold text-sm">Lịch Sử Đồng Bộ Sản Phẩm Toàn Sàn</h2>
        <ResponsiveDataList
          items={logs}
          emptyText="Chưa có lượt đồng bộ sản phẩm nào."
          columns={[
            { key: 'shop', header: 'Đại lý', render: (l: any) => <span className="font-bold">{l.shopName}</span> },
            {
              key: 'platform',
              header: 'Nền tảng',
              render: (l: any) => (
                <span className="bg-orange-100 text-[#ee4d2d] font-bold px-2 py-0.5 rounded text-[10px]">
                  {l.platformCode}
                </span>
              ),
            },
            { key: 'cnt', header: 'SL kéo về', render: (l: any) => <strong>{l.importedCount} SP</strong> },
            {
              key: 'st',
              header: 'Trạng thái',
              render: (l: any) =>
                l.status === 'SUCCESS' ? (
                  <span className="text-emerald-700 font-bold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Thành công
                  </span>
                ) : (
                  <span className="text-red-600 font-bold inline-flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5" /> Lỗi
                  </span>
                ),
            },
            { key: 'time', header: 'Thời gian', render: (l: any) => <span className="text-gray-500">{formatTime(l.createdAt)}</span> },
          ]}
          renderMobileCard={(l: any) => (
            <div className="bg-white rounded-xl p-3.5 shadow-xs border border-gray-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">{l.shopName}</div>
                <div className="text-xs text-gray-500 mt-0.5">
                  <span className="font-bold text-[#ee4d2d]">{l.platformCode}</span> • {l.importedCount} SP •{' '}
                  {formatTime(l.createdAt)}
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-700 shrink-0">{l.status}</span>
            </div>
          )}
        />
      </div>
    </div>
  );
}
