import React, { useEffect, useState, useCallback } from 'react';
import { Users, CheckCircle2, Plus, Percent } from 'lucide-react';
import { useLocationArea } from '../../context/LocationContext';
import { apiFetch } from '../../lib/api';
import { formatTime, formatVnd } from '../../lib/format';
import { ResponsiveDataList } from '../../components/ResponsiveDataList';

export function AdminPartnersPanel() {
  const { provinces, districts, wards } = useLocationArea();
  const [partners, setPartners] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    provinceId: 1,
    districtId: 1,
    wardId: 0,
    commissionRate: 0.4,
    bankInfo: '',
  });

  const load = useCallback(async () => {
    const res = await apiFetch<any>('/api/admin/partners');
    setPartners(res.partners || []);
    setPayouts(res.payouts || []);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/partners', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          wardId: form.wardId || null,
        }),
      });
      alert('Đã cấp quyền Trưởng Trạm Vùng (Mật khẩu mặc định: 123456)!');
      setForm({ ...form, fullName: '', email: '', phone: '', bankInfo: '' });
      load();
    } catch (err: any) {
      alert(err?.message || 'Lỗi tạo Trưởng Trạm');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold flex items-center gap-2">
        <Users className="w-5 h-5 text-[#ee4d2d]" /> Quản Lý Trưởng Trạm Vùng (Nhượng Quyền SUB_ADMIN)
      </h1>

      {/* Create Partner Form */}
      <form onSubmit={handleCreate} className="bg-white p-4 rounded shadow-xs space-y-3">
        <div className="font-bold text-sm">Cấp Quyền Trưởng Trạm Mới</div>
        <div className="grid sm:grid-cols-4 gap-2">
          <input
            required
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            placeholder="Họ tên Trưởng Trạm"
            className="border rounded px-3 py-2 text-xs"
          />
          <input
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="Email đăng nhập"
            className="border rounded px-3 py-2 text-xs"
          />
          <input
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="Số điện thoại"
            className="border rounded px-3 py-2 text-xs"
          />
          <input
            type="number"
            step="0.05"
            min="0.1"
            max="0.7"
            value={form.commissionRate}
            onChange={(e) => setForm({ ...form, commissionRate: Number(e.target.value) })}
            placeholder="Tỷ lệ chia (VD: 0.4 = 40%)"
            className="border rounded px-3 py-2 text-xs"
          />
        </div>
        <div className="grid sm:grid-cols-4 gap-2">
          <select
            value={form.provinceId}
            onChange={(e) => setForm({ ...form, provinceId: Number(e.target.value) })}
            className="border rounded px-2 py-2 text-xs"
          >
            {provinces.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            value={form.districtId}
            onChange={(e) => setForm({ ...form, districtId: Number(e.target.value) })}
            className="border rounded px-2 py-2 text-xs"
          >
            {districts
              .filter((d) => d.provinceId === form.provinceId)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
          <select
            value={form.wardId}
            onChange={(e) => setForm({ ...form, wardId: Number(e.target.value) })}
            className="border rounded px-2 py-2 text-xs"
          >
            <option value={0}>-- Toàn Huyện --</option>
            {wards
              .filter((w) => w.districtId === form.districtId)
              .map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
          </select>
          <button className="bg-[#ee4d2d] text-white font-bold rounded text-xs py-2 flex items-center justify-center gap-1 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Cấp Quyền
          </button>
        </div>
      </form>

      {/* Partners List (Desktop Table <-> Mobile Action Cards) */}
      <ResponsiveDataList
        items={partners}
        emptyText="Chưa có Trưởng Trạm nào."
        columns={[
          {
            key: 'user',
            header: 'Trưởng Trạm',
            render: (p: any) => (
              <div>
                <div className="font-bold">{p.userName}</div>
                <div className="text-gray-500">{p.userEmail}</div>
              </div>
            ),
          },
          { key: 'region', header: 'Vùng Phụ Trách', render: (p: any) => <span className="font-semibold">{p.regionLabel}</span> },
          {
            key: 'rate',
            header: '% Hoa Hồng',
            render: (p: any) => <span className="font-black text-[#ee4d2d]">{Math.round(p.commissionRate * 100)}%</span>,
          },
          {
            key: 'wallet',
            header: 'Ví Hoa Hồng',
            render: (p: any) => <span className="font-bold text-emerald-700">{formatVnd(p.walletBalance)}</span>,
          },
          {
            key: 'act',
            header: 'Điều chỉnh %',
            className: 'text-right',
            render: (p: any) => (
              <button
                onClick={async () => {
                  const raw = prompt('Nhập tỷ lệ hoa hồng mới (VD: 45 cho 45%):', String(Math.round(p.commissionRate * 100)));
                  if (!raw) return;
                  await apiFetch(`/api/admin/partners/${p.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ commissionRate: Number(raw) / 100 }),
                  });
                  load();
                }}
                className="border border-gray-300 px-2.5 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Percent className="w-3 h-3" /> Sửa %
              </button>
            ),
          },
        ]}
        renderMobileCard={(p: any) => (
          <div className="bg-white rounded-lg p-3.5 shadow-xs border border-gray-100 space-y-2">
            <div className="flex justify-between items-start gap-2">
              <div>
                <div className="font-bold text-sm">{p.userName}</div>
                <div className="text-xs text-gray-500">{p.regionLabel}</div>
              </div>
              <span className="bg-orange-100 text-[#ee4d2d] font-black text-xs px-2 py-0.5 rounded">
                {Math.round(p.commissionRate * 100)}%
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t text-xs">
              <span>
                Ví: <strong className="text-emerald-700">{formatVnd(p.walletBalance)}</strong>
              </span>
              <button
                onClick={async () => {
                  const raw = prompt('Nhập tỷ lệ hoa hồng mới (VD: 45 cho 45%):', String(Math.round(p.commissionRate * 100)));
                  if (!raw) return;
                  await apiFetch(`/api/admin/partners/${p.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ commissionRate: Number(raw) / 100 }),
                  });
                  load();
                }}
                className="min-h-[38px] border border-gray-300 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Percent className="w-3.5 h-3.5" /> Sửa %
              </button>
            </div>
          </div>
        )}
      />

      {/* Payout Requests */}
      <div className="bg-white rounded shadow-xs p-4 space-y-3">
        <h2 className="font-bold text-sm">Lệnh Rút Tiền Hoa Hồng Chờ Duyệt</h2>
        {payouts.length === 0 ? (
          <div className="text-xs text-gray-400">Chưa có yêu cầu rút tiền nào.</div>
        ) : (
          payouts.map((po) => (
            <div key={po.id} className="border rounded p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold">
                  {po.partnerName} — <span className="text-[#ee4d2d]">{formatVnd(po.amount)}</span>
                </div>
                <div className="text-gray-500">
                  TK nhận: {po.bankInfo} • {formatTime(po.createdAt)} • Trạng thái:{' '}
                  <strong>{po.status}</strong>
                </div>
              </div>
              {po.status === 'REQUESTED' && (
                <button
                  onClick={async () => {
                    await apiFetch(`/api/admin/payouts/${po.id}/approve`, { method: 'POST' });
                    alert('Đã xác nhận chuyển khoản hoa hồng cho Trưởng Trạm!');
                    load();
                  }}
                  className="bg-emerald-600 text-white px-3 py-1.5 rounded font-bold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Đã Chuyển Khoản
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
