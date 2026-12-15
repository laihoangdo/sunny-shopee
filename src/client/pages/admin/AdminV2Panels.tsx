import React, { useEffect, useState, useCallback } from 'react';
import { Bike, Newspaper, Webhook, CheckCircle2, EyeOff, Eye } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatTime } from '../../lib/format';

export function AdminWebhookCard({
  pendingTx,
  onSuccess,
}: {
  pendingTx?: { id: number; shopId: number; amount: number; transferContent: string };
  onSuccess: () => void;
}) {
  const [testing, setTesting] = useState(false);

  const simulateSePayWebhook = async () => {
    if (!pendingTx) return alert('Hiện không có giao dịch PENDING nào để test Webhook.');
    setTesting(true);
    try {
      const res = await fetch('/api/webhooks/payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Apikey choxa-sepay-webhook-secret-2026',
        },
        body: JSON.stringify({
          content: pendingTx.transferContent,
          transferAmount: pendingTx.amount,
        }),
      });
      const data: any = await res.json();
      if (!res.ok) throw new Error(data.error || 'Webhook thất bại');
      alert(`Webhook SePay tự động duyệt thành công giao dịch ${pendingTx.transferContent}!`);
      onSuccess();
    } catch (err: any) {
      alert(err?.message);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="bg-white rounded shadow-xs p-4 border-l-4 border-indigo-600 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-sm text-indigo-900 flex items-center gap-1.5">
          <Webhook className="w-4 h-4 text-indigo-600" /> Tự Động Duyệt VietQR Qua Webhook (SePay / Casso)
        </div>
        {pendingTx && (
          <button
            onClick={simulateSePayWebhook}
            disabled={testing}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
          >
            {testing ? 'Đang bắn Webhook...' : `Test Webhook duyệt ${pendingTx.transferContent}`}
          </button>
        )}
      </div>
      <div className="text-xs text-gray-600 font-mono bg-gray-50 p-2 rounded">
        POST /api/webhooks/payment • Header: Authorization: Apikey &lt;PAYMENT_WEBHOOK_SECRET&gt;
      </div>
    </div>
  );
}

export function AdminDriversPanel() {
  const [drivers, setDrivers] = useState<any[]>([]);

  const load = useCallback(async () => {
    const res = await apiFetch<{ drivers: any[] }>('/api/admin/drivers');
    setDrivers(res.drivers || []);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold flex items-center gap-2">
        <Bike className="w-5 h-5 text-[#ee4d2d]" /> Quản Lý Shipper / Xe Ôm Xã
      </h1>
      <div className="bg-white rounded shadow-xs divide-y">
        {drivers.map((d) => (
          <div key={d.id} className="p-4 flex items-center justify-between text-xs">
            <div>
              <div className="font-bold text-gray-900">{d.fullName}</div>
              <div className="text-gray-500">
                {d.email} • {d.phone} • Trạng thái: <strong>{d.driverStatus}</strong>
              </div>
            </div>
            {d.driverStatus !== 'APPROVED' && (
              <button
                onClick={async () => {
                  await apiFetch(`/api/admin/drivers/${d.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ driverStatus: 'APPROVED' }),
                  });
                  load();
                }}
                className="bg-emerald-600 text-white px-3 py-1.5 rounded font-bold flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Duyệt Shipper
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminCommunityPanel() {
  const [posts, setPosts] = useState<any[]>([]);

  const load = useCallback(async () => {
    const res = await apiFetch<{ posts: any[] }>('/api/admin/community');
    setPosts(res.posts || []);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold flex items-center gap-2">
        <Newspaper className="w-5 h-5 text-[#ee4d2d]" /> Kiểm Duyệt Bài Đăng Chợ Quê / Rao Vặt Xã
      </h1>
      <div className="bg-white rounded shadow-xs divide-y">
        {posts.map((p) => (
          <div key={p.id} className="p-4 flex items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-gray-900">{p.title}</div>
              <div className="text-gray-500">
                {p.authorName} ({p.wardName}) • {formatTime(p.createdAt)} • Trạng thái:{' '}
                <strong>{p.status}</strong>
              </div>
            </div>
            <button
              onClick={async () => {
                const next = p.status === 'APPROVED' ? 'HIDDEN' : 'APPROVED';
                await apiFetch(`/api/admin/community/${p.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ status: next }),
                });
                load();
              }}
              className={`px-3 py-1.5 rounded font-bold flex items-center gap-1 cursor-pointer ${
                p.status === 'APPROVED'
                  ? 'bg-red-100 text-red-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {p.status === 'APPROVED' ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" /> Ẩn bài
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" /> Hiện bài
                </>
              )}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
