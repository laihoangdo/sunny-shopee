import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  LayoutDashboard,
  Crown,
  Store,
  Layers,
  Tag,
  MapPin,
  AlertTriangle,
  MessageCircle,
  Check,
  X,
  Lock,
  Unlock,
  LogOut,
  Plus,
  Bike,
  Newspaper,
  Boxes,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLocationArea } from '../../context/LocationContext';
import { useChat } from '../../context/ChatContext';
import { useRealtimeNotifications } from '../../context/NotificationContext';
import { apiFetch } from '../../lib/api';
import { formatTime, formatVnd } from '../../lib/format';
import { AdminCommunityPanel, AdminDriversPanel, AdminWebhookCard } from './AdminV2Panels';
import { AdminPartnersPanel } from './AdminPartnersPanel';
import { AdminIntegrationsPanel } from './AdminIntegrationsPanel';
import { ResponsiveShell } from '../../components/ResponsiveShell';
import { ResponsiveDataList } from '../../components/ResponsiveDataList';

type AdminTab =
  | 'dashboard'
  | 'monetization'
  | 'integrations'
  | 'partners'
  | 'shops'
  | 'drivers'
  | 'community'
  | 'catalog'
  | 'vouchers'
  | 'locations'
  | 'disputes';

export function AdminPortalPage() {
  const { user, logout } = useAuth();
  const { provinces, districts, wards, refreshLocations } = useLocationArea();
  const { openChatWithAdmin, openChat } = useChat();
  const { unreadChatCount } = useRealtimeNotifications();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [dash, setDash] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [shops, setShops] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [banners, setBanners] = useState<any[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);

  // Forms
  const [catName, setCatName] = useState('');
  const [voucherForm, setVoucherForm] = useState({
    code: '',
    title: '',
    discountType: 'FIXED' as 'FIXED' | 'PERCENT',
    discountValue: 15000,
    minOrderValue: 150000,
  });
  const [locForm, setLocForm] = useState({
    level: 'ward' as 'province' | 'district' | 'ward',
    parentId: 1,
    code: '',
    name: '',
  });
  const [newPlan, setNewPlan] = useState({
    code: '',
    name: '',
    description: '',
    priceMonthly: 299000,
    maxProducts: 200,
    boostCreditsIncluded: 15,
    tierLevel: 1,
    badgeText: 'Đại lý VIP',
  });

  const loadAll = useCallback(async () => {
    const [d, pl, tx, sh, cat, bn, vc, dp] = await Promise.all([
      apiFetch<any>('/api/admin/dashboard'),
      apiFetch<any>('/api/admin/plans'),
      apiFetch<any>('/api/admin/transactions'),
      apiFetch<any>('/api/admin/shops'),
      apiFetch<any>('/api/admin/categories'),
      apiFetch<any>('/api/admin/banners'),
      apiFetch<any>('/api/admin/vouchers'),
      apiFetch<any>('/api/admin/disputes'),
    ]);
    setDash(d.stats);
    setPlans(pl.plans || []);
    setTransactions(tx.transactions || []);
    setShops(sh.shops || []);
    setCategories(cat.categories || []);
    setBanners(bn.banners || []);
    setVouchers(vc.vouchers || []);
    setDisputes(dp.disputes || []);
  }, []);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  const approveTx = async (id: number) => {
    await apiFetch(`/api/admin/transactions/${id}/approve`, { method: 'POST' });
    alert('Đã duyệt giao dịch VietQR & tự động cộng gói/lượt Đẩy Top cho Đại lý!');
    loadAll();
  };

  const rejectTx = async (id: number) => {
    await apiFetch(`/api/admin/transactions/${id}/reject`, { method: 'POST' });
    loadAll();
  };

  const updateKyc = async (shopId: number, kycStatus: 'APPROVED' | 'LOCKED' | 'REJECTED') => {
    await apiFetch(`/api/admin/shops/${shopId}/kyc`, {
      method: 'PATCH',
      body: JSON.stringify({ kycStatus }),
    });
    loadAll();
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (locForm.level === 'province') {
      await apiFetch('/api/admin/locations/provinces', {
        method: 'POST',
        body: JSON.stringify({ code: locForm.code, name: locForm.name }),
      });
    } else if (locForm.level === 'district') {
      await apiFetch('/api/admin/locations/districts', {
        method: 'POST',
        body: JSON.stringify({ provinceId: locForm.parentId, code: locForm.code, name: locForm.name }),
      });
    } else {
      await apiFetch('/api/admin/locations/wards', {
        method: 'POST',
        body: JSON.stringify({ districtId: locForm.parentId, code: locForm.code, name: locForm.name }),
      });
    }
    setLocForm({ ...locForm, code: '', name: '' });
    await refreshLocations();
    alert('Đã thêm địa giới hành chính mới!');
  };

  const adminNavItems = [
    { id: 'dashboard', label: 'Doanh thu Sàn & GMV', icon: LayoutDashboard },
    { id: 'monetization', label: 'Gói Cước & Duyệt VietQR', icon: Crown },
    { id: 'integrations', label: 'Kết nối Shopee / TikTok', icon: Layers },
    { id: 'partners', label: 'Trưởng Trạm Vùng (40%)', icon: MapPin },
    { id: 'shops', label: 'Quản lý Đại lý (KYC)', icon: Store },
    { id: 'drivers', label: 'Shipper / Xe ôm Xã', icon: Bike },
    { id: 'community', label: 'Kiểm duyệt Chợ Quê', icon: Newspaper },
    { id: 'catalog', label: 'Danh mục & Banner', icon: Layers },
    { id: 'vouchers', label: 'Voucher Trợ Giá Sàn', icon: Tag },
    { id: 'locations', label: 'Địa giới 3 Cấp', icon: MapPin },
    { id: 'disputes', label: 'Khiếu nại Đơn hàng', icon: AlertTriangle },
  ];

  return (
    <ResponsiveShell
      title="CHỢ XÃ ADMIN"
      subtitle={user?.fullName}
      badge="SAAS"
      theme="dark"
      navItems={adminNavItems}
      activeId={tab}
      onSelectNav={(id) => setTab(id as AdminTab)}
      extraLinks={
        <Link
          to="/b2b-wholesale"
          className="w-full min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
        >
          <Boxes className="w-4 h-4" /> Quản Lý Chợ Sỉ B2B →
        </Link>
      }
      sidebarFooter={
        <div className="space-y-2">
          <button
            onClick={openChat}
            className="w-full min-h-[42px] bg-amber-500 hover:bg-amber-600 text-gray-950 font-bold py-2 rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer relative"
          >
            <MessageCircle className="w-4 h-4" /> Chat Chốt Sale Đại Lý
            {unreadChatCount > 0 && (
              <span className="bg-red-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full animate-pulse">
                {unreadChatCount}
              </span>
            )}
          </button>
          <div className="flex justify-between text-xs pt-1">
            <Link to="/" className="text-gray-400 hover:text-white">
              ← Xem Sàn
            </Link>
            <button
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="text-red-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Thoát
            </button>
          </div>
        </div>
      }
      mobileQuickActions={[
        {
          id: 'dash',
          label: 'Doanh thu',
          icon: LayoutDashboard,
          active: tab === 'dashboard',
          onClick: () => setTab('dashboard'),
        },
        {
          id: 'tx',
          label: 'Duyệt QR',
          icon: Crown,
          active: tab === 'monetization',
          onClick: () => setTab('monetization'),
        },
        {
          id: 'partners',
          label: 'Trưởng Trạm',
          icon: MapPin,
          active: tab === 'partners',
          onClick: () => setTab('partners'),
        },
        {
          id: 'shops',
          label: 'Đại lý KYC',
          icon: Store,
          active: tab === 'shops',
          onClick: () => setTab('shops'),
        },
      ]}
    >
        {/* TAB 1: DASHBOARD */}
        {tab === 'dashboard' && dash && (
          <div className="space-y-5">
            <h1 className="text-xl font-bold text-gray-900">Trung Tâm Doanh Thu Chủ Sàn (B2B SaaS)</h1>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded shadow-xs border-t-4 border-[#ee4d2d]">
                <div className="text-xs text-gray-500">Doanh thu Admin (Gói & Ads)</div>
                <div className="text-2xl font-black text-[#ee4d2d] mt-1">
                  {formatVnd(dash.saasRevenue)}
                </div>
              </div>
              <div className="bg-white p-4 rounded shadow-xs border-t-4 border-emerald-500">
                <div className="text-xs text-gray-500">Tổng GMV Toàn Sàn</div>
                <div className="text-2xl font-black text-emerald-700 mt-1">
                  {formatVnd(dash.gmv)}
                </div>
              </div>
              <div className="bg-white p-4 rounded shadow-xs border-t-4 border-blue-500">
                <div className="text-xs text-gray-500">Đại lý đang hoạt động</div>
                <div className="text-2xl font-black text-blue-700 mt-1">
                  {dash.activeShops} shop
                </div>
              </div>
              <div className="bg-white p-4 rounded shadow-xs border-t-4 border-amber-500">
                <div className="text-xs text-gray-500">Giao dịch VietQR chờ duyệt</div>
                <div className="text-2xl font-black text-amber-600 mt-1">
                  {dash.pendingTxCount}
                </div>
              </div>
            </div>
            <AdminWebhookCard
              pendingTx={transactions.find((t) => t.status === 'PENDING')}
              onSuccess={loadAll}
            />
          </div>
        )}

        {/* TAB V4: MULTI-MARKET INTEGRATIONS */}
        {tab === 'integrations' && <AdminIntegrationsPanel />}

        {/* TAB V3: REGIONAL PARTNERS (SUB_ADMIN) */}
        {tab === 'partners' && <AdminPartnersPanel />}

        {/* TAB V2: DRIVERS */}
        {tab === 'drivers' && <AdminDriversPanel />}

        {/* TAB V2: COMMUNITY MODERATION */}
        {tab === 'community' && <AdminCommunityPanel />}

        {/* TAB 2: PLANS & VIETQR APPROVAL */}
        {tab === 'monetization' && (
          <div className="space-y-6">
            <h1 className="text-xl font-bold">Duyệt Thanh Toán VietQR & Quản Lý Gói Cước</h1>

            {/* Transactions List (Desktop Table <-> Mobile Action Cards) */}
            <div className="space-y-3">
              <h2 className="font-bold text-sm">Giao Dịch Nâng Cấp Gói / Đẩy Top / Banner</h2>
              <ResponsiveDataList
                items={transactions}
                emptyText="Chưa có giao dịch nào."
                columns={[
                  { key: 'shop', header: 'Đại lý', render: (t: any) => <span className="font-semibold">{t.shopName}</span> },
                  { key: 'code', header: 'Nội dung CK', render: (t: any) => <span className="font-mono font-bold text-[#ee4d2d]">{t.transferContent}</span> },
                  { key: 'type', header: 'Loại / Gói', render: (t: any) => t.planName || `${t.txType} (+${t.boostQuantity})` },
                  { key: 'amt', header: 'Số tiền', render: (t: any) => <span className="font-bold">{formatVnd(t.amount)}</span> },
                  { key: 'st', header: 'Trạng thái', render: (t: any) => <span className="font-bold">{t.status}</span> },
                  {
                    key: 'act',
                    header: 'Duyệt',
                    className: 'text-right space-x-1',
                    render: (t: any) =>
                      t.status === 'PENDING' ? (
                        <>
                          <button
                            onClick={() => approveTx(t.id)}
                            className="bg-emerald-600 text-white px-2.5 py-1 rounded font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Duyệt
                          </button>
                          <button
                            onClick={() => rejectTx(t.id)}
                            className="bg-red-600 text-white px-2.5 py-1 rounded font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" /> Từ chối
                          </button>
                        </>
                      ) : null,
                  },
                ]}
                renderMobileCard={(t: any) => (
                  <div className="bg-white rounded-xl p-3.5 shadow-xs border border-gray-100 space-y-2">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="font-bold text-sm text-gray-900">{t.shopName}</div>
                        <div className="font-mono text-xs font-bold text-[#ee4d2d]">{t.transferContent}</div>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100">{t.status}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-600">{t.planName || t.txType}</span>
                      <span className="font-black text-base text-[#ee4d2d]">{formatVnd(t.amount)}</span>
                    </div>
                    {t.status === 'PENDING' && (
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t">
                        <button
                          onClick={() => approveTx(t.id)}
                          className="min-h-[42px] bg-emerald-600 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Check className="w-4 h-4" /> Duyệt Gói
                        </button>
                        <button
                          onClick={() => rejectTx(t.id)}
                          className="min-h-[42px] bg-red-600 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <X className="w-4 h-4" /> Từ chối
                        </button>
                      </div>
                    )}
                  </div>
                )}
              />
            </div>

            {/* Create Plan */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/admin/plans', {
                  method: 'POST',
                  body: JSON.stringify(newPlan),
                });
                setNewPlan({ ...newPlan, code: '', name: '', description: '' });
                loadAll();
              }}
              className="bg-white rounded shadow-xs p-4 space-y-3"
            >
              <h2 className="font-bold text-sm">Thêm Gói Dịch Vụ Mới</h2>
              <div className="grid sm:grid-cols-4 gap-2">
                <input
                  required
                  value={newPlan.code}
                  onChange={(e) => setNewPlan({ ...newPlan, code: e.target.value })}
                  placeholder="Mã gói (VD: VIP_HUYEN)"
                  className="border rounded px-3 py-2 text-xs"
                />
                <input
                  required
                  value={newPlan.name}
                  onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })}
                  placeholder="Tên gói"
                  className="border rounded px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={newPlan.priceMonthly}
                  onChange={(e) => setNewPlan({ ...newPlan, priceMonthly: Number(e.target.value) })}
                  placeholder="Giá/tháng"
                  className="border rounded px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={newPlan.maxProducts}
                  onChange={(e) => setNewPlan({ ...newPlan, maxProducts: Number(e.target.value) })}
                  placeholder="Max SP (-1 = không GH)"
                  className="border rounded px-3 py-2 text-xs"
                />
              </div>
              <button className="bg-[#ee4d2d] text-white px-4 py-2 rounded text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                <Plus className="w-4 h-4" /> Tạo Gói Cước
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: SHOPS KYC */}
        {tab === 'shops' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold">Quản Lý Đại Lý (KYC, Khóa Shop & Chat Tư Vấn Gói)</h1>
            <div className="bg-white rounded shadow-xs overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="p-3">Cửa hàng / Chủ shop</th>
                    <th className="p-3">Khu vực</th>
                    <th className="p-3">Gói hiện tại</th>
                    <th className="p-3">Trạng thái KYC</th>
                    <th className="p-3 text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {shops.map((s) => (
                    <tr key={s.id}>
                      <td className="p-3">
                        <div className="font-bold">{s.name}</div>
                        <div className="text-gray-500">{s.ownerEmail} • {s.phone}</div>
                      </td>
                      <td className="p-3">{s.areaName}</td>
                      <td className="p-3 font-semibold text-[#ee4d2d]">{s.planName}</td>
                      <td className="p-3 font-bold">{s.kycStatus}</td>
                      <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => {
                            const exclusivePlan = plans.find((p) => p.code === 'EXCLUSIVE') || plans[plans.length - 1];
                            openChatWithAdmin(
                              s.id,
                              exclusivePlan
                                ? {
                                    type: 'PLAN_CARD',
                                    metadata: {
                                      name: exclusivePlan.name,
                                      priceMonthly: exclusivePlan.priceMonthly,
                                      description: exclusivePlan.description,
                                    },
                                  }
                                : undefined
                            );
                          }}
                          className="bg-amber-500 text-white px-2.5 py-1 rounded font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> Tư vấn gói
                        </button>
                        {s.kycStatus !== 'APPROVED' && (
                          <button
                            onClick={() => updateKyc(s.id, 'APPROVED')}
                            className="bg-emerald-600 text-white px-2.5 py-1 rounded font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Unlock className="w-3.5 h-3.5" /> Duyệt / Mở
                          </button>
                        )}
                        {s.kycStatus !== 'LOCKED' && (
                          <button
                            onClick={() => updateKyc(s.id, 'LOCKED')}
                            className="bg-red-600 text-white px-2.5 py-1 rounded font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Lock className="w-3.5 h-3.5" /> Khóa
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: CATEGORIES & BANNERS */}
        {tab === 'catalog' && (
          <div className="space-y-6">
            <h1 className="text-xl font-bold">Quản Lý Ngành Hàng & Duyệt Banner Quảng Cáo</h1>
            <div className="bg-white p-4 rounded shadow-xs space-y-3">
              <h2 className="font-bold text-sm">Danh Mục Ngành Hàng</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch('/api/admin/categories', {
                    method: 'POST',
                    body: JSON.stringify({ name: catName }),
                  });
                  setCatName('');
                  loadAll();
                }}
                className="flex gap-2"
              >
                <input
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Tên ngành hàng mới..."
                  className="border rounded px-3 py-1.5 text-xs flex-1"
                />
                <button className="bg-[#ee4d2d] text-white px-4 py-1.5 rounded text-xs font-bold cursor-pointer">
                  + Thêm
                </button>
              </form>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <span key={c.id} className="bg-gray-100 px-3 py-1 rounded text-xs font-medium">
                    {c.name}
                  </span>
                ))}
              </div>
            </div>

            <div className="bg-white p-4 rounded shadow-xs space-y-3">
              <h2 className="font-bold text-sm">Banner Trang Chủ & Banner Thuê Của Đại Lý</h2>
              <div className="space-y-2">
                {banners.map((b) => (
                  <div key={b.id} className="border rounded p-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img src={b.imageUrl} alt="" className="w-24 h-12 rounded object-cover" />
                      <div>
                        <div className="font-bold text-xs">{b.title}</div>
                        <div className="text-[11px] text-gray-500">
                          {b.shopName} • Trạng thái: <strong>{b.status}</strong>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      {b.status !== 'ACTIVE' && (
                        <button
                          onClick={async () => {
                            await apiFetch(`/api/admin/banners/${b.id}/status`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: 'ACTIVE' }),
                            });
                            loadAll();
                          }}
                          className="bg-emerald-600 text-white px-3 py-1 rounded text-xs font-bold cursor-pointer"
                        >
                          Duyệt hiển thị
                        </button>
                      )}
                      <button
                        onClick={async () => {
                          await apiFetch(`/api/admin/banners/${b.id}`, { method: 'DELETE' });
                          loadAll();
                        }}
                        className="border border-red-300 text-red-600 px-2.5 py-1 rounded text-xs cursor-pointer"
                      >
                        Xóa
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: PLATFORM VOUCHERS */}
        {tab === 'vouchers' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold">Voucher Trợ Giá Toàn Huyện / Tỉnh</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/admin/vouchers', {
                  method: 'POST',
                  body: JSON.stringify(voucherForm),
                });
                setVoucherForm({ ...voucherForm, code: '', title: '' });
                loadAll();
              }}
              className="bg-white p-4 rounded shadow-xs grid sm:grid-cols-5 gap-2"
            >
              <input
                required
                value={voucherForm.code}
                onChange={(e) => setVoucherForm({ ...voucherForm, code: e.target.value })}
                placeholder="Mã (VD: HUYEN20K)"
                className="border rounded px-3 py-2 text-xs"
              />
              <input
                required
                value={voucherForm.title}
                onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })}
                placeholder="Mô tả khuyến mãi"
                className="border rounded px-3 py-2 text-xs sm:col-span-2"
              />
              <input
                type="number"
                value={voucherForm.discountValue}
                onChange={(e) =>
                  setVoucherForm({ ...voucherForm, discountValue: Number(e.target.value) })
                }
                placeholder="Giảm (VNĐ)"
                className="border rounded px-3 py-2 text-xs"
              />
              <button className="bg-[#ee4d2d] text-white font-bold rounded text-xs py-2 cursor-pointer">
                + Tạo Mã Sàn
              </button>
            </form>
            <div className="grid sm:grid-cols-2 gap-3">
              {vouchers.map((v) => (
                <div key={v.id} className="bg-white p-4 rounded shadow-xs border-l-4 border-[#ee4d2d]">
                  <div className="font-bold text-[#ee4d2d]">{v.code}</div>
                  <div className="text-xs text-gray-600">{v.title}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 6: LOCATIONS 3-LEVEL */}
        {tab === 'locations' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold">Quản Lý Địa Giới Hành Chính (Tỉnh → Huyện → Xã)</h1>
            <form onSubmit={handleAddLocation} className="bg-white p-4 rounded shadow-xs grid sm:grid-cols-5 gap-2">
              <select
                value={locForm.level}
                onChange={(e) => setLocForm({ ...locForm, level: e.target.value as any })}
                className="border rounded px-2 py-2 text-xs"
              >
                <option value="province">Thêm Tỉnh/TP</option>
                <option value="district">Thêm Quận/Huyện</option>
                <option value="ward">Thêm Xã/Phường</option>
              </select>
              {locForm.level !== 'province' && (
                <select
                  value={locForm.parentId}
                  onChange={(e) => setLocForm({ ...locForm, parentId: Number(e.target.value) })}
                  className="border rounded px-2 py-2 text-xs"
                >
                  {(locForm.level === 'district' ? provinces : districts).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                required
                value={locForm.code}
                onChange={(e) => setLocForm({ ...locForm, code: e.target.value })}
                placeholder="Mã (VD: HN-DA-VN)"
                className="border rounded px-3 py-2 text-xs"
              />
              <input
                required
                value={locForm.name}
                onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                placeholder="Tên địa phương"
                className="border rounded px-3 py-2 text-xs"
              />
              <button className="bg-[#ee4d2d] text-white font-bold rounded text-xs py-2 cursor-pointer">
                + Thêm
              </button>
            </form>
            <div className="bg-white p-4 rounded shadow-xs text-xs space-y-2">
              <div><strong>Tỉnh/TP ({provinces.length}):</strong> {provinces.map((p) => p.name).join(', ')}</div>
              <div><strong>Quận/Huyện ({districts.length}):</strong> {districts.map((d) => d.name).join(', ')}</div>
              <div><strong>Xã/Phường ({wards.length}):</strong> {wards.map((w) => w.name).join(', ')}</div>
            </div>
          </div>
        )}

        {/* TAB 7: DISPUTES */}
        {tab === 'disputes' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold">Xử Lý Khiếu Nại Đơn Hàng</h1>
            {disputes.length === 0 ? (
              <div className="bg-white p-8 rounded text-center text-sm text-gray-500">
                Hiện không có khiếu nại nào cần xử lý.
              </div>
            ) : (
              disputes.map((d) => (
                <div key={d.id} className="bg-white p-4 rounded shadow-xs space-y-2 border-l-4 border-red-500">
                  <div className="font-bold text-sm">
                    Đơn #{d.orderCode} • {d.buyerName} ↔ {d.shopName}
                  </div>
                  <div className="text-xs text-red-700">Lý do: {d.disputeReason}</div>
                  <div className="text-xs text-gray-500">Cập nhật: {formatTime(d.updatedAt)}</div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/admin/disputes/${d.id}/resolve`, {
                          method: 'POST',
                          body: JSON.stringify({
                            resolution: 'Hoàn tiền cho Người mua',
                            finalStatus: 'CANCELLED',
                          }),
                        });
                        loadAll();
                      }}
                      className="bg-red-600 text-white px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                    >
                      Hủy đơn & Hoàn tiền Người mua
                    </button>
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/admin/disputes/${d.id}/resolve`, {
                          method: 'POST',
                          body: JSON.stringify({
                            resolution: 'Đại lý giao đúng hàng, đóng khiếu nại',
                            finalStatus: 'COMPLETED',
                          }),
                        });
                        loadAll();
                      }}
                      className="bg-emerald-600 text-white px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                    >
                      Đóng khiếu nại (Hoàn thành)
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </ResponsiveShell>
  );
}
