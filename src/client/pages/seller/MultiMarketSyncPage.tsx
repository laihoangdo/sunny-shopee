import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router';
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
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatVnd } from '../../lib/format';

const SAMPLE_CSV = `Tên sản phẩm,SKU,Giá bán,Tồn kho,Link ảnh,Mô tả
Gạo Nếp Cái Hoa Vàng Túi 2kg,NEP-2KG,78000,40,https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80,Gạo nếp thơm dẻo đặc sản
Thùng 24 Lon Bia Hà Nội 330ml,BIA-HN-24,265000,25,https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&q=80,Bia Hà Nội chính hãng date mới`;

export function MultiMarketSyncPage() {
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [quota, setQuota] = useState({ used: 0, max: 10, packageTier: 0 });
  const [selectedPlatform, setSelectedPlatform] = useState('SHOPEE');
  const [mode, setMode] = useState<'LINK' | 'CSV'>('LINK');

  const [urlsText, setUrlsText] = useState(
    'https://shopee.vn/gao-st25-dac-san-soc-trang-5kg-i.12345.67890\nhttps://shopee.vn/nuoc-mam-phu-quoc-chinh-hang-500ml-i.12345.99999'
  );
  const [csvText, setCsvText] = useState('');
  const [parsing, setParsing] = useState(false);

  // Staging Preview State
  const [staging, setStaging] = useState<any[]>([]);
  const [categoryId, setCategoryId] = useState(1);
  const [priceAdjustPct, setPriceAdjustPct] = useState(0);
  const [mirrorToR2, setMirrorToR2] = useState(true);
  const [publishing, setPublishing] = useState(false);

  const load = useCallback(async () => {
    const [syncData, home] = await Promise.all([
      apiFetch<any>('/api/seller/sync/platforms'),
      apiFetch<any>('/api/marketplace/home'),
    ]);
    setPlatforms(syncData.platforms || []);
    setQuota(syncData.quota || { used: 0, max: 10, packageTier: 0 });
    setCategories(home.categories || []);
    if (home.categories?.[0]) setCategoryId(home.categories[0].id);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const currentPlat = platforms.find((p) => p.code === selectedPlatform);
  const isLockedPro = currentPlat?.requiresProPlan === 1 && quota.packageTier < 1;
  const isDisabled = currentPlat && currentPlat.isEnabled === 0;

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
      alert(err?.message || 'Lỗi phân tích link');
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
      alert(err?.message || 'Lỗi đọc file CSV');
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
      alert(err?.message || 'Không thể đăng sản phẩm');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#f5f5f5] pb-12 overflow-x-hidden">
      <header className="shopee-gradient text-white px-4 py-3 pt-safe shadow">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Link to="/seller" className="text-white/90 hover:text-white flex items-center gap-1 text-xs font-bold">
              <ArrowLeft className="w-4 h-4" /> Kênh Đại Lý
            </Link>
            <h1 className="font-black text-sm sm:text-lg flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-yellow-200" /> ĐỒNG BỘ ĐA SÀN (SHOPEE • TIKTOK • LAZADA)
            </h1>
          </div>
          <span className="text-xs bg-white/20 px-2.5 py-1 rounded-full font-bold">
            Quota: {quota.used}/{quota.max === -1 ? '∞' : quota.max} SP
          </span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 py-5 space-y-5">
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
                onClick={() => setSelectedPlatform(pl.code)}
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
            <Link to="/seller" className="bg-[#ee4d2d] text-white px-4 py-2 rounded-lg text-xs font-bold">
              Nâng Cấp Gói Ngay →
            </Link>
          </div>
        ) : (
          /* Step 2: Choose Input Method (Link Parser vs CSV Seller Center) */
          <section className="bg-white rounded-xl shadow-xs p-4 sm:p-5 space-y-4">
            <div className="flex gap-2 border-b pb-3">
              <button
                type="button"
                onClick={() => setMode('LINK')}
                className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  mode === 'LINK' ? 'bg-[#ee4d2d] text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                <Link2 className="w-4 h-4" /> 1. Kéo Từ Link Sản Phẩm
              </button>
              <button
                type="button"
                onClick={() => setMode('CSV')}
                className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  mode === 'CSV' ? 'bg-[#ee4d2d] text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" /> 2. Import File CSV Seller Center
              </button>
            </div>

            {mode === 'LINK' ? (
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
            ) : (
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

        {/* Step 3: Staging Preview & Bulk Price Adjustment */}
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
    </div>
  );
}
