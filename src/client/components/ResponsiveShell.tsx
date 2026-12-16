import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

export interface ShellNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
}

export function ResponsiveShell({
  title,
  subtitle,
  badge,
  theme = 'light',
  headerGradientClass = 'shopee-gradient',
  navItems,
  activeId,
  onSelectNav,
  extraLinks,
  sidebarFooter,
  mobileQuickActions,
  topRightAction,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  theme?: 'light' | 'dark';
  headerGradientClass?: string;
  navItems: ShellNavItem[];
  activeId: string;
  onSelectNav: (id: string) => void;
  extraLinks?: React.ReactNode;
  sidebarFooter?: React.ReactNode;
  mobileQuickActions?: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
    active?: boolean;
    highlight?: boolean;
    badgeCount?: number;
  }>;
  topRightAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isDark = theme === 'dark';
  const sidebarBg = isDark ? 'bg-gray-900 text-gray-200 border-gray-800' : 'bg-white text-gray-800 border-gray-200';

  const renderNavList = (closeDrawer = false) => (
    <>
      <nav className="p-2.5 space-y-1 flex-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.onClick) item.onClick();
                else onSelectNav(item.id);
                if (closeDrawer) setDrawerOpen(false);
              }}
              className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                isActive
                  ? isDark
                    ? 'bg-[#ee4d2d] text-white'
                    : 'bg-orange-50 text-[#ee4d2d] border-l-4 border-[#ee4d2d]'
                  : isDark
                    ? 'text-gray-300 hover:bg-gray-800'
                    : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
        {extraLinks && <div className="pt-2 space-y-1.5">{extraLinks}</div>}
      </nav>
      {sidebarFooter && (
        <div className={`p-3 border-t ${isDark ? 'border-gray-800' : 'border-gray-200'}`}>
          {sidebarFooter}
        </div>
      )}
    </>
  );

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row bg-[#f5f5f5] overflow-x-hidden">
      {/* Desktop (>= 1024px) Fixed Left Sidebar */}
      <aside className={`hidden lg:flex w-64 border-r shadow-xs flex-col shrink-0 ${sidebarBg}`}>
        <div className={`${isDark ? 'p-4 border-b border-gray-800' : `${headerGradientClass} text-white p-4`}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`font-black text-lg tracking-tight truncate ${isDark ? 'text-[#ee4d2d]' : 'text-white'}`}>
              {title}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {badge && (
                <span className="text-[10px] bg-white/20 text-white px-2 py-0.5 rounded font-bold shrink-0">
                  {badge}
                </span>
              )}
              <ThemeToggle variant="header" />
            </div>
          </div>
          {subtitle && (
            <div className={`text-xs mt-1 truncate ${isDark ? 'text-gray-400' : 'text-white/90'}`}>
              {subtitle}
            </div>
          )}
        </div>
        {renderNavList(false)}
      </aside>

      {/* Mobile & Tablet (< 1024px) Sticky Top Bar */}
      <header className={`lg:hidden sticky top-0 z-30 pt-safe shadow-sm ${isDark ? 'bg-gray-900 text-white' : `${headerGradientClass} text-white`}`}>
        <div className="px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer shrink-0"
              aria-label="Mở menu"
            >
              <Menu className="w-6 h-6" />
            </button>
            <div className="min-w-0">
              <div className="font-black text-sm leading-tight truncate flex items-center gap-1.5">
                <span>{title}</span>
                {badge && (
                  <span className="text-[9px] bg-white/20 px-1.5 py-0.5 rounded font-bold">
                    {badge}
                  </span>
                )}
              </div>
              {subtitle && <div className="text-[11px] opacity-85 truncate">{subtitle}</div>}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle variant="icon" />
            {topRightAction}
          </div>
        </div>
      </header>

      {/* Slide-over Navigation Drawer for Mobile & Tablet */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/55 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className={`w-72 max-w-[85vw] h-full flex flex-col shadow-2xl ${sidebarBg}`}>
            <div className={`p-4 flex items-center justify-between border-b ${isDark ? 'border-gray-800' : 'border-gray-200'}`}>
              <div>
                <div className={`font-black text-base ${isDark ? 'text-[#ee4d2d]' : 'text-[#ee4d2d]'}`}>
                  {title}
                </div>
                {subtitle && <div className="text-xs opacity-75 truncate max-w-[190px]">{subtitle}</div>}
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-gray-500/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavList(true)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className={`flex-1 p-3 sm:p-5 lg:p-6 min-w-0 ${mobileQuickActions ? 'pb-24 lg:pb-8' : 'pb-8'}`}>
        {children}
      </main>

      {/* Mobile Bottom Quick Action Bar (< 1024px) */}
      {mobileQuickActions && mobileQuickActions.length > 0 && (
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-gray-200 pb-safe shadow-[0_-2px_10px_rgba(0,0,0,0.06)]">
          <div className="grid grid-cols-4 h-16">
            {mobileQuickActions.slice(0, 4).map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={act.onClick}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                    act.highlight
                      ? 'text-[#ee4d2d]'
                      : act.active
                        ? 'text-[#ee4d2d] font-bold'
                        : 'text-gray-500'
                  }`}
                >
                  <div
                    className={`relative p-1.5 rounded-full ${
                      act.highlight ? 'bg-[#ee4d2d] text-white shadow' : ''
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    {(act.badgeCount || 0) > 0 && (
                      <span className="absolute -top-0.5 -right-1 bg-red-600 ring-2 ring-white text-white text-[9px] font-black min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center animate-pulse">
                        {act.badgeCount! > 99 ? '99+' : act.badgeCount}
                      </span>
                    )}
                  </div>
                  <span className="truncate max-w-[78px]">{act.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
