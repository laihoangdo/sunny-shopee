import React, { useEffect, useState, useCallback } from 'react';
import { Megaphone, Search, BookOpen, Users, QrCode, CheckCircle2, Trash2, Plus } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatTime, formatVnd } from '../../lib/format';
import { ResponsiveDataList } from '../../components/ResponsiveDataList';

export function SellerMarketingV2Panel({
  broadcastCredits,
  onRefresh,
}: {
  broadcastCredits: number;
  onRefresh: () => void;
}) {
  const [bForm, setBForm] = useState({
    title: '',
    body: '',
    scope: 'WARD' as 'WARD' | 'DISTRICT',
    linkUrl: '',
  });
  const [kwData, setKwData] = useState<{ walletBalance: number; bids: any[] }>({
    walletBalance: 0,
    bids: [],
  });
  const [kwForm, setKwForm] = useState({ keyword: 'gạo', bidAmount: 30000, days: 7 });

  const loadKw = useCallback(async () => {
    const res = await apiFetch<any>('/api/seller/keyword-bids').catch(() => ({
      walletBalance: 0,
      bids: [],
    }));
    setKwData(res);
  }, []);

  useEffect(() => {
    loadKw();
  }, [loadKw]);

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<any>('/api/seller/broadcast', {
        method: 'POST',
        body: JSON.stringify(bForm),
      });
      alert(`Đã bắn thông báo đẩy tới ${res.sentCount} người dùng trong khu vực!`);
      setBForm({ title: '', body: '', scope: 'WARD', linkUrl: '' });
      onRefresh();
    } catch (err: any) {
      alert(err?.message || 'Lỗi gửi thông báo đẩy');
    }
  };

  const placeBid = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/seller/keyword-bids', {
        method: 'POST',
        body: JSON.stringify(kwForm),
      });
      alert(`Đã đặt thầu từ khóa "${kwForm.keyword}" thành công!`);
      loadKw();
    } catch (err: any) {
      alert(err?.message || 'Không thể đặt giá thầu');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Marketing V2: Thông Báo Đẩy Toàn Xã & Đấu Giá Từ Khóa</h1>

      {/* Local Broadcast */}
      <form onSubmit={sendBroadcast} className="bg-white rounded shadow-xs p-5 space-y-3 border-t-4 border-[#ee4d2d]">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm flex items-center gap-1.5 text-[#ee4d2d]">
            <Megaphone className="w-4 h-4" /> Gửi Thông Báo Đẩy Toàn Xã (Local Broadcast)
          </h2>
          <span className="bg-orange-100 text-[#ee4d2d] text-xs font-bold px-2.5 py-0.5 rounded-full">
            Còn {broadcastCredits} lượt gửi
          </span>
        </div>
        <div className="grid sm:grid-cols-3 gap-2">
          <input
            required
            value={bForm.title}
            onChange={(e) => setBForm({ ...bForm, title: e.target.value })}
            placeholder="Tiêu đề thông báo (VD: Xả kho gạo mới gặt!)"
            className="border rounded px-3 py-2 text-xs sm:col-span-2"
          />
          <select
            value={bForm.scope}
            onChange={(e) => setBForm({ ...bForm, scope: e.target.value as any })}
            className="border rounded px-3 py-2 text-xs font-semibold"
          >
            <option value="WARD">Toàn bộ người dùng trong Xã</option>
            <option value="DISTRICT">Toàn bộ người dùng trong Huyện</option>
          </select>
        </div>
        <textarea
          required
          rows={2}
          value={bForm.body}
          onChange={(e) => setBForm({ ...bForm, body: e.target.value })}
          placeholder="Nội dung khuyến mãi hấp dẫn..."
          className="w-full border rounded px-3 py-2 text-xs"
        />
        <button className="bg-[#ee4d2d] text-white px-5 py-2 rounded text-xs font-bold cursor-pointer">
          Bắn Thông Báo Ngay (Tốn 1 lượt)
        </button>
      </form>

      {/* Local Keyword Ads */}
      <div className="bg-white rounded shadow-xs p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-sm flex items-center gap-1.5 text-indigo-700">
            <Search className="w-4 h-4" /> Đấu Giá Từ Khóa Địa Phương (Top 1–2 "Được tài trợ")
          </h2>
          <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1 rounded-full">
            Ví Quảng Cáo: {formatVnd(kwData.walletBalance)}
          </span>
        </div>
        <form onSubmit={placeBid} className="grid sm:grid-cols-4 gap-2">
          <input
            required
            value={kwForm.keyword}
            onChange={(e) => setKwForm({ ...kwForm, keyword: e.target.value })}
            placeholder="Từ khóa (VD: gạo, bia, sữa)"
            className="border rounded px-3 py-2 text-xs"
          />
          <input
            type="number"
            min={10000}
            step={5000}
            value={kwForm.bidAmount}
            onChange={(e) => setKwForm({ ...kwForm, bidAmount: Number(e.target.value) })}
            placeholder="Giá thầu (VNĐ)"
            className="border rounded px-3 py-2 text-xs"
          />
          <select
            value={kwForm.days}
            onChange={(e) => setKwForm({ ...kwForm, days: Number(e.target.value) })}
            className="border rounded px-3 py-2 text-xs"
          >
            <option value={7}>Hiển thị 7 ngày</option>
            <option value={30}>Hiển thị 30 ngày</option>
          </select>
          <button className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded text-xs py-2 cursor-pointer">
            Đặt Giá Thầu
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="p-2">Từ khóa</th>
                <th className="p-2">Đại lý thắng thầu</th>
                <th className="p-2">Xã</th>
                <th className="p-2">Giá thầu</th>
                <th className="p-2">Hết hạn</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {kwData.bids.map((b) => (
                <tr key={b.id}>
                  <td className="p-2 font-bold text-[#ee4d2d]">"{b.keyword}"</td>
                  <td className="p-2 font-semibold">{b.shopName}</td>
                  <td className="p-2">{b.wardName}</td>
                  <td className="p-2 font-bold text-indigo-700">{formatVnd(b.bidAmount)}</td>
                  <td className="p-2 text-gray-500">{formatTime(b.expiresAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SellerCreditBookPanel() {
  const [data, setData] = useState<{ debts: any[]; creditCustomers: any[]; localBuyers: any[] }>({
    debts: [],
    creditCustomers: [],
    localBuyers: [],
  });
  const [selectedBuyer, setSelectedBuyer] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<any>('/api/seller/debts');
    setData(res);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const enableCredit = async () => {
    if (!selectedBuyer) return;
    await apiFetch('/api/seller/credit-customers', {
      method: 'POST',
      body: JSON.stringify({ customerId: Number(selectedBuyer), isEnabled: true }),
    });
    alert('Đã bật quyền Ghi Sổ Nợ cho khách quen này!');
    load();
  };

  const remindVietQr = async (customerId: number) => {
    try {
      const res = await apiFetch<any>('/api/seller/debts/remind', {
        method: 'POST',
        body: JSON.stringify({ customerId }),
      });
      alert(`Đã gửi mã VietQR nhắc nợ (${formatVnd(res.totalDebt)}) qua Chat cho khách!`);
    } catch (err: any) {
      alert(err?.message || 'Lỗi gửi nhắc nợ');
    }
  };

  const totalUnpaid = data.debts
    .filter((d) => d.status === 'UNPAID')
    .reduce((s, d) => s + d.amount, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#ee4d2d]" /> Sổ Ghi Nợ Khách Quen Trong Xã
        </h1>
        <span className="bg-red-100 text-red-700 text-xs font-black px-3 py-1 rounded-full">
          Tổng nợ chưa thu: {formatVnd(totalUnpaid)}
        </span>
      </div>

      {/* Approve trusted customer */}
      <div className="bg-white p-4 rounded shadow-xs flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold">Bật quyền ghi nợ cho khách quen:</span>
        <select
          value={selectedBuyer}
          onChange={(e) => setSelectedBuyer(e.target.value)}
          className="border rounded px-3 py-1.5 text-xs flex-1 min-w-[200px]"
        >
          <option value="">-- Chọn khách hàng --</option>
          {data.localBuyers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.fullName} ({u.email})
            </option>
          ))}
        </select>
        <button
          onClick={enableCredit}
          className="bg-[#ee4d2d] text-white px-4 py-1.5 rounded text-xs font-bold cursor-pointer"
        >
          Cho phép ghi nợ
        </button>
      </div>

      {/* Debt Records List (Desktop Table <-> Mobile Action Cards) */}
      <ResponsiveDataList
        items={data.debts}
        emptyText="Chưa có khoản ghi nợ nào."
        columns={[
          {
            key: 'cust',
            header: 'Khách hàng',
            render: (d: any) => (
              <div>
                <div className="font-bold">{d.customerName}</div>
                <div className="text-gray-500">{d.customerPhone || d.customerEmail}</div>
              </div>
            ),
          },
          { key: 'amt', header: 'Số tiền nợ', render: (d: any) => <span className="font-black text-[#ee4d2d]">{formatVnd(d.amount)}</span> },
          { key: 'note', header: 'Ghi chú', render: (d: any) => <span className="text-gray-600">{d.note}</span> },
          {
            key: 'st',
            header: 'Trạng thái',
            render: (d: any) => (
              <span
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  d.status === 'PAID' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                }`}
              >
                {d.status === 'PAID' ? 'Đã trả' : 'Chưa trả'}
              </span>
            ),
          },
          {
            key: 'act',
            header: 'Thao tác',
            className: 'text-right space-x-1.5',
            render: (d: any) =>
              d.status === 'UNPAID' ? (
                <>
                  <button
                    onClick={() => remindVietQr(d.customerId)}
                    className="bg-amber-500 text-white px-2.5 py-1 rounded text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" /> Nhắc nợ VietQR
                  </button>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/seller/debts/${d.id}/paid`, { method: 'PATCH' });
                      load();
                    }}
                    className="bg-emerald-600 text-white px-2.5 py-1 rounded text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Đã trả
                  </button>
                </>
              ) : null,
          },
        ]}
        renderMobileCard={(d: any) => (
          <div className="bg-white rounded-xl p-3.5 shadow-xs border border-gray-100 space-y-2">
            <div className="flex justify-between items-start gap-2">
              <div>
                <div className="font-bold text-sm text-gray-900">{d.customerName}</div>
                <div className="text-xs text-gray-500">{d.customerPhone || d.customerEmail}</div>
              </div>
              <span
                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  d.status === 'PAID' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                }`}
              >
                {d.status === 'PAID' ? 'Đã trả' : 'Chưa trả'}
              </span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-600 truncate max-w-[60%]">{d.note}</span>
              <span className="font-black text-base text-[#ee4d2d]">{formatVnd(d.amount)}</span>
            </div>
            {d.status === 'UNPAID' && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t">
                <button
                  onClick={() => remindVietQr(d.customerId)}
                  className="min-h-[42px] bg-amber-500 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" /> Nhắc nợ QR
                </button>
                <button
                  onClick={async () => {
                    await apiFetch(`/api/seller/debts/${d.id}/paid`, { method: 'PATCH' });
                    load();
                  }}
                  className="min-h-[42px] bg-emerald-600 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Đã trả nợ
                </button>
              </div>
            )}
          </div>
        )}
      />
    </div>
  );
}

export function SellerStaffsPanel() {
  const [staffs, setStaffs] = useState<any[]>([]);
  const [maxStaff, setMaxStaff] = useState(0);
  const [planName, setPlanName] = useState('Gói Cơ bản');
  const [form, setForm] = useState({ fullName: '', email: '', password: '', phone: '' });

  const load = useCallback(async () => {
    const res = await apiFetch<{ staffs: any[]; maxStaff?: number; planName?: string }>(
      '/api/seller/staffs'
    ).catch(() => ({ staffs: [], maxStaff: 0, planName: 'Gói Cơ bản' }));
    setStaffs(res.staffs || []);
    setMaxStaff(res.maxStaff ?? 0);
    setPlanName(res.planName || 'Gói Cơ bản');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const createStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/seller/staffs', {
        method: 'POST',
        body: JSON.stringify({ ...form, permissions: ['ORDER', 'CHAT'] }),
      });
      setForm({ fullName: '', email: '', password: '', phone: '' });
      alert('Đã tạo tài khoản Nhân viên chốt đơn & chat!');
      load();
    } catch (err: any) {
      alert(err?.message || 'Không thể tạo nhân viên');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <Users className="w-5 h-5 text-[#ee4d2d]" /> Tài Khoản Nhân Viên / Thu Ngân Phụ ({staffs.length}/{maxStaff})
        </h1>
        <span className="text-xs font-bold bg-orange-100 text-[#ee4d2d] px-2.5 py-1 rounded-full">
          {planName}: tối đa {maxStaff} nhân viên (Free: 0 • Pro: 2 • VIP: 5)
        </span>
      </div>
      <p className="text-xs text-gray-600">
        Nhân viên chỉ được chốt đơn hàng và chat với khách, không xem được báo cáo doanh thu tổng của Shop.
      </p>

      <form onSubmit={createStaff} className="bg-white p-4 rounded shadow-xs grid sm:grid-cols-5 gap-2">
        <input
          required
          value={form.fullName}
          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          placeholder="Họ tên nhân viên"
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
          type="password"
          required
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          placeholder="Mật khẩu"
          className="border rounded px-3 py-2 text-xs"
        />
        <input
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          placeholder="SĐT"
          className="border rounded px-3 py-2 text-xs"
        />
        <button className="bg-[#ee4d2d] text-white font-bold rounded text-xs py-2 flex items-center justify-center gap-1 cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Thêm NV
        </button>
      </form>

      <div className="bg-white rounded shadow-xs divide-y">
        {staffs.map((st) => (
          <div key={st.id} className="p-3.5 flex items-center justify-between text-xs">
            <div>
              <div className="font-bold text-gray-900">{st.fullName}</div>
              <div className="text-gray-500">
                {st.email} • Quyền: {(st.permissions || []).join(', ')}
              </div>
            </div>
            <button
              onClick={async () => {
                await apiFetch(`/api/seller/staffs/${st.id}`, { method: 'DELETE' });
                load();
              }}
              className="text-red-600 p-1 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
