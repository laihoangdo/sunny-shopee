import React from 'react';
import { X } from 'lucide-react';

export function ResponsiveModal({
  open,
  onClose,
  title,
  maxWidthClass = 'md:max-w-lg',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  maxWidthClass?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-end md:items-center justify-center md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} bg-white rounded-t-2xl md:rounded-xl shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-sheet-up md:animate-none`}
      >
        {/* Mobile Sheet Handle */}
        <div className="md:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-gray-300" />
        </div>

        {title && (
          <div className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0">
            <div className="font-bold text-sm sm:text-base text-gray-900">{title}</div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        <div className="overflow-y-auto p-4 pb-safe flex-1">{children}</div>
      </div>
    </div>
  );
}
