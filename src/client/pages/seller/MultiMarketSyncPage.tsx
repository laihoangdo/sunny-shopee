import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  ArrowLeft,
  Link2,
  FileSpreadsheet,
  UploadCloud,
  Lock,
  CheckCircle2,
  Trash2,
  Percent,
  Sparkles,
  RefreshCw,
  Store,
  AlertTriangle,
  Crown,
  Unplug,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatTime, formatVnd } from '../../lib/format';
import { UpgradePlanModal } from '../../components/UpgradePlanModal';
import { ThemeToggle } from '../../components/ThemeToggle';

const SAMPLE_CSV = `Tên sản phẩm,SKU,Giá bán,Tồn kho,Link ảnh,Mô tả
Gạo Nếp Cái Hoa Vàng Túi 2kg,NEP-2KG,78000,40,https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80,Gạo nếp thơm dẻo đặc sản
Thùng 24 Lon Bia Hà Nội 330ml,BIA-HN-24,265000,25,https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&q=80,Bia Hà Nội chính hãng date mới`;

export function MultiMarketSyncPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [quota, setQuota] = useState({
    used: 0,
    max: 10,
    packageTier: 0,
    planName: 'Gói Cơ bản',
  });
  const [selectedPlatform, setSelectedPlatform] = useState('SHOPEE');
  const [mode, setMode] = useState<'SHOPEE_OAUTH' | 'LINK' | 'CSV'>('SHOPEE_OAUTH');

  // Shopee OAuth Open API State
  const [shopeeConn, setShopeeConn] = useState<any>(null);
  const [shopeeEnvMode, setShopeeEnvMode] = useState<string>('MOCK_DEMO');
  const [shopUrlInput, setShopUrlInput] = useState('https://shopee.vn/taphoacoba');
  const [connectingShopee, setConnectingShopee] = useState(false);
  const [remoteProducts, setRemoteProducts] = useState<any[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [selectedRemoteIds, setSelectedRemoteIds] = useState<string[]>([]);
  const [syncingStock, setSyncingStock] = useState(false);
  const [importingShopee, setImportingShopee] = useState(false);
  const [shopeePricePct, setShopeePricePct] = useState(0);

  // Link & CSV Fallback State
  const [urlsText, setUrlsText] = useState(
    'https://shopee.vn/gao-st25-dac-san-soc-trang-5kg-i.12345.67890\nhttps://shopee.vn/nuoc-mam-phu-quoc-chinh-hang-500ml-i.12345.99999'
  );
  const [csvText, setCsvText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [staging, setStaging] = useState<any[]>([]);
  const [categoryId, setCategoryId] = useState(1);
  const [priceAdjustPct, setPriceAdjustPct] = useState(0);
  const [mirrorToR2, setMirrorToR2] = useState(true);
  const [publishing, setPublishing] = useState(false);

  // Upgrade Plan Modal State
  const [upgradeModal, setUpgradeModal] = useState<{
    open: boolean;
    message?: string;
  }>({ open: false });

  const loadRemoteShopeeProducts = useCallback(async () => {
    setLoadingRemote(true);
    try {
      const res = await apiFetch<any>('/api/seller/shopee/remote-products');
      setRemoteProducts(res.items || []);
      if (res.quota) setQuota(res.quota);
      if (res.connection) setShopeeConn(res.connection);
    } catch {
      setRemoteProducts([]);
    } finally {
      setLoadingRemote(false);
    }
  }, []);

  const load = useCallback(async () => {
    const [syncData, home, spConnData] = await Promise.all([
      apiFetch<any>('/api/seller/sync/platforms'),
      apiFetch<any>('/api/marketplace/home'),
      apiFetch<any>('/api/seller/shopee/connection').catch(() => ({})),
    ]);
    setPlatforms(syncData.platforms || []);
    setQuota(
      syncData.quota || { used: 0, max: 10, packageTier: 0, planName: 'Gói Cơ bản' }
    );
    setCategories(home.categories || []);
    if (home.categories?.[0]) setCategoryId((prev) => prev || home.categories[0].id);

    setShopeeConn(spConnData.connection || null);
    setShopeeEnvMode(spConnData.envMode || 'MOCK_DEMO');
    if (spConnData.connection) {
      loadRemoteShopeeProducts();
    } else {
      setRemoteProducts([]);
    }
  }, [loadRemoteShopeeProducts]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  // Handle OAuth callback query notifications
  useEffect(() => {
    const connected = searchParams.get('connected');
    const err = searchParams.get('shopee_error');
    if (connected === 'shopee') {
      alert('🎉 Kết nối Shop Shopee Open API thành công! Đang tải danh sách sản phẩm từ Shopee...');
      setSelectedPlatform('SHOPEE');
      setMode('SHOPEE_OAUTH');
      setSearchParams({}, { replace: true });
      load();
    } else if (err) {
      alert(`Không thể kết nối Shopee: ${decodeURIComponent(err)}`);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, load]);

  const currentPlat = platforms.find((p) => p.code === selectedPlatform);
  const isLockedPro = currentPlat?.requiresProPlan === 1 && quota.packageTier < 1;
  const isDisabled = currentPlat && currentPlat.isEnabled === 0;
  const remainingSlots = quota.max === -1 ? 99999 : Math.max(0, quota.max - quota.used);
  const isQuotaFull = quota.max !== -1 && quota.used >= quota.max;
  const quotaPct =
    quota.max === -1 ? 10 : Math.min(100, Math.round((quota.used / Math.max(1, quota.max)) * 100));

  const handleConnectShopeeOAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnectingShopee(true);
    try {
      const res = await apiFetch<{ authUrl: string }>(
        `/api/seller/shopee/auth-url?shopUrl=${encodeURIComponent(shopUrlInput.trim())}`
      );
      window.location.href = res.authUrl;
    } catch (err: any) {
      if (err?.code === 'PRO_REQUIRED') {
        setUpgradeModal({ open: true, message: err.message });
      } else {
        alert(err?.message || 'Không thể khởi tạo kết nối Shopee');
      }
      setConnectingShopee(false);
    }
  };

  const handleToggleAutoSync = async (nextVal: boolean) => {
    await apiFetch('/api/seller/shopee/auto-sync', {
      method: 'PATCH',
      body: JSON.stringify({ autoSyncStock: nextVal }),
    });
    setShopeeConn((prev: any) => (prev ? { ...prev, autoSyncStock: nextVal ? 1 : 0 } : prev));
  };

  const handleDisconnectShopee = async () => {
    if (!confirm('Ngắt kết nối OAuth với Shop Shopee này?')) return;
    await apiFetch('/api/seller/shopee/connection', { method: 'DELETE' });
    setShopeeConn(null);
    setRemoteProducts([]);
    setSelectedRemoteIds([]);
  };

  const handleSyncStockNow = async (productId?: number) => {
    setSyncingStock(true);
    try {
      const res = await apiFetch<{ updatedCount: number }>('/api/seller/shopee/sync-stock', {
        method: 'POST',
        body: JSON.stringify(productId ? { productId } : {}),
      });
      alert(`✅ Đã đồng bộ tồn kho & giá mới nhất từ Shopee cho ${res.updatedCount} sản phẩm!`);
      await loadRemoteShopeeProducts();
    } catch (err: any) {
      alert(err?.message || 'Lỗi đồng bộ tồn kho');
    } finally {
      setSyncingStock(false);
    }
  };

  const handleImportSelectedFromShopee = async () => {
    if (selectedRemoteIds.length === 0) return;

    const newOnlyCount = remoteProducts.filter(
      (rp) => selectedRemoteIds.includes(rp.item_id) && rp.syncState === 'NOT_IMPORTED'
    ).length;

    if (quota.max !== -1 && quota.used + newOnlyCount > quota.max) {
      setUpgradeModal({
        open: true,
        message: `Bạn đang có ${quota.used}/${quota.max} sản phẩm. Kéo thêm ${newOnlyCount} sản phẩm mới từ Shopee sẽ vượt giới hạn tối đa ${quota.max} sản phẩm của ${quota.planName}. Vui lòng nâng cấp gói!`,
      });
      return;
    }

    setImportingShopee(true);
    try {
      const res = await apiFetch<{ importedCount: number; updatedCount: number }>(
        '/api/seller/shopee/import',
        {
          method: 'POST',
          body: JSON.stringify({
            itemIds: selectedRemoteIds,
            categoryId,
            priceAdjustPct: shopeePricePct,
            mirrorToR2,
          }),
        }
      );
      alert(
        `🎉 Hoàn tất! Đã kéo mới ${res.importedCount} sản phẩm và cập nhật ${res.updatedCount} sản phẩm từ Shopee về Cửa hàng địa phương!`
      );
      setSelectedRemoteIds([]);
      await load();
    } catch (err: any) {
      if (err?.code === 'PLAN_QUOTA_EXCEEDED' || err?.code === 'PRO_REQUIRED') {
        setUpgradeModal({ open: true, message: err.message });
      } else {
        alert(err?.message || 'Lỗi kéo sản phẩm từ Shopee');
      }
    } finally {
      setImportingShopee(false);
    }
  };

  const handleParseLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setParsing(true);
    try {
      const urls = urlsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiFetch<{ items: any[] }>('/api/seller/sync/parse-links', {
        method: 'POST',
        body: JSON.stringify({ platformCode: selectedPlatform, urls }),
      });
      setStaging(res.items || []);
    } catch (err: any) {
      if (err?.code === 'PRO_REQUIRED') {
        setUpgradeModal({ open: true, message: err.message });
      } else {
        alert(err?.message || 'Lỗi phân tích link');
      }
    } finally {
      setParsing(false);
    }
  };

  const handleParseCsv = async (rawText: string) => {
    setParsing(true);
    try {
      const res = await apiFetch<{ items: any[] }>('/api/seller/sync/import-csv', {
        method: 'POST',
        body: JSON.stringify({ platformCode: selectedPlatform, csvText: rawText }),
      });
      setStaging(res.items || []);
    } catch (err: any) {
      if (err?.code === 'PRO_REQUIRED') {
        setUpgradeModal({ open: true, message: err.message });
      } else {
        alert(err?.message || 'Lỗi đọc file CSV');
      }
    } finally {
      setParsing(false);
    }
  };

  const applyBulkPriceAdjust = () => {
    if (!priceAdjustPct) return;
    setStaging((prev) =>
      prev.map((item) => ({
        ...item,
        price: Math.max(1000, Math.round(item.price * (1 + priceAdjustPct / 100))),
      }))
    );
    setPriceAdjustPct(0);
  };

  const handlePublish = async () => {
    if (staging.length === 0) return;
    if (quota.max !== -1 && quota.used + staging.length > quota.max) {
      setUpgradeModal({
        open: true,
        message: `Bạn đang có ${quota.used}/${quota.max} sản phẩm. Đăng thêm ${staging.length} sản phẩm sẽ vượt giới hạn tối đa ${quota.max} sản phẩm của ${quota.planName}.`,
      });
      return;
    }

    setPublishing(true);
    try {
      const res = await apiFetch<{ importedCount: number }>('/api/seller/sync/confirm', {
        method: 'POST',
        body: JSON.stringify({
          platformCode: selectedPlatform,
          categoryId,
          mirrorToR2,
          items: staging,
        }),
      });
      alert(`🎉 Đã đồng bộ & đăng thành công ${res.importedCount} sản phẩm từ ${selectedPlatform}!`);
      setStaging([]);
      load();
    } catch (err: any) {
      if (err?.code === 'PLAN_QUOTA_EXCEEDED' || err?.code === 'PRO_REQUIRED') {
        setUpgradeModal({ open: true, message: err.message });
      } else {
        alert(err?.message || 'Không thể đăng sản phẩm');
      }
    } finally {
      setPublishing(false);
    }
  };

  const selectedNewCount = remoteProducts.filter(
    (rp) => selectedRemoteIds.includes(rp.item_id) && rp.syncState === 'NOT_IMPORTED'
  ).length;
  const wouldExceedQuota = quota.max !== -1 && quota.used + selectedNewCount > quota.max;

  return (
    <div className="min-h-[100dvh] bg-[#f5f5f5] pb-12 overflow-x-hidden">
      <header className="shopee-gradient text-white px-4 py-3 pt-safe shadow">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Link to="/seller" className="text-white/90 hover:text-white flex items-center gap-1 text-xs font-bold">
              <ArrowLeft className="w-4 h-4" /> Kênh Đại Lý
            </Link>
            <h1 className="font-black text-sm sm:text-lg flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-yellow-200" /> ĐỒNG BỘ ĐA SÀN &amp; SHOPEE OPEN API v2
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle variant="header" showLabel />
            <button
              type="button"
              onClick={() => setUpgradeModal({ open: true })}
              className="text-xs bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-full font-bold flex items-center gap-1 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-yellow-200" />
              {quota.used}/{quota.max === -1 ? '∞' : quota.max} SP ({quota.planName})
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 py-5 space-y-5">
        {/* Strict Quota Progress Bar */}
        <section
          className={`rounded-xl p-4 shadow-xs border ${
            isQuotaFull ? 'bg-red-50 border-red-300' : 'bg-white border-gray-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-bold text-gray-900 flex items-center gap-1.5">
              {isQuotaFull && <AlertTriangle className="w-4 h-4 text-red-600" />}
              Đã đăng:{' '}
              <span className={isQuotaFull ? 'text-red-600 font-black' : 'text-[#ee4d2d] font-black'}>
                {quota.used} / {quota.max === -1 ? 'Không giới hạn' : quota.max} sản phẩm
              </span>{' '}
              <span className="text-gray-500">({quota.planName})</span>
            </div>
            <button
              type="button"
              onClick={() =>
                setUpgradeModal({
                  open: true,
                  message: isQuotaFull
                    ? `Bạn đã đạt giới hạn tối đa ${quota.max} sản phẩm của ${quota.planName}. Nâng cấp ngay để kéo không giới hạn sản phẩm từ Shopee!`
                    : undefined,
                })
              }
              className="bg-[#ee4d2d] hover:bg-[#d73211] text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" /> Nâng Cấp Gói
            </button>
          </div>
          {quota.max !== -1 && (
            <div className="mt-2 h-2.5 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  quotaPct >= 100 ? 'bg-red-600' : quotaPct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          )}
        </section>

        {/* Step 1: Select Platform */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {platforms.map((pl) => {
            const disabled = pl.isEnabled === 0;
            const proLock = pl.requiresProPlan === 1 && quota.packageTier < 1;
            const active = selectedPlatform === pl.code;
            return (
              <button
                key={pl.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setSelectedPlatform(pl.code);
                  setMode(pl.code === 'SHOPEE' ? 'SHOPEE_OAUTH' : 'LINK');
                }}
                className={`p-3 rounded-xl border-2 text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  active
                    ? 'border-[#ee4d2d] bg-orange-50 shadow-xs'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xl">{pl.iconUrl || '🛒'}</span>
                  {disabled ? (
                    <span className="text-[10px] bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded font-bold">
                      Bảo trì
                    </span>
                  ) : proLock ? (
                    <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                      <Lock className="w-2.5 h-2.5" /> Pro
                    </span>
                  ) : pl.code === 'SHOPEE' && shopeeConn ? (
                    <span className="text-[10px] bg-emerald-600 text-white px-1.5 py-0.5 rounded font-bold">
                      Đã kết nối
                    </span>
                  ) : (
                    <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-bold">
                      Sẵn sàng
                    </span>
                  )}
                </div>
                <div className="font-bold text-xs sm:text-sm text-gray-900 mt-1.5">{pl.name}</div>
              </button>
            );
          })}
        </section>

        {/* Gate Notice */}
        {isDisabled ? (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800 font-semibold">
            Nền tảng {currentPlat?.name} hiện đang tạm bảo trì bởi Quản trị viên.
          </div>
        ) : isLockedPro ? (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-amber-900">
              <strong>🔒 Tính năng Gói Pro/VIP:</strong> Đồng bộ sản phẩm từ {currentPlat?.name} yêu cầu Gói Tạp Hóa Pro hoặc Độc Quyền Xã.
            </div>
            <button
              type="button"
              onClick={() =>
                setUpgradeModal({
                  open: true,
                  message: `Đồng bộ từ ${currentPlat?.name} yêu cầu Gói Tạp Hóa Pro hoặc Độc Quyền Xã.`,
                })
              }
              className="bg-[#ee4d2d] text-white px-4 py-2 rounded-lg text-xs font-bold cursor-pointer"
            >
              Nâng Cấp Gói Ngay →
            </button>
          </div>
        ) : (
          <section className="bg-white rounded-xl shadow-xs p-4 sm:p-5 space-y-4">
            {/* Sync Mode Tabs */}
            <div className="flex flex-wrap gap-2 border-b pb-3">
              {selectedPlatform === 'SHOPEE' && (
                <button
                  type="button"
                  onClick={() => setMode('SHOPEE_OAUTH')}
                  className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    mode === 'SHOPEE_OAUTH' ? 'bg-[#ee4d2d] text-white' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  <Store className="w-4 h-4" /> Kết Nối Shop Shopee OAuth API v2 (2 Chiều)
                </button>
              )}
              <button
                type="button"
                onClick={() => setMode('LINK')}
                className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  mode === 'LINK' ? 'bg-[#ee4d2d] text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                <Link2 className="w-4 h-4" /> Kéo Từ Link Sản Phẩm
              </button>
              <button
                type="button"
                onClick={() => setMode('CSV')}
                className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  mode === 'CSV' ? 'bg-[#ee4d2d] text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" /> Import File CSV Seller Center
              </button>
            </div>

            {/* MODE 1: SHOPEE OPEN PLATFORM OAUTH v2 + 2-WAY STOCK SYNC */}
            {mode === 'SHOPEE_OAUTH' && selectedPlatform === 'SHOPEE' && (
              <div className="space-y-4">
                {!shopeeConn ? (
                  <form
                    onSubmit={handleConnectShopeeOAuth}
                    className="bg-gradient-to-br from-orange-50 to-amber-50 border-2 border-orange-200 rounded-xl p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-black text-sm sm:text-base text-gray-900 flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-[#ee4d2d]" /> Kết Nối Chính Thức Shop Shopee (OAuth v2 + HMAC-SHA256)
                      </h2>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-200 text-amber-900">
                        Chế độ: {shopeeEnvMode}
                      </span>
                    </div>
                    <p className="text-xs text-gray-700">
                      Nhập link gian hàng Shopee của bạn để đăng nhập ủy quyền an toàn, kéo hàng loạt sản phẩm &amp; phân loại SKU và tự động đồng bộ tồn kho 2 chiều khi có khách đặt tại Xã!
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        required
                        value={shopUrlInput}
                        onChange={(e) => setShopUrlInput(e.target.value)}
                        placeholder="https://shopee.vn/taphoacoba"
                        className="flex-1 min-h-[44px] border border-orange-300 bg-white rounded-lg px-3 py-2 text-sm"
                      />
                      <button
                        type="submit"
                        disabled={connectingShopee}
                        className="min-h-[44px] bg-[#ee4d2d] hover:bg-[#d73211] text-white px-5 py-2.5 rounded-lg text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
                      >
                        <ExternalLink className="w-4 h-4" />
                        {connectingShopee ? 'Đang tạo chữ ký HMAC...' : 'Kết Nối & Đăng Nhập Shopee'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    {/* Connected Shop Header & 2-Way Stock Sync Controls */}
                    <div className="bg-emerald-50 border-2 border-emerald-200 rounded-xl p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="bg-emerald-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                              ĐÃ KẾT NỐI SHOPEE API v2
                            </span>
                            <span className="font-black text-sm sm:text-base text-gray-900">
                              {shopeeConn.externalShopName}
                            </span>
                            <span className="text-[11px] font-mono text-gray-500">
                              (Shop ID: {shopeeConn.externalShopId})
                            </span>
                          </div>
                          <div className="text-xs text-gray-600 mt-1">
                            Đồng bộ gần nhất:{' '}
                            <strong>
                              {shopeeConn.lastSyncedAt ? formatTime(shopeeConn.lastSyncedAt) : 'Chưa đồng bộ'}
                            </strong>{' '}
                            • Chế độ: <strong>{shopeeEnvMode}</strong>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={syncingStock}
                            onClick={() => handleSyncStockNow()}
                            className="min-h-[40px] bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${syncingStock ? 'animate-spin' : ''}`} />
                            Đồng Bộ Tồn Kho &amp; Giá Ngay
                          </button>
                          <button
                            type="button"
                            onClick={handleDisconnectShopee}
                            className="min-h-[40px] border border-red-300 bg-white text-red-600 px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Unplug className="w-3.5 h-3.5" /> Ngắt kết nối
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-emerald-200 text-xs">
                        <label className="flex items-center gap-2 font-semibold text-emerald-950 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={shopeeConn.autoSyncStock === 1}
                            onChange={(e) => handleToggleAutoSync(e.target.checked)}
                            className="w-4 h-4 accent-emerald-600"
                          />
                          Tự động đồng bộ tồn kho 2 chiều (Cron 4h/lần + Tự trừ kho Shopee khi có đơn tại Xã)
                        </label>
                        <button
                          type="button"
                          onClick={loadRemoteShopeeProducts}
                          className="text-emerald-800 font-bold hover:underline cursor-pointer"
                        >
                          Tải lại danh sách từ Shopee
                        </button>
                      </div>
                    </div>

                    {/* Toolbar for Importing Selected Shopee Items */}
                    <div className="bg-gray-50 border rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            const notImported = remoteProducts
                              .filter((p) => p.syncState === 'NOT_IMPORTED')
                              .slice(0, quota.max === -1 ? 50 : remainingSlots)
                              .map((p) => p.item_id);
                            setSelectedRemoteIds(notImported);
                          }}
                          className="min-h-[36px] bg-white border px-2.5 py-1 rounded-lg font-bold text-gray-700 cursor-pointer"
                        >
                          Chọn tối đa theo gói ({quota.max === -1 ? 'Tất cả' : `còn ${remainingSlots} slot`})
                        </button>
                        {selectedRemoteIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedRemoteIds([])}
                            className="text-gray-500 hover:text-gray-800 font-semibold cursor-pointer"
                          >
                            Bỏ chọn ({selectedRemoteIds.length})
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <select
                          value={categoryId}
                          onChange={(e) => setCategoryId(Number(e.target.value))}
                          className="min-h-[36px] border rounded-lg px-2 py-1 bg-white"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              Danh mục: {c.name}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center border rounded-lg bg-white px-2">
                          <span className="text-[11px] text-gray-500 mr-1">Chỉnh giá %:</span>
                          <input
                            type="number"
                            value={shopeePricePct}
                            onChange={(e) => setShopeePricePct(Number(e.target.value))}
                            className="w-12 py-1 text-xs text-center outline-none font-bold"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={importingShopee || selectedRemoteIds.length === 0}
                          onClick={handleImportSelectedFromShopee}
                          className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-black text-white cursor-pointer disabled:opacity-50 ${
                            wouldExceedQuota
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-[#ee4d2d] hover:bg-[#d73211]'
                          }`}
                        >
                          {importingShopee
                            ? 'Đang kéo về...'
                            : wouldExceedQuota
                              ? `Vượt Quota Gói (${selectedNewCount} SP) — Nâng cấp`
                              : `Kéo ${selectedRemoteIds.length} SP Về Sàn Địa Phương`}
                        </button>
                      </div>
                    </div>

                    {/* Remote Products List (Desktop + Mobile Responsive Cards) */}
                    {loadingRemote ? (
                      <div className="py-10 text-center text-xs text-gray-500">
                        Đang gọi Shopee Open API v2 (/get_item_list &amp; /get_model_list)...
                      </div>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-3">
                        {remoteProducts.map((rp) => {
                          const checked = selectedRemoteIds.includes(rp.item_id);
                          return (
                            <div
                              key={rp.item_id}
                              onClick={() =>
                                setSelectedRemoteIds((prev) =>
                                  prev.includes(rp.item_id)
                                    ? prev.filter((id) => id !== rp.item_id)
                                    : [...prev, rp.item_id]
                                )
                              }
                              className={`border-2 rounded-xl p-3 flex gap-3 items-start cursor-pointer transition ${
                                checked
                                  ? 'border-[#ee4d2d] bg-orange-50/50'
                                  : 'border-gray-200 bg-white hover:border-gray-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {}}
                                className="mt-1 w-4 h-4 accent-[#ee4d2d] shrink-0"
                              />
                              <img
                                src={rp.image_url}
                                alt=""
                                className="w-16 h-16 rounded-lg object-cover border shrink-0"
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="font-bold text-xs text-gray-900 line-clamp-2">
                                    {rp.item_name}
                                  </div>
                                  {rp.syncState === 'SYNCED' ? (
                                    <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0">
                                      Đã đồng bộ
                                    </span>
                                  ) : rp.syncState === 'STOCK_DIFF' ? (
                                    <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0">
                                      Chênh lệch kho
                                    </span>
                                  ) : (
                                    <span className="bg-gray-100 text-gray-600 text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0">
                                      Chưa kéo về
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-black text-[#ee4d2d]">
                                    {formatVnd(rp.price)}
                                  </span>
                                  <span className="text-gray-500">Kho Shopee: {rp.stock}</span>
                                  {rp.localStock !== null && (
                                    <span className="text-indigo-700 font-semibold">
                                      • Kho Sàn: {rp.localStock}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-gray-400 font-mono">
                                  Item #{rp.item_id} • {rp.models?.length || 1} phân loại SKU
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* MODE 2: LINK PARSER */}
            {mode === 'LINK' && (
              <form onSubmit={handleParseLinks} className="space-y-3">
                <label className="block text-xs font-semibold text-gray-700">
                  Dán 1 hoặc nhiều link sản phẩm từ {currentPlat?.name} (mỗi dòng 1 link):
                </label>
                <textarea
                  rows={4}
                  value={urlsText}
                  onChange={(e) => setUrlsText(e.target.value)}
                  placeholder="https://shopee.vn/..."
                  className="w-full border rounded-lg p-3 text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={parsing}
                  className="min-h-[44px] bg-[#ee4d2d] hover:bg-[#d73211] text-white px-5 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {parsing ? 'Đang phân tích sản phẩm...' : 'Phân Tích & Xem Trước Sản Phẩm'}
                </button>
              </form>
            )}

            {/* MODE 3: CSV SELLER CENTER */}
            {mode === 'CSV' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[44px] border-2 border-dashed border-[#ee4d2d] bg-orange-50 text-[#ee4d2d] px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                    <UploadCloud className="w-4 h-4" /> Tải lên file CSV từ Shopee / TikTok
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const txt = await f.text();
                        setCsvText(txt);
                        handleParseCsv(txt);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCsvText(SAMPLE_CSV);
                      handleParseCsv(SAMPLE_CSV);
                    }}
                    className="min-h-[44px] border border-gray-300 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Dùng file CSV mẫu để thử ngay
                  </button>
                </div>
                {csvText && (
                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    className="w-full border rounded-lg p-2.5 text-xs font-mono"
                  />
                )}
              </div>
            )}
          </section>
        )}

        {/* Step 3: Staging Preview for Link/CSV Mode */}
        {staging.length > 0 && (
          <section className="bg-white rounded-xl shadow-xs p-4 sm:p-5 space-y-4 border-t-4 border-emerald-500">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Bản Xem Trước ({staging.length}{' '}
                sản phẩm sẵn sàng đăng)
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(Number(e.target.value))}
                  className="min-h-[38px] border rounded-lg px-2.5 py-1 bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      Danh mục: {c.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center border rounded-lg overflow-hidden">
                  <input
                    type="number"
                    value={priceAdjustPct}
                    onChange={(e) => setPriceAdjustPct(Number(e.target.value))}
                    placeholder="+/- %"
                    className="w-16 px-2 py-1.5 text-xs text-center outline-none"
                  />
                  <button
                    type="button"
                    onClick={applyBulkPriceAdjust}
                    className="bg-indigo-600 text-white px-2.5 py-1.5 text-xs font-bold flex items-center gap-0.5 cursor-pointer"
                  >
                    <Percent className="w-3 h-3" /> Chỉnh giá loạt
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {staging.map((item, idx) => (
                <div
                  key={idx}
                  className="border rounded-lg p-3 flex flex-col sm:flex-row gap-3 items-start sm:items-center bg-gray-50/60"
                >
                  <img
                    src={item.imageUrl}
                    alt=""
                    className="w-16 h-16 rounded-lg object-cover border shrink-0"
                  />
                  <div className="flex-1 w-full grid sm:grid-cols-12 gap-2">
                    <input
                      value={item.name}
                      onChange={(e) =>
                        setStaging((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                        )
                      }
                      className="sm:col-span-6 border rounded px-2.5 py-1.5 text-xs font-semibold bg-white"
                    />
                    <input
                      type="number"
                      value={item.price}
                      onChange={(e) =>
                        setStaging((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, price: Number(e.target.value) } : x
                          )
                        )
                      }
                      className="sm:col-span-3 border rounded px-2.5 py-1.5 text-xs font-bold text-[#ee4d2d] bg-white"
                    />
                    <input
                      type="number"
                      value={item.stock}
                      onChange={(e) =>
                        setStaging((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, stock: Number(e.target.value) } : x
                          )
                        )
                      }
                      className="sm:col-span-2 border rounded px-2.5 py-1.5 text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setStaging((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 text-red-500 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
              <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mirrorToR2}
                  onChange={(e) => setMirrorToR2(e.target.checked)}
                />
                Tự động tải ảnh sản phẩm về lưu trữ trên Cloudflare R2
              </label>
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublish}
                className="min-h-[46px] bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-lg text-sm font-black cursor-pointer disabled:opacity-60"
              >
                {publishing
                  ? 'Đang lưu ảnh R2 & đăng bán...'
                  : `Đăng ${staging.length} Sản Phẩm Lên Cửa Hàng`}
              </button>
            </div>
          </section>
        )}
      </main>

      <UpgradePlanModal
        open={upgradeModal.open}
        onClose={() => setUpgradeModal({ open: false })}
        reasonMessage={upgradeModal.message}
        currentUsed={quota.used}
        currentLimit={quota.max}
        onSuccess={() => load()}
      />
    </div>
  );
}
