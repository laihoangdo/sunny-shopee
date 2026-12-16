import React from 'react';
import { Moon, Sun, Monitor } from 'lucide-react';
import { useTheme, type ThemePreference } from '../context/ThemeContext';

export function ThemeToggle({
  variant = 'header',
  showLabel = false,
  className = '',
}: {
  variant?: 'header' | 'surface' | 'icon';
  showLabel?: boolean;
  className?: string;
}) {
  const { isDark, toggleTheme } = useTheme();

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        title={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        aria-label={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 text-white transition cursor-pointer shrink-0 ${className}`}
      >
        {isDark ? <Sun className="w-4 h-4 text-yellow-200" /> : <Moon className="w-4 h-4" />}
      </button>
    );
  }

  if (variant === 'surface') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        title={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        aria-label={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold transition cursor-pointer shrink-0 ${className}`}
      >
        {isDark ? (
          <>
            <Sun className="w-4 h-4 text-amber-400 shrink-0" />
            {showLabel && <span>Sáng</span>}
          </>
        ) : (
          <>
            <Moon className="w-4 h-4 text-indigo-600 shrink-0" />
            {showLabel && <span>Tối</span>}
          </>
        )}
      </button>
    );
  }

  // Default 'header' variant (for colored Shopee / Portal / Dark headers)
  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
      aria-label={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
      className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition cursor-pointer shrink-0 ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="w-3.5 h-3.5 text-yellow-200 shrink-0" />
          {showLabel && <span>Sáng</span>}
        </>
      ) : (
        <>
          <Moon className="w-3.5 h-3.5 text-white shrink-0" />
          {showLabel && <span>Tối</span>}
        </>
      )}
    </button>
  );
}

export function ThemeModeSelector() {
  const { preference, setPreference } = useTheme();
  const options: Array<{ id: ThemePreference; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'light', label: 'Sáng', icon: Sun },
    { id: 'dark', label: 'Tối', icon: Moon },
    { id: 'system', label: 'Hệ thống', icon: Monitor },
  ];

  return (
    <div className="bg-white rounded-xl p-3.5 shadow-xs border border-gray-200 flex flex-wrap items-center justify-between gap-2">
      <div>
        <div className="font-bold text-xs sm:text-sm text-gray-900">Giao diện Sáng / Tối</div>
        <div className="text-[11px] text-gray-500">Áp dụng tức thì cho tất cả màn hình</div>
      </div>
      <div className="inline-flex bg-gray-100 p-1 rounded-lg gap-1">
        {options.map((opt) => {
          const Icon = opt.icon;
          const active = preference === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPreference(opt.id)}
              className={`min-h-[36px] px-2.5 py-1 rounded-md text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                active
                  ? 'bg-[#ee4d2d] text-white shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
