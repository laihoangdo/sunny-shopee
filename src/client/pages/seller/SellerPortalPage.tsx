import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Crown,
  Settings,
  Rocket,
  Plus,
  Zap,
  MessageCircle,
  Printer,
  Upload,
  LogOut,
  Eye,
  EyeOff,
  Trash2,
  QrCode,
  Tag,
  Image as ImageIcon,
  Megaphone,
  BookOpen,
  Users,
  Boxes,
  ScanBarcode,
  Bike,
  Bus,
  Copy,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLocationArea } from '../../context/LocationContext';
import { useChat } from '../../context/ChatContext';
import { useRealtimeNotifications } from '../../context/NotificationContext';
import { apiFetch, uploadImageToR2 } from '../../lib/api';
import { formatTime, formatVnd, ORDER_STATUS_META } from '../../lib/format';
import { BarcodeScannerModal } from '../../components/BarcodeScannerModal';
import { ResponsiveShell } from '../../components/ResponsiveShell';
import { ResponsiveDataList } from '../../components/ResponsiveDataList';
import { ResponsiveModal } from '../../components/ResponsiveModal';
import { UpgradePlanModal } from '../../components/UpgradePlanModal';
import {
  SellerCreditBookPanel,
  SellerMarketingV2Panel,
  SellerStaffsPanel,
} from './SellerV2Panels';

type SellerTab =
  | 'dashboard'
  | 'products'
  | 'orders'
  | 'monetization'
  | 'marketing_v2'
  | 'debts'
  | 'staffs'
  | 'vouchers'
  | 'settings';

