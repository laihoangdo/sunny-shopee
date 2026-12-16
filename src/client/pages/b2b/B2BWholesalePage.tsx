import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router';
import { Boxes, ShoppingCart, ArrowLeft, Plus, TrendingUp } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { formatTime, formatVnd } from '../../lib/format';
import { ThemeToggle } from '../../components/ThemeToggle';

export function B2BWholesalePage() {
  const { user } = useAuth();
  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [totalCommission, setTotalCommission] = useState(0);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    supplierName: '',
    name: '',
    unitLabel: 'Thùng',
    minQty: 5,
    wholesalePrice: 120000,
    retailSuggestedPrice: 155000,
    description: '',
  });

  const loadAll = useCallback(async () => {
    const [p, o] = await Promise.all([
      apiFetch<{ products: any[] }>('/api/b2b/products'),
      apiFetch<{ orders: any[]; totalCommission: number }>('/api/b2b/orders'),
    ]);
    setProducts(p.products || []);
    setOrders(o.orders || []);
    setTotalCommission(o.totalCommission || 0);
  }, []);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  const handleOrder = async (wp: any) => {
    const raw = prompt(
      `Nhập số lượng ${wp.unitLabel} cần đặt nhập (Tối thiểu ${wp.minQty} ${wp.unitLabel}):`,
      String(wp.minQty)
    );
    if (!raw) return;
    try {
      await apiFetch('/api/b2b/orders', {
        method: 'POST',
        body: JSON.stringify({ wholesaleProductId: wp.id, quantity: Number(raw) }),
      });
      alert('Đã gửi đơn nhập hàng sỉ thành công!');
      loadAll();
    } catch (err: any) {
      alert(err?.message || 'Lỗi đặt nhập sỉ');
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f5f5] pb-12">
      <header className="bg-gray-900 text-white px-4 py-3 shadow">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={user?.role === 'ADMIN' ? '/admin' : '/seller'}
              className="text-gray-300 hover:text-white flex items-center gap-1 text-xs"
            >
              <ArrowLeft className="w-4 h-4" /> Quay lại
            </Link>
            <h1 className="font-black text-base sm:text-lg text-[#ee4d2d] flex items-center gap-2">
              <Boxes className="w-5 h-5" /> CHỢ SỈ B2B (TỔNG KHO → TẠP HÓA)
            </h1>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <ThemeToggle variant="header" showLabel />
            {user?.role === 'ADMIN' && (
              <>
                <span className="text-xs bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full font-bold flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" /> Hoa hồng B2B: {formatVnd(totalCommission)}
                </span>
                <button
                  onClick={() => setShowAdd((s) => !s)}
                  className="bg-[#ee4d2d] text-white px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Đăng Lô Sỉ
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 py-5 space-y-6">
        {showAdd && user?.role === 'ADMIN' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiFetch('/api/b2b/products', {
                method: 'POST',
                body: JSON.stringify(form),
              });
              setShowAdd(false);
              loadAll();
            }}
            className="bg-white p-4 rounded shadow-xs grid sm:grid-cols-3 gap-3"
          >
            <input
              required
              value={form.supplierName}
              onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
              placeholder="Tên Tổng Kho / NPP"
              className="border rounded px-3 py-2 text-xs"
            />
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Tên lô hàng sỉ"
              className="border rounded px-3 py-2 text-xs sm:col-span-2"
            />
            <input
              type="number"
              required
              value={form.wholesalePrice}
              onChange={(e) => setForm({ ...form, wholesalePrice: Number(e.target.value) })}
              placeholder="Giá sỉ / đơn vị"
              className="border rounded px-3 py-2 text-xs"
            />
            <input
              type="number"
              required
              value={form.retailSuggestedPrice}
              onChange={(e) => setForm({ ...form, retailSuggestedPrice: Number(e.target.value) })}
              placeholder="Giá bán lẻ đề xuất"
              className="border rounded px-3 py-2 text-xs"
            />
            <input
              type="number"
              required
              value={form.minQty}
              onChange={(e) => setForm({ ...form, minQty: Number(e.target.value) })}
              placeholder="SL nhập tối thiểu"
              className="border rounded px-3 py-2 text-xs"
            />
            <button className="bg-[#ee4d2d] text-white font-bold py-2 rounded text-xs cursor-pointer sm:col-span-3">
              Lưu Lô Hàng Sỉ B2B
            </button>
          </form>
        )}

        {/* Wholesale Catalog */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {products.map((wp) => {
            const margin = wp.retailSuggestedPrice - wp.wholesalePrice;
            return (
              <div key={wp.id} className="bg-white rounded shadow-xs overflow-hidden flex flex-col border">
                <img
                  src={wp.imageUrl}
                  alt={wp.name}
                  className="h-40 w-full object-cover bg-gray-100"
                />
                <div className="p-3 flex-1 flex flex-col justify-between space-y-2">
                  <div>
                    <div className="text-[11px] font-semibold text-blue-700">{wp.supplierName}</div>
                    <h3 className="font-bold text-sm text-gray-900 line-clamp-2 mt-0.5">
                      {wp.name}
                    </h3>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-lg font-black text-[#ee4d2d]">
                        {formatVnd(wp.wholesalePrice)}
                      </span>
                      <span className="text-[11px] text-gray-500">/ {wp.unitLabel}</span>
                    </div>
                    <div className="text-[11px] text-emerald-700 font-semibold">
                      Lãi dự kiến: +{formatVnd(margin)}/{wp.unitLabel} • Tối thiểu {wp.minQty}{' '}
                      {wp.unitLabel}
                    </div>
                  </div>
                  {user?.role === 'VENDOR' && (
                    <button
                      onClick={() => handleOrder(wp)}
                      className="w-full bg-[#ee4d2d] hover:bg-[#d73211] text-white py-2 rounded text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" /> Đặt Nhập Sỉ Ngay
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {/* Wholesale Orders */}
        <section className="bg-white rounded shadow-xs p-4">
          <h2 className="font-bold text-sm mb-3">Đơn Nhập Hàng Sỉ B2B</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="p-2.5">Mã đơn</th>
                  <th className="p-2.5">Đại lý nhập</th>
                  <th className="p-2.5">Lô hàng</th>
                  <th className="p-2.5">SL × Giá</th>
                  <th className="p-2.5">Tổng tiền</th>
                  <th className="p-2.5">Hoa hồng Sàn</th>
                  <th className="p-2.5">Trạng thái</th>
                  {user?.role === 'ADMIN' && <th className="p-2.5 text-right">Xử lý</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="p-2.5 font-mono font-bold">{o.orderCode}</td>
                    <td className="p-2.5 font-semibold">{o.shopName}</td>
                    <td className="p-2.5">{o.productName}</td>
                    <td className="p-2.5">
                      {o.quantity} × {formatVnd(o.unitPrice)}
                    </td>
                    <td className="p-2.5 font-bold text-[#ee4d2d]">{formatVnd(o.totalAmount)}</td>
                    <td className="p-2.5 font-bold text-emerald-700">
                      {formatVnd(o.commissionAmount)}
                    </td>
                    <td className="p-2.5 font-bold">
                      {o.status}
                      <div className="text-[10px] font-normal text-gray-400">
                        {formatTime(o.createdAt)}
                      </div>
                    </td>
                    {user?.role === 'ADMIN' && (
                      <td className="p-2.5 text-right space-x-1">
                        {o.status === 'PENDING' && (
                          <button
                            onClick={async () => {
                              await apiFetch(`/api/b2b/orders/${o.id}/status`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'CONFIRMED' }),
                              });
                              loadAll();
                            }}
                            className="bg-blue-600 text-white px-2 py-1 rounded text-[11px] font-bold cursor-pointer"
                          >
                            Xác nhận
                          </button>
                        )}
                        {o.status === 'CONFIRMED' && (
                          <button
                            onClick={async () => {
                              await apiFetch(`/api/b2b/orders/${o.id}/status`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'DELIVERED' }),
                              });
                              loadAll();
                            }}
                            className="bg-emerald-600 text-white px-2 py-1 rounded text-[11px] font-bold cursor-pointer"
                          >
                            Đã giao sỉ
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
