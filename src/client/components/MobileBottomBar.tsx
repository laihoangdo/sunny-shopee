import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  Home,
  Newspaper,
  Wrench,
  Bell,
  User,
  Package,
  Store,
  ShieldCheck,
  Bike,
  Users,
  Coins,
  LogOut,
  Boxes,
  MessageCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useRealtimeNotifications } from '../context/NotificationContext';
import { apiFetch } from '../lib/api';
import { formatTime } from '../lib/format';
import { ResponsiveModal } from './ResponsiveModal';

export function MobileBottomBar() {
  const { user, logout } = useAuth();
  const { openChat } = useChat();
  const { unreadChatCount, unreadSystemCount, setUnreadSystemCount } = useRealtimeNotifications();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const [notifs, setNotifs] = useState<any[]>([]);
  const [showNotifSheet, setShowNotifSheet] = useState(false);
  const [showAccountSheet, setShowAccountSheet] = useState(false);

  const loadNotifs = () => {
    if (!user) return;
    apiFetch<{ notifications: any[]; unreadCount: number }>('/api/notifications')
      .then((res) => {
        setNotifs(res.notifications || []);
        setUnreadSystemCount(res.unreadCount || 0);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifs();
  }, [user, pathname]);

  const totalNotifBadge = unreadSystemCount + unreadChatCount;

  // Hide on product detail page (which has its own Shopee 3-button bottom action bar)
  if (pathname.startsWith('/product/')) return null;

  const isActive = (p: string) => (p === '/' ? pathname === '/' : pathname.startsWith(p));

  return (
    <>
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 pb-safe shadow-[0_-2px_10px_rgba(0,0,0,0.06)]">
        <div className="grid grid-cols-5 h-15">
          <Link
            to="/"
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
              isActive('/') ? 'text-[#ee4d2d]' : 'text-gray-500'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Trang chủ</span>
          </Link>

          <Link
            to="/community"
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
              isActive('/community') ? 'text-[#ee4d2d]' : 'text-gray-500'
            }`}
          >
            <Newspaper className="w-5 h-5" />
            <span>Chợ Quê</span>
          </Link>

          <Link
            to="/services"
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
              isActive('/services') ? 'text-[#ee4d2d]' : 'text-gray-500'
            }`}
          >
            <Wrench className="w-5 h-5" />
            <span>Gọi Thợ</span>
          </Link>

          <button
            type="button"
            onClick={async () => {
              if (!user) return navigate('/login');
              loadNotifs();
              setShowNotifSheet(true);
              if (unreadSystemCount > 0) {
                await apiFetch('/api/notifications/read-all', { method: 'POST' }).catch(() => {});
                setUnreadSystemCount(0);
              }
            }}
            className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-gray-500 cursor-pointer"
          >
            <div className="relative">
              <Bell className="w-5 h-5" />
              {totalNotifBadge > 0 && (
                <span className="absolute -top-1 -right-1.5 bg-red-600 text-white text-[9px] font-black min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center animate-pulse">
                  {totalNotifBadge > 99 ? '99+' : totalNotifBadge}
                </span>
              )}
            </div>
            <span>Chat / TB</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!user) return navigate('/login');
              navigate('/account');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
              isActive('/account') || isActive('/orders') ? 'text-[#ee4d2d]' : 'text-gray-500'
            }`}
          >
            <User className="w-5 h-5" />
            <span>Tôi</span>
          </button>
        </div>
      </nav>

      {/* Notifications & Chat Bottom Sheet */}
      <ResponsiveModal
        open={showNotifSheet}
        onClose={() => setShowNotifSheet(false)}
        title="Tin Nhắn & Thông Báo Toàn Xã"
      >
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setShowNotifSheet(false);
              openChat();
            }}
            className="w-full min-h-[48px] bg-orange-50 border border-orange-200 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs font-bold text-[#ee4d2d] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4" /> Mở Hộp Thư Chat Với Shop / Admin
            </span>
            {unreadChatCount > 0 && (
              <span className="bg-red-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full animate-pulse">
                {unreadChatCount} mới
              </span>
            )}
          </button>
          <div className="divide-y">
          {notifs.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">Chưa có thông báo mới.</div>
          ) : (
            notifs.map((n) => (
              <Link
                key={n.id}
                to={n.linkUrl || '/'}
                onClick={() => setShowNotifSheet(false)}
                className="block py-3 hover:bg-gray-50"
              >
                <div className="font-bold text-sm text-gray-900">{n.title}</div>
                <div className="text-xs text-gray-600 mt-0.5">{n.body}</div>
                <div className="text-[11px] text-gray-400 mt-1">{formatTime(n.createdAt)}</div>
              </Link>
            ))
          )}
          </div>
        </div>
      </ResponsiveModal>

      {/* Account ("Tôi") Bottom Sheet */}
      <ResponsiveModal
        open={showAccountSheet}
        onClose={() => setShowAccountSheet(false)}
        title={user?.fullName || 'Tài khoản'}
      >
        {user && (
          <div className="space-y-3">
            <div className="bg-gradient-to-r from-[#ee4d2d] to-orange-500 text-white rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs opacity-90">{user.email}</div>
                <div className="text-lg font-black flex items-center gap-1.5 mt-0.5">
                  <Coins className="w-5 h-5 text-yellow-200" />{' '}
                  {(user.loyaltyPoints || 0).toLocaleString('vi-VN')} Xu
                </div>
              </div>
              <span className="bg-white/20 px-2.5 py-1 rounded text-xs font-bold">{user.role}</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/orders"
                onClick={() => setShowAccountSheet(false)}
                className="min-h-[48px] border rounded-xl p-3 flex items-center gap-2 text-xs font-bold text-gray-800"
              >
                <Package className="w-4 h-4 text-[#ee4d2d]" /> Đơn mua của tôi
              </Link>
              {(user.role === 'VENDOR' || user.role === 'STAFF') && (
                <Link
                  to="/seller"
                  onClick={() => setShowAccountSheet(false)}
                  className="min-h-[48px] border border-orange-200 bg-orange-50 rounded-xl p-3 flex items-center gap-2 text-xs font-bold text-[#ee4d2d]"
                >
                  <Store className="w-4 h-4" /> Kênh Đại Lý
                </Link>
              )}
              {(user.role === 'VENDOR' || user.role === 'ADMIN') && (
                <Link
                  to="/b2b-wholesale"
                  onClick={() => setShowAccountSheet(false)}
                  className="min-h-[48px] border border-indigo-200 bg-indigo-50 rounded-xl p-3 flex items-center gap-2 text-xs font-bold text-indigo-700"
                >
                  <Boxes className="w-4 h-4" /> Chợ Sỉ B2B
                </Link>
              )}
              {user.role === 'SUB_ADMIN' && (
                <Link
                  to="/partner"
                  onClick={() => setShowAccountSheet(false)}
                  className="min-h-[48px] border border-indigo-200 bg-indigo-50 rounded-xl p-3 flex items-center gap-2 text-xs font-bold text-indigo-700"
                >
                  <Users className="w-4 h-4" /> Trưởng Trạm Vùng
                </Link>
              )}
              {user.role === 'DRIVER' && (
                <Link
                  to="/driver"
                  onClick={() => setShowAccountSheet(false)}
                  className="min-h-[48px] border border-emerald-200 bg-emerald-50 rounded-xl p-3 flex items-center gap-2 text-xs font-bold text-emerald-700"
                >
                  <Bike className="w-4 h-4" /> Shipper Xã
                </Link>
              )}
              {user.role === 'ADMIN' && (
                <Link
                  to="/admin"
                  onClick={() => setShowAccountSheet(false)}
                  className="min-h-[48px] border border-amber-300 bg-amber-50 rounded-xl p-3 flex items-center gap-2 text-xs font-bold text-amber-900"
                >
                  <ShieldCheck className="w-4 h-4" /> Quản Trị Sàn
                </Link>
              )}
            </div>

            <button
              type="button"
              onClick={async () => {
                setShowAccountSheet(false);
                await logout();
                navigate('/login');
              }}
              className="w-full min-h-[44px] border border-red-200 text-red-600 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Đăng xuất
            </button>
          </div>
        )}
      </ResponsiveModal>
    </>
  );
}
