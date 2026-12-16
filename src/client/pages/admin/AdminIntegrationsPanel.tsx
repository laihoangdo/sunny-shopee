import React, { useEffect, useState, useCallback } from 'react';
import { RefreshCw, Crown, CheckCircle2, XCircle, Plug } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatTime } from '../../lib/format';
import { ResponsiveDataList } from '../../components/ResponsiveDataList';

export function AdminIntegrationsPanel() {
  const [platforms, setPlatforms] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);

  const load = useCallback(async () => {
    const res = await apiFetch<{ platforms: any[]; logs: any[] }>('/api/admin/platforms');
    setPlatforms(res.platforms || []);
    setLogs(res.logs || []);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Plug className="w-5 h-5 text-[#ee4d2d]" /> Kết Nối Sàn TMĐT (Multi-Market Sync)
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Bật/Tắt tức thì từng nền tảng và cấu hình bắt buộc Gói Pro để tăng doanh thu nâng cấp gói.
          </p>
        </div>
        <button
          onClick={load}
          className="min-h-[40px] border bg-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Làm mới
        </button>
      </div>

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
                  <option value="LINK_PARSER">Link Parser + CSV</option>
                  <option value="CSV_IMPORT">CSV Seller Center</option>
                  <option value="OFFICIAL_API">Official Open API</option>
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