export function SellerPortalPage() {
  const { user, logout } = useAuth();
  const { provinces, districts, wards } = useLocationArea();
  const { openChatWithAdmin, openChat } = useChat();
  const { unreadChatCount } = useRealtimeNotifications();
  const navigate = useNavigate();

  const isStaff = user?.role === 'STAFF';
  const [tab, setTab] = useState<SellerTab>(isStaff ? 'orders' : 'dashboard');
  const [dash, setDash] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [quota, setQuota] = useState<any>({
    used: 0,
    max: 10,
    boostCredits: 0,
    planName: 'Gói Cơ bản',
    packageTier: 0,
  });
  const [upgradeModal, setUpgradeModal] = useState<{ open: boolean; message?: string }>({
    open: false,
  });
  const [categories, setCategories] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [planData, setPlanData] = useState<any>(null);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [shopForm, setShopForm] = useState<any>(null);

  // Add Product modal + Barcode Scanner
  const [showProdModal, setShowProdModal] = useState(false);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [prodForm, setProdForm] = useState({
    name: '',
    barcode: '',
    categoryId: 1,
    description: '',
    price: 50000,
    originalPrice: 65000,
    groupBuyMinQty: 0,
    groupBuyPrice: 0,
    stock: 50,
    images: [] as string[],
    variants: [{ name: 'Gói tiêu chuẩn', sku: 'SKU-01', price: 50000, stock: 50 }],
  });
  const [uploadingImg, setUploadingImg] = useState(false);

  // VietQR payment modal
  const [activeQr, setActiveQr] = useState<{
    txId: number;
    transferContent: string;
    amount: number;
    vietQrUrl: string;
  } | null>(null);

  // Print shipping slip modal
  const [printOrder, setPrintOrder] = useState<any>(null);

  // New Voucher state
  const [vForm, setVForm] = useState({
    code: '',
    title: '',
    discountType: 'FIXED' as 'FIXED' | 'PERCENT',
    discountValue: 10000,
    minOrderValue: 100000,
  });

  // Banner rental form
  const [bannerForm, setBannerForm] = useState({
    title: '',
    subtitle: '',
    imageUrl: '',
  });

  const loadAll = useCallback(async () => {
    const [p, o, home] = await Promise.all([
      apiFetch<any>('/api/seller/products'),
      apiFetch<any>('/api/seller/orders'),
      apiFetch<any>('/api/marketplace/home'),
    ]);
    setProducts(p.products || []);
    setQuota(p.quota || { used: 0, max: 10, boostCredits: 0 });
    setOrders(o.orders || []);
    setCategories(home.categories || []);

    if (!isStaff) {
      const [d, pl, v] = await Promise.all([
        apiFetch<any>('/api/seller/dashboard'),
        apiFetch<any>('/api/seller/plans'),
        apiFetch<any>('/api/seller/vouchers'),
      ]);
      setDash(d);
      setShopForm(d.shop);
      setPlanData(pl);
      setVouchers(v.vouchers || []);
    }
  }, [isStaff]);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/seller/products', {
        method: 'POST',
        body: JSON.stringify(prodForm),
      });
      setShowProdModal(false);
      setProdForm({
        name: '',
        barcode: '',
        categoryId: categories[0]?.id || 1,
        description: '',
        price: 50000,
        originalPrice: 65000,
        groupBuyMinQty: 0,
        groupBuyPrice: 0,
        stock: 50,
        images: [],
        variants: [{ name: 'Gói tiêu chuẩn', sku: 'SKU-01', price: 50000, stock: 50 }],
      });
      loadAll();
    } catch (err: any) {
      if (err?.code === 'PLAN_QUOTA_EXCEEDED' || err?.code === 'QUOTA_EXCEEDED') {
        setShowProdModal(false);
        setUpgradeModal({ open: true, message: err.message });
      } else {
        alert(err?.message || 'Lỗi tạo sản phẩm');
      }
    }
  };

  const handleDuplicateProduct = async (productId: number) => {
    try {
      await apiFetch(`/api/seller/products/${productId}/duplicate`, { method: 'POST' });
      alert('Đã nhân bản sản phẩm thành công!');
      loadAll();
    } catch (err: any) {
      if (err?.code === 'PLAN_QUOTA_EXCEEDED') {
        setUpgradeModal({ open: true, message: err.message });
      } else {
        alert(err?.message || 'Không thể nhân bản sản phẩm');
      }
    }
  };

  const handleSyncSingleShopeeStock = async (productId: number) => {
    try {
      await apiFetch('/api/seller/shopee/sync-stock', {
        method: 'POST',
        body: JSON.stringify({ productId }),
      });
      alert('✅ Đã đồng bộ tồn kho & giá mới nhất từ Shopee!');
      loadAll();
    } catch (err: any) {
      alert(err?.message || 'Lỗi đồng bộ kho Shopee');
    }
  };

  const handleBoost = async (productId: number, duration: '24h' | '7d') => {
    try {
      await apiFetch(`/api/seller/products/${productId}/boost`, {
        method: 'POST',
        body: JSON.stringify({ duration }),
      });
      alert(`Đã Đẩy Top SEO thành công (${duration === '7d' ? '7 ngày' : '24 giờ'})!`);
      loadAll();
    } catch (err: any) {
      if (err?.code === 'INSUFFICIENT_BOOST_CREDITS') {
        setUpgradeModal({ open: true, message: err.message });
      } else {
        alert(err?.message || 'Không thể Đẩy Top');
        setTab('monetization');
      }
    }
  };

  const handleFlashSale = async (product: any) => {
    const raw = prompt(
      `Nhập giá Flash Sale cho "${product.name}" (giá hiện tại ${product.price}đ):`,
      String(Math.round(product.price * 0.85))
    );
    if (!raw) return;
    try {
      await apiFetch(`/api/seller/products/${product.id}/flash-sale`, {
        method: 'POST',
        body: JSON.stringify({ flashSalePrice: Number(raw), hours: 24 }),
      });
      alert('Đã đăng ký Flash Sale 24h thành công!');
      loadAll();
    } catch (err: any) {
      if (err?.code === 'FLASH_SALE_PLAN_REQUIRED') {
        setUpgradeModal({ open: true, message: err.message });
      } else {
        alert(err?.message || 'Không thể đăng ký Flash Sale');
      }
    }
  };

  const createVietQrTx = async (payload: Record<string, any>) => {
    try {
      const res = await apiFetch<any>('/api/seller/transactions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setActiveQr({
        txId: res.transaction.id,
        transferContent: res.transaction.transferContent,
        amount: res.transaction.amount,
        vietQrUrl: res.vietQrUrl,
      });
      loadAll();
    } catch (err: any) {
      alert(err?.message || 'Lỗi tạo giao dịch');
    }
  };

  const handleUpdateOrderStatus = async (orderId: number, status: string) => {
    await apiFetch(`/api/seller/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadAll();
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/seller/vouchers', {
      method: 'POST',
      body: JSON.stringify(vForm),
    });
    setVForm({ code: '', title: '', discountType: 'FIXED', discountValue: 10000, minOrderValue: 100000 });
    loadAll();
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/seller/shop', {
      method: 'PUT',
      body: JSON.stringify(shopForm),
    });
    alert('Đã lưu thiết lập Đại lý!');
    loadAll();
  };

  const navItems = [
    ...(!isStaff
      ? [{ id: 'dashboard', label: 'Tổng quan & Doanh thu', icon: LayoutDashboard }]
      : []),
    { id: 'products', label: 'Sản phẩm & Đẩy Top SEO', icon: Package },
    { id: 'orders', label: 'Đơn hàng & Vận chuyển', icon: ShoppingBag },
    ...(!isStaff
      ? [
          { id: 'marketing_v2', label: 'Broadcast Xã & Từ Khóa Ads', icon: Megaphone },
          { id: 'debts', label: 'Sổ Ghi Nợ Khách Quen', icon: BookOpen },
          { id: 'monetization', label: 'Gói Cước, Boost & Banner', icon: Crown },
          { id: 'vouchers', label: 'Voucher Địa Phương', icon: Tag },
          { id: 'staffs', label: 'Nhân Viên / Thu Ngân', icon: Users },
          { id: 'settings', label: 'Thiết lập Shop & Ship', icon: Settings },
        ]
      : []),
  ];

  return (
    <>
      <ResponsiveShell
        title="KÊNH ĐẠI LÝ"
        subtitle={dash?.shop?.name || user?.fullName}
        badge={isStaff ? 'STAFF' : 'VENDOR'}
        navItems={navItems}
        activeId={tab}
        onSelectNav={(id) => setTab(id as SellerTab)}
        extraLinks={
          !isStaff ? (
            <>
              <Link
                to="/seller/multi-market"
                className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 transition"
              >
                <Upload className="w-4 h-4" /> Đồng Bộ Shopee / TikTok →
              </Link>
              <Link
                to="/seller/qr-poster"
                className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-bold text-[#ee4d2d] bg-orange-50 hover:bg-orange-100 transition"
              >
                <QrCode className="w-4 h-4" /> In Tờ Rơi QR Dán Quầy →
              </Link>
              <Link
                to="/b2b-wholesale"
                className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 transition"
              >
                <Boxes className="w-4 h-4" /> Nhập Hàng Chợ Sỉ B2B →
              </Link>
            </>
          ) : null
        }
        sidebarFooter={
          <div className="space-y-2">
            <button
              onClick={() => openChatWithAdmin()}
              className="w-full min-h-[42px] bg-amber-50 border border-amber-300 text-amber-900 hover:bg-amber-100 px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-[#ee4d2d]" /> Chat Hỗ Trợ Admin
            </button>
            <button
              onClick={openChat}
              className="w-full min-h-[42px] border border-gray-200 hover:bg-gray-50 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-orange-500" /> Chat Với Khách Hàng
              {unreadChatCount > 0 && (
                <span className="bg-red-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full animate-pulse">
                  {unreadChatCount}
                </span>
              )}
            </button>
            <div className="flex items-center justify-between pt-1 text-xs">
              <Link to="/" className="text-gray-500 hover:text-[#ee4d2d]">
                ← Trang mua sắm
              </Link>
              <button
                onClick={async () => {
                  await logout();
                  navigate('/login');
                }}
                className="text-red-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Thoát
              </button>
            </div>
          </div>
        }
        mobileQuickActions={[
          {
            id: 'overview',
            label: isStaff ? 'Sản phẩm' : 'Tổng quan',
            icon: isStaff ? Package : LayoutDashboard,
            active: tab === (isStaff ? 'products' : 'dashboard'),
            onClick: () => setTab(isStaff ? 'products' : 'dashboard'),
          },
          {
            id: 'orders',
            label: 'Đơn hàng',
            icon: ShoppingBag,
            active: tab === 'orders',
            onClick: () => setTab('orders'),
          },
          {
            id: 'add_prod',
            label: '+ Đăng SP',
            icon: ScanBarcode,
            highlight: true,
            onClick: () => {
              setTab('products');
              setShowProdModal(true);
            },
          },
          {
            id: 'chat',
            label: 'Chat & Gói',
            icon: MessageCircle,
            badgeCount: unreadChatCount,
            onClick: () => openChat(),
          },
        ]}
      >
        {/* TAB 1: DASHBOARD */}
        {tab === 'dashboard' && dash && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-xl font-bold text-gray-900">Dashboard Đại Lý</h1>
              <span className="bg-orange-100 text-[#ee4d2d] text-xs font-bold px-3 py-1 rounded-full">
                Gói hiện tại: {dash.plan?.name || 'Cơ Bản'}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded shadow-xs border-l-4 border-[#ee4d2d]">
                <div className="text-xs text-gray-500">Doanh thu 24h</div>
                <div className="text-xl font-black text-[#ee4d2d] mt-1">
                  {formatVnd(dash.stats.revenueToday)}
                </div>
              </div>
              <div className="bg-white p-4 rounded shadow-xs border-l-4 border-blue-500">
                <div className="text-xs text-gray-500">Doanh thu 30 ngày</div>
                <div className="text-xl font-black text-blue-700 mt-1">
                  {formatVnd(dash.stats.revenueMonth)}
                </div>
              </div>
              <div className="bg-white p-4 rounded shadow-xs border-l-4 border-amber-500">
                <div className="text-xs text-gray-500">Đơn chờ xác nhận</div>
                <div className="text-xl font-black text-amber-600 mt-1">
                  {dash.stats.pendingOrdersCount} đơn
                </div>
              </div>
              <div className="bg-white p-4 rounded shadow-xs border-l-4 border-emerald-500">
                <div className="text-xs text-gray-500">Lượt Đẩy Top SEO</div>
                <div className="text-xl font-black text-emerald-700 mt-1">
                  {dash.stats.boostCredits} lượt
                </div>
              </div>
            </div>

            {/* Mandatory Legal Commitment Banner */}
            {!dash.shop?.legalAcceptedAt && (
              <div className="bg-red-50 border border-red-300 rounded p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-red-900">
                  <strong>⚖️ Cam kết Nguồn gốc Hàng hóa &amp; Tuân thủ Pháp luật (Bắt buộc):</strong>{' '}
                  Đại lý cam kết chỉ kinh doanh hàng hóa rõ nguồn gốc, đảm bảo vệ sinh an toàn thực phẩm và chịu trách nhiệm trực tiếp với người tiêu dùng.
                </div>
                <button
                  onClick={async () => {
                    await apiFetch('/api/seller/accept-legal', { method: 'POST' });
                    alert('Đã xác nhận Cam kết Pháp lý! Bạn có thể đăng bán sản phẩm ngay.');
                    loadAll();
                  }}
                  className="bg-red-600 text-white px-4 py-2 rounded text-xs font-bold cursor-pointer shrink-0"
                >
                  Tôi Đồng Ý &amp; Xác Nhận
                </button>
              </div>
            )}

            {/* QR Counter Poster Metrics */}
            <div className="bg-white p-4 rounded shadow-xs flex flex-wrap items-center justify-between gap-3 border-l-4 border-indigo-500">
              <div className="text-xs">
                <div className="font-bold text-sm text-gray-900">Hiệu quả Tờ rơi QR Dán Tại Quầy</div>
                <div className="text-gray-600 mt-0.5">
                  Lượt khách quét mã QR: <strong className="text-[#ee4d2d]">{dash.shop?.qrScansCount || 0}</strong> • Đơn hàng phát sinh từ QR:{' '}
                  <strong className="text-emerald-700">{dash.shop?.qrOrdersCount || 0} đơn</strong>
                </div>
              </div>
              <Link
                to="/seller/qr-poster"
                className="bg-indigo-600 text-white px-4 py-2 rounded text-xs font-bold flex items-center gap-1.5"
              >
                <QrCode className="w-4 h-4" /> Thiết Kế &amp; In Poster QR
              </Link>
            </div>

            {/* Quota Card */}
            <div className="bg-white p-5 rounded shadow-xs flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-sm">Hạn mức sản phẩm & Quyền lợi gói cước</h2>
                <p className="text-xs text-gray-600 mt-1">
                  Đã đăng:{' '}
                  <strong>
                    {dash.stats.productCount} /{' '}
                    {dash.stats.maxProducts === -1 ? 'Không giới hạn' : dash.stats.maxProducts}
                  </strong>{' '}
                  sản phẩm • Lượt Đẩy Top còn lại: <strong>{dash.stats.boostCredits}</strong>
                </p>
              </div>
              <button
                onClick={() => setTab('monetization')}
                className="bg-[#ee4d2d] hover:bg-[#d73211] text-white px-4 py-2 rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Crown className="w-4 h-4" /> Nâng Cấp Gói / Mua Lượt Đẩy Top
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: PRODUCTS & SEO BOOST */}
        {tab === 'products' && (
          <div className="space-y-4">
            {/* Strict Plan Quota Progress Bar */}
            {(() => {
              const isFull = quota.max !== -1 && quota.used >= quota.max;
              const pct =
                quota.max === -1
                  ? 15
                  : Math.min(100, Math.round((quota.used / Math.max(1, quota.max)) * 100));
              return (
                <div
                  className={`rounded-xl p-4 shadow-xs border ${
                    isFull ? 'bg-red-50 border-red-300' : 'bg-white border-gray-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="text-lg sm:text-xl font-bold text-gray-900">
                        Quản Lý Sản Phẩm &amp; Đẩy Top SEO
                      </h1>
                      <p className="text-xs text-gray-600 mt-0.5">
                        Đã đăng:{' '}
                        <strong className={isFull ? 'text-red-600' : 'text-[#ee4d2d]'}>
                          {quota.used} / {quota.max === -1 ? 'Không giới hạn' : quota.max} sản phẩm
                        </strong>{' '}
                        ({quota.planName || 'Gói Cơ bản'}) • Còn{' '}
                        <strong className="text-[#ee4d2d]">{quota.boostCredits}</strong> lượt Đẩy Top SEO
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {isFull ? (
                        <button
                          onClick={() =>
                            setUpgradeModal({
                              open: true,
                              message: `Bạn đã đạt giới hạn tối đa ${quota.max} sản phẩm của ${quota.planName || 'gói hiện tại'}. Vui lòng nâng cấp gói để đăng thêm!`,
                            })
                          }
                          className="min-h-[40px] bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Crown className="w-4 h-4" /> Đạt giới hạn — Nâng Cấp Gói
                        </button>
                      ) : (
                        <button
                          onClick={() => setShowProdModal(true)}
                          className="min-h-[40px] bg-[#ee4d2d] hover:bg-[#d73211] text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" /> Đăng Sản Phẩm Mới
                        </button>
                      )}
                    </div>
                  </div>
                  {quota.max !== -1 && (
                    <div className="mt-2.5 h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          pct >= 100 ? 'bg-red-600' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            <ResponsiveDataList
              items={products}
              emptyText="Chưa có sản phẩm nào. Bấm '+ Đăng Sản Phẩm Mới' hoặc Quét mã vạch!"
              columns={[
                {
                  key: 'prod',
                  header: 'Sản phẩm',
                  render: (p: any) => (
                    <div className="flex items-center gap-2.5 min-w-[200px]">
                      <img src={p.images?.[0]} alt="" className="w-11 h-11 rounded object-cover border shrink-0" />
                      <div>
                        <div className="font-semibold text-gray-900 line-clamp-1">{p.name}</div>
                        <div className="flex gap-1 mt-0.5">
                          {p.isFlashSale === 1 && (
                            <span className="bg-red-100 text-red-700 text-[10px] px-1.5 rounded font-bold">Flash Sale</span>
                          )}
                          {p.boostLevel > 0 && (
                            <span className="bg-amber-100 text-amber-800 text-[10px] px-1.5 rounded font-bold">Đang Đẩy Top</span>
                          )}
                          {p.syncSource && (
                            <span className="bg-indigo-100 text-indigo-700 text-[10px] px-1.5 rounded font-bold">
                              Đồng bộ từ {p.syncSource}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ),
                },
                { key: 'price', header: 'Giá bán', render: (p: any) => <span className="font-bold text-[#ee4d2d]">{formatVnd(p.price)}</span> },
                { key: 'stock', header: 'Kho / Bán', render: (p: any) => `Kho: ${p.stock} • Bán: ${p.salesCount}` },
                { key: 'seo', header: 'SEO Top', render: (p: any) => <span className="font-bold text-indigo-700">{p.seoScore}đ</span> },
                {
                  key: 'act',
                  header: 'Hành động',
                  className: 'text-right whitespace-nowrap space-x-1',
                  render: (p: any) => (
                    <>
                      <button
                        onClick={() => handleBoost(p.id, '24h')}
                        className="bg-amber-500 hover:bg-amber-600 text-white px-2 py-1 rounded text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Rocket className="w-3 h-3" /> Đẩy 24h
                      </button>
                      <button
                        onClick={() => handleBoost(p.id, '7d')}
                        className="bg-[#ee4d2d] hover:bg-[#d73211] text-white px-2 py-1 rounded text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Rocket className="w-3 h-3" /> Đẩy 7N
                      </button>
                      <button
                        onClick={() => handleFlashSale(p)}
                        className="border border-[#ee4d2d] text-[#ee4d2d] px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <Zap className="w-3 h-3" /> Flash
                      </button>
                      {p.externalPlatform === 'SHOPEE' && (
                        <button
                          onClick={() => handleSyncSingleShopeeStock(p.id)}
                          className="border border-indigo-500 text-indigo-700 px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                          title="Đồng bộ tồn kho & giá từ Shopee"
                        >
                          <RefreshCw className="w-3 h-3" /> Kho SP
                        </button>
                      )}
                      <button
                        onClick={() => handleDuplicateProduct(p.id)}
                        className="p-1 text-gray-500 hover:text-indigo-600 cursor-pointer"
                        title="Nhân bản sản phẩm"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        onClick={async () => {
                          await apiFetch(`/api/seller/products/${p.id}/toggle`, { method: 'PATCH' });
                          loadAll();
                        }}
                        className="p-1 text-gray-500 cursor-pointer"
                      >
                        {p.isActive ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={async () => {
                          if (!confirm('Xóa sản phẩm này?')) return;
                          await apiFetch(`/api/seller/products/${p.id}`, { method: 'DELETE' });
                          loadAll();
                        }}
                        className="p-1 text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  ),
                },
              ]}
              renderMobileCard={(p: any) => (
                <div className="bg-white rounded-xl p-3.5 shadow-xs border border-gray-100 space-y-2.5">
                  <div className="flex gap-3">
                    <img src={p.images?.[0]} alt="" className="w-16 h-16 rounded-lg object-cover border shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm text-gray-900 line-clamp-2">{p.name}</div>
                      <div className="flex items-center justify-between mt-1">
                        <span className="font-black text-[#ee4d2d] text-base">{formatVnd(p.price)}</span>
                        <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                          SEO {p.seoScore}đ
                        </span>
                      </div>
                      <div className="text-[11px] text-gray-500 mt-0.5">
                        Kho: {p.stock} • Đã bán: {p.salesCount}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 pt-2 border-t">
                    <button
                      onClick={() => handleBoost(p.id, '24h')}
                      className="min-h-[40px] bg-amber-500 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Rocket className="w-3.5 h-3.5" /> Đẩy 24h
                    </button>
                    <button
                      onClick={() => handleFlashSale(p)}
                      className="min-h-[40px] border border-[#ee4d2d] text-[#ee4d2d] rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" /> Flash Sale
                    </button>
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/seller/products/${p.id}/toggle`, { method: 'PATCH' });
                        loadAll();
                      }}
                      className="min-h-[40px] border border-gray-200 text-gray-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {p.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {p.isActive ? 'Ẩn' : 'Hiện'}
                    </button>
                  </div>
                </div>
              )}
            />
          </div>
        )}

        {/* TAB 3: ORDERS */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold">Quản Lý Đơn Hàng & Vận Chuyển Địa Phương</h1>
            {orders.length === 0 ? (
              <div className="bg-white p-8 rounded text-center text-sm text-gray-500">
                Chưa có đơn hàng nào.
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((o) => {
                  const meta = ORDER_STATUS_META[o.status] || { label: o.status, color: '' };
                  return (
                    <div key={o.id} className="bg-white p-4 rounded shadow-xs space-y-3">
                      <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-2">
                        <div>
                          <span className="font-bold text-sm">Đơn #{o.orderCode}</span>
                          <span className="text-xs text-gray-500 ml-2">
                            {o.receiverName} — {o.receiverPhone}
                          </span>
                        </div>
                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded ${meta.color}`}>
                          {meta.label}
                        </span>
                      </div>
                      <div className="text-xs text-gray-600">
                        Địa chỉ: {o.addressDetail} • Thanh toán: <strong>{o.paymentMethod}</strong> •
                        Tổng: <strong className="text-[#ee4d2d]">{formatVnd(o.totalAmount)}</strong>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {o.status === 'PENDING' && (
                          <button
                            onClick={() => handleUpdateOrderStatus(o.id, 'PREPARING')}
                            className="bg-blue-600 text-white px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                          >
                            Xác nhận & Chuẩn bị hàng
                          </button>
                        )}
                        {o.status === 'PREPARING' && (
                          <>
                            <button
                              onClick={async () => {
                                await apiFetch(`/api/seller/orders/${o.id}/call-driver`, {
                                  method: 'POST',
                                });
                                alert('Đã bắn đơn lên bảng tin Shipper / Xe ôm Xã!');
                                loadAll();
                              }}
                              className="bg-purple-600 text-white px-3 py-1.5 rounded text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Bike className="w-3.5 h-3.5" /> Gọi Shipper Xã
                            </button>
                            <button
                              onClick={async () => {
                                const busName = prompt('Tên nhà xe (VD: Nhà xe Hải Vân):');
                                if (!busName) return;
                                const licensePlate = prompt('Biển số xe (VD: 29B-123.45):') || '';
                                const phone = prompt('SĐT phụ xe:') || '';
                                const departureTime = prompt('Giờ xe chạy (VD: 14:30):') || '';
                                await apiFetch(`/api/seller/orders/${o.id}/bus-shipping`, {
                                  method: 'POST',
                                  body: JSON.stringify({ busName, licensePlate, phone, departureTime }),
                                });
                                alert('Đã cập nhật thông tin Gửi Nhà Xe cho khách!');
                                loadAll();
                              }}
                              className="bg-sky-600 text-white px-3 py-1.5 rounded text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Bus className="w-3.5 h-3.5" /> Gửi Nhà Xe
                            </button>
                            <button
                              onClick={() => handleUpdateOrderStatus(o.id, 'SHIPPING')}
                              className="bg-indigo-600 text-white px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                            >
                              Tự đi giao
                            </button>
                          </>
                        )}
                        {o.status === 'SHIPPING' && (
                          <button
                            onClick={() => handleUpdateOrderStatus(o.id, 'COMPLETED')}
                            className="bg-emerald-600 text-white px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
                          >
                            Đã giao thành công
                          </button>
                        )}
                        <button
                          onClick={() => setPrintOrder(o)}
                          className="border border-gray-300 px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" /> In phiếu giao
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: MONETIZATION (PLANS, BOOST PACKS, BANNER ADS VIA VIETQR) */}
        {tab === 'monetization' && planData && (
          <div className="space-y-6">
            <h1 className="text-xl font-bold">Gói Cước Đại Lý, Mua Lượt Đẩy Top & Banner VietQR</h1>

            {/* Subscription Plans */}
            <div className="grid md:grid-cols-3 gap-4">
              {planData.plans.map((pl: any) => {
                const isCurrent = planData.shop.planId === pl.id;
                return (
                  <div
                    key={pl.id}
                    className={`bg-white rounded-lg p-5 border-2 flex flex-col justify-between ${
                      pl.tierLevel === 2
                        ? 'border-[#ee4d2d] shadow-md'
                        : 'border-gray-200'
                    }`}
                  >
                    <div>
                      <div className="flex justify-between items-center">
                        <h3 className="font-bold text-base">{pl.name}</h3>
                        {isCurrent && (
                          <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded">
                            Đang dùng
                          </span>
                        )}
                      </div>
                      <div className="text-2xl font-black text-[#ee4d2d] my-2">
                        {formatVnd(pl.priceMonthly)}
                        <span className="text-xs font-normal text-gray-500">/tháng</span>
                      </div>
                      <p className="text-xs text-gray-600 mb-3">{pl.description}</p>
                      <ul className="text-xs space-y-1.5 text-gray-700">
                        <li>
                          • Tối đa:{' '}
                          <strong>
                            {pl.maxProducts === -1 ? 'Không giới hạn' : `${pl.maxProducts} sản phẩm`}
                          </strong>
                        </li>
                        <li>
                          • Tặng: <strong>{pl.boostCreditsIncluded} lượt Đẩy Top SEO</strong>
                        </li>
                        {pl.badgeText && <li>• Huy hiệu: <strong>{pl.badgeText}</strong></li>}
                        {pl.autoPinTop === 1 && <li>• Tự động ghim Top 1–3 Xã/Huyện</li>}
                      </ul>
                    </div>
                    {pl.priceMonthly > 0 && (
                      <button
                        onClick={() =>
                          createVietQrTx({ txType: 'SUBSCRIPTION', planId: pl.id })
                        }
                        className="mt-4 w-full bg-[#ee4d2d] hover:bg-[#d73211] text-white font-bold py-2 rounded text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <QrCode className="w-4 h-4" /> Mua / Gia Hạn Qua VietQR
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Boost Packs */}
            <div className="bg-white rounded p-5 shadow-xs space-y-3">
              <h2 className="font-bold text-sm">Mua Thêm Lượt Đẩy Top SEO (Tài Trợ Sản Phẩm)</h2>
              <div className="grid sm:grid-cols-3 gap-3">
                {planData.boostPacks.map((bp: any) => (
                  <div key={bp.id} className="border rounded p-4 flex flex-col justify-between">
                    <div>
                      <div className="font-bold text-sm">{bp.name}</div>
                      <div className="text-lg font-black text-[#ee4d2d] mt-1">
                        {formatVnd(bp.price)}
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        createVietQrTx({
                          txType: 'BOOST_PACK',
                          boostQuantity: bp.credits,
                          amount: bp.price,
                        })
                      }
                      className="mt-3 bg-amber-500 hover:bg-amber-600 text-white font-bold py-2 rounded text-xs cursor-pointer"
                    >
                      Thanh toán VietQR
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Rent Local Banner */}
            <div className="bg-white rounded p-5 shadow-xs space-y-3">
              <h2 className="font-bold text-sm">Thuê Banner Trang Chủ Địa Phương (299.000đ / 30 ngày)</h2>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  value={bannerForm.title}
                  onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
                  placeholder="Tiêu đề Banner quảng cáo"
                  className="border rounded px-3 py-2 text-xs"
                />
                <input
                  value={bannerForm.subtitle}
                  onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })}
                  placeholder="Mô tả khuyến mãi ngắn"
                  className="border rounded px-3 py-2 text-xs"
                />
                <label className="border border-dashed border-[#ee4d2d] rounded px-3 py-2 text-xs text-[#ee4d2d] flex items-center justify-center gap-1 cursor-pointer">
                  <ImageIcon className="w-4 h-4" />
                  {bannerForm.imageUrl ? 'Đã tải ảnh Banner ✓' : 'Tải ảnh Banner (R2)'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await uploadImageToR2(f, 'banners');
                      setBannerForm({ ...bannerForm, imageUrl: url });
                    }}
                  />
                </label>
              </div>
              <button
                onClick={() =>
                  createVietQrTx({
                    txType: 'BANNER_AD',
                    amount: 299000,
                    bannerTitle: bannerForm.title,
                    bannerSubtitle: bannerForm.subtitle,
                    bannerImageUrl:
                      bannerForm.imageUrl ||
                      'https://images.unsplash.com/photo-1542838132-92c53300491e?w=1200&q=80',
                  })
                }
                className="bg-[#ee4d2d] text-white px-4 py-2 rounded text-xs font-bold cursor-pointer"
              >
                Đăng Ký Thuê Banner & Lấy Mã VietQR
              </button>
            </div>

            {/* Transaction History */}
            <div className="bg-white rounded p-5 shadow-xs">
              <h2 className="font-bold text-sm mb-3">Lịch Sử Thanh Toán Gói & Quảng Cáo</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="p-2.5">Nội dung CK</th>
                      <th className="p-2.5">Loại</th>
                      <th className="p-2.5">Số tiền</th>
                      <th className="p-2.5">Trạng thái</th>
                      <th className="p-2.5">Ngày tạo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {planData.transactions.map((t: any) => (
                      <tr key={t.id}>
                        <td className="p-2.5 font-mono font-bold text-[#ee4d2d]">
                          {t.transferContent}
                        </td>
                        <td className="p-2.5">{t.txType}</td>
                        <td className="p-2.5 font-bold">{formatVnd(t.amount)}</td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              t.status === 'APPROVED'
                                ? 'bg-emerald-100 text-emerald-700'
                                : t.status === 'REJECTED'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="p-2.5 text-gray-500">{formatTime(t.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB V2: MARKETING (BROADCAST & KEYWORD ADS) */}
        {tab === 'marketing_v2' && !isStaff && (
          <SellerMarketingV2Panel
            broadcastCredits={dash?.shop?.broadcastCredits || 0}
            onRefresh={loadAll}
          />
        )}

        {/* TAB V2: LOCAL CREDIT BOOK */}
        {tab === 'debts' && !isStaff && <SellerCreditBookPanel />}

        {/* TAB V2: MULTI-STAFF */}
        {tab === 'staffs' && !isStaff && <SellerStaffsPanel />}

        {/* TAB 5: VOUCHERS */}
        {tab === 'vouchers' && (
          <div className="space-y-4">
            <h1 className="text-xl font-bold">Mã Giảm Giá Riêng Của Đại Lý</h1>
            <form onSubmit={handleCreateVoucher} className="bg-white p-4 rounded shadow-xs grid sm:grid-cols-5 gap-2.5">
              <input
                required
                value={vForm.code}
                onChange={(e) => setVForm({ ...vForm, code: e.target.value })}
                placeholder="Mã (VD: SHOP20K)"
                className="border rounded px-3 py-2 text-xs"
              />
              <input
                required
                value={vForm.title}
                onChange={(e) => setVForm({ ...vForm, title: e.target.value })}
                placeholder="Mô tả voucher"
                className="border rounded px-3 py-2 text-xs sm:col-span-2"
              />
              <input
                type="number"
                required
                value={vForm.discountValue}
                onChange={(e) => setVForm({ ...vForm, discountValue: Number(e.target.value) })}
                placeholder="Số tiền giảm"
                className="border rounded px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="bg-[#ee4d2d] text-white font-bold rounded text-xs py-2 cursor-pointer"
              >
                + Tạo Voucher
              </button>
            </form>
            <div className="grid sm:grid-cols-2 gap-3">
              {vouchers.map((v) => (
                <div key={v.id} className="bg-white p-4 rounded shadow-xs flex justify-between items-center border-l-4 border-[#ee4d2d]">
                  <div>
                    <div className="font-bold text-[#ee4d2d]">{v.code}</div>
                    <div className="text-xs text-gray-600">{v.title}</div>
                    <div className="text-[11px] text-gray-400">
                      Đã dùng: {v.usedCount}/{v.usageLimit}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/seller/vouchers/${v.id}`, { method: 'DELETE' });
                      loadAll();
                    }}
                    className="text-red-500 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 6: SHOP SETTINGS */}
        {tab === 'settings' && shopForm && (
          <form onSubmit={handleSaveShop} className="bg-white p-6 rounded shadow-xs max-w-2xl space-y-4">
            <h1 className="text-xl font-bold">Thiết Lập Cửa Hàng & Phí Ship Địa Phương</h1>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-600">Tên Đại Lý</label>
                <input
                  value={shopForm.name}
                  onChange={(e) => setShopForm({ ...shopForm, name: e.target.value })}
                  className="w-full border rounded px-3 py-2 text-sm mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600">Số điện thoại</label>
                <input
                  value={shopForm.phone}
                  onChange={(e) => setShopForm({ ...shopForm, phone: e.target.value })}
                  className="w-full border rounded px-3 py-2 text-sm mt-1"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600">Mô tả cửa hàng</label>
              <textarea
                rows={3}
                value={shopForm.description || ''}
                onChange={(e) => setShopForm({ ...shopForm, description: e.target.value })}
                className="w-full border rounded px-3 py-2 text-sm mt-1"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={shopForm.provinceId}
                onChange={(e) => setShopForm({ ...shopForm, provinceId: Number(e.target.value) })}
                className="border rounded px-2 py-2 text-xs"
              >
                {provinces.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <select
                value={shopForm.districtId}
                onChange={(e) => setShopForm({ ...shopForm, districtId: Number(e.target.value) })}
                className="border rounded px-2 py-2 text-xs"
              >
                {districts.filter((d) => d.provinceId === shopForm.provinceId).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
              <select
                value={shopForm.wardId}
                onChange={(e) => setShopForm({ ...shopForm, wardId: Number(e.target.value) })}
                className="border rounded px-2 py-2 text-xs"
              >
                {wards.filter((w) => w.districtId === shopForm.districtId).map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-600">Phí ship nội Xã (VNĐ)</label>
                <input
                  type="number"
                  value={shopForm.shippingFeeWard}
                  onChange={(e) =>
                    setShopForm({ ...shopForm, shippingFeeWard: Number(e.target.value) })
                  }
                  className="w-full border rounded px-3 py-2 text-sm mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600">Phí ship nội Huyện (VNĐ)</label>
                <input
                  type="number"
                  value={shopForm.shippingFeeDistrict}
                  onChange={(e) =>
                    setShopForm({ ...shopForm, shippingFeeDistrict: Number(e.target.value) })
                  }
                  className="w-full border rounded px-3 py-2 text-sm mt-1"
                />
              </div>
            </div>
            {/* V4: Pin Store GPS Coordinates */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-emerald-900">
                  📍 Tọa Độ GPS Cửa Hàng (Hiển thị trong mục "Quanh đây")
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!navigator.geolocation) return alert('Trình duyệt không hỗ trợ GPS');
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        setShopForm({
                          ...shopForm,
                          latitude: Number(pos.coords.latitude.toFixed(6)),
                          longitude: Number(pos.coords.longitude.toFixed(6)),
                        });
                        alert('Đã lấy tọa độ GPS hiện tại của cửa hàng! Bấm "Lưu Thay Đổi" để cập nhật.');
                      },
                      () => alert('Vui lòng cấp quyền định vị GPS trên trình duyệt.')
                    );
                  }}
                  className="min-h-[38px] bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                >
                  📍 Lấy tọa độ GPS hiện tại
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-gray-600">Vĩ độ (Latitude)</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={shopForm.latitude ?? ''}
                    onChange={(e) => setShopForm({ ...shopForm, latitude: Number(e.target.value) })}
                    className="w-full border rounded px-2.5 py-1.5 text-xs bg-white mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-gray-600">Kinh độ (Longitude)</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={shopForm.longitude ?? ''}
                    onChange={(e) => setShopForm({ ...shopForm, longitude: Number(e.target.value) })}
                    className="w-full border rounded px-2.5 py-1.5 text-xs bg-white mt-0.5"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[44px] bg-[#ee4d2d] text-white font-bold px-6 py-2.5 rounded text-sm cursor-pointer"
            >
              Lưu Thay Đổi
            </button>
          </form>
        )}
      </ResponsiveShell>

      {/* Bottom Sheet / Modal: Create Product */}
      <ResponsiveModal
        open={showProdModal}
        onClose={() => setShowProdModal(false)}
        title="Đăng Bán Sản Phẩm Mới"
        maxWidthClass="md:max-w-xl"
      >
        <form onSubmit={handleCreateProduct} className="space-y-3">
          <button
            type="button"
            onClick={() => setShowBarcodeModal(true)}
            className="w-full min-h-[44px] bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ScanBarcode className="w-4 h-4" /> Quét Mã Vạch Tự Điền Thông Tin
          </button>
            <input
              required
              value={prodForm.name}
              onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
              placeholder="Tên sản phẩm"
              className="w-full border rounded px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={prodForm.groupBuyMinQty}
                onChange={(e) =>
                  setProdForm({ ...prodForm, groupBuyMinQty: Number(e.target.value) })
                }
                placeholder="SL Mua chung tối thiểu (0 = tắt)"
                className="border rounded px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={prodForm.groupBuyPrice}
                onChange={(e) =>
                  setProdForm({ ...prodForm, groupBuyPrice: Number(e.target.value) })
                }
                placeholder="Giá Mua chung theo xóm (VNĐ)"
                className="border rounded px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={prodForm.categoryId}
                onChange={(e) => setProdForm({ ...prodForm, categoryId: Number(e.target.value) })}
                className="border rounded px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                value={prodForm.stock}
                onChange={(e) => setProdForm({ ...prodForm, stock: Number(e.target.value) })}
                placeholder="Tồn kho"
                className="border rounded px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                value={prodForm.price}
                onChange={(e) => setProdForm({ ...prodForm, price: Number(e.target.value) })}
                placeholder="Giá bán (VNĐ)"
                className="border rounded px-3 py-2 text-sm"
              />
              <input
                type="number"
                value={prodForm.originalPrice}
                onChange={(e) =>
                  setProdForm({ ...prodForm, originalPrice: Number(e.target.value) })
                }
                placeholder="Giá gốc (VNĐ)"
                className="border rounded px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={prodForm.description}
              onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
              placeholder="Mô tả chi tiết sản phẩm..."
              className="w-full border rounded px-3 py-2 text-sm"
            />
            {/* R2 WebP Image Upload */}
            <div>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#ee4d2d] border border-dashed border-[#ee4d2d] px-3 py-2 rounded cursor-pointer">
                <Upload className="w-4 h-4" />
                {uploadingImg ? 'Đang nén WebP & tải lên R2...' : 'Tải ảnh sản phẩm lên Cloudflare R2'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploadingImg(true);
                    try {
                      const url = await uploadImageToR2(f, 'products');
                      setProdForm((prev) => ({ ...prev, images: [...prev.images, url] }));
                    } finally {
                      setUploadingImg(false);
                    }
                  }}
                />
              </label>
              <div className="flex gap-2 mt-2 flex-wrap">
                {prodForm.images.map((u, i) => (
                  <img key={i} src={u} alt="" className="w-14 h-14 rounded object-cover border" />
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setShowProdModal(false)}
                className="min-h-[44px] px-4 py-2 text-xs text-gray-600 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="min-h-[44px] bg-[#ee4d2d] text-white px-6 py-2 rounded-lg text-sm font-bold cursor-pointer"
              >
                Đăng Bán
              </button>
            </div>
          </form>
      </ResponsiveModal>

      {/* Modal: VietQR Payment + Receipt Upload */}
      {activeQr && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-5 text-center space-y-3">
            <h3 className="font-bold text-base text-[#ee4d2d]">Thanh Toán VietQR Cho Admin Sàn</h3>
            <p className="text-xs text-gray-600">
              Quét mã QR bên dưới. Nội dung chuyển khoản bắt buộc:
              <br />
              <strong className="font-mono text-sm text-gray-900">
                {activeQr.transferContent}
              </strong>
            </p>
            <img src={activeQr.vietQrUrl} alt="VietQR" className="w-60 mx-auto rounded border" />
            <div className="text-lg font-black text-[#ee4d2d]">{formatVnd(activeQr.amount)}</div>
            <label className="block border border-dashed border-[#ee4d2d] rounded p-2.5 text-xs font-bold text-[#ee4d2d] cursor-pointer">
              Tải ảnh biên lai chuyển khoản (R2 WebP)
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const url = await uploadImageToR2(f, 'receipts');
                  await apiFetch(`/api/seller/transactions/${activeQr.txId}/receipt`, {
                    method: 'PATCH',
                    body: JSON.stringify({ receiptImageUrl: url }),
                  });
                  alert('Đã gửi biên lai! Admin sẽ duyệt và kích hoạt gói tự động.');
                  setActiveQr(null);
                  loadAll();
                }}
              />
            </label>
            <button
              onClick={() => setActiveQr(null)}
              className="w-full py-2 text-xs text-gray-600 border rounded cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Modal: Print Shipping Slip */}
      {printOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6 space-y-3">
            <div className="text-center border-b pb-3">
              <div className="font-black text-lg text-[#ee4d2d]">PHIẾU GIAO HÀNG CHỢ XÃ</div>
              <div className="text-xs font-mono">Mã đơn: #{printOrder.orderCode}</div>
            </div>
            <div className="text-xs space-y-1">
              <div><strong>Người nhận:</strong> {printOrder.receiverName} ({printOrder.receiverPhone})</div>
              <div><strong>Địa chỉ:</strong> {printOrder.addressDetail}</div>
              <div><strong>Thu hộ (COD):</strong> {printOrder.paymentMethod === 'COD' ? formatVnd(printOrder.totalAmount) : '0đ (Đã CK)'}</div>
            </div>
            <div className="border-t pt-2 text-xs space-y-1">
              {(printOrder.items || []).map((it: any) => (
                <div key={it.id} className="flex justify-between">
                  <span>{it.productName} x{it.quantity}</span>
                  <span>{formatVnd(it.unitPrice * it.quantity)}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t print:hidden">
              <button onClick={() => setPrintOrder(null)} className="px-4 py-1.5 text-xs border rounded cursor-pointer">
                Đóng
              </button>
              <button onClick={() => window.print()} className="px-4 py-1.5 text-xs bg-[#ee4d2d] text-white font-bold rounded cursor-pointer">
                In Phiếu
              </button>
            </div>
          </div>
        </div>
      )}
      {showBarcodeModal && (
        <BarcodeScannerModal
          onClose={() => setShowBarcodeModal(false)}
          onSelect={(item) => {
            setProdForm((prev) => ({
              ...prev,
              barcode: item.barcode,
              name: item.name,
              categoryId: item.categoryId || prev.categoryId,
              description: item.description,
              price: item.suggestedPrice || prev.price,
              images: item.imageUrl ? [item.imageUrl] : prev.images,
            }));
            setShowBarcodeModal(false);
          }}
        />
      )}

      <UpgradePlanModal
        open={upgradeModal.open}
        onClose={() => setUpgradeModal({ open: false })}
        reasonMessage={upgradeModal.message}
        currentUsed={quota.used}
        currentLimit={quota.max}
        onSuccess={() => loadAll()}
      />
    </>
  );
}
