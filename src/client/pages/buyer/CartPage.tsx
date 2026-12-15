import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Store, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { ShopeeHeader } from '../../components/ShopeeHeader';
import { useCart } from '../../context/CartContext';
import { formatVnd } from '../../lib/format';

export function CartPage() {
  const { groups, updateQty, removeItem } = useCart();
  const navigate = useNavigate();

  const allIds = groups.flatMap((g) => g.items.map((i) => i.id));
  const [selectedIds, setSelectedIds] = useState<number[]>(allIds);

  const effectiveSelected =
    selectedIds.length === 0 && allIds.length > 0 ? allIds : selectedIds.filter((id) => allIds.includes(id));

  const toggleItem = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const subtotal = groups.reduce(
    (sum, g) =>
      sum +
      g.items
        .filter((i) => effectiveSelected.includes(i.id))
        .reduce((s, i) => s + i.unitPrice * i.quantity, 0),
    0
  );

  return (
    <div className="min-h-screen pb-24">
      <ShopeeHeader />
      <main className="max-w-5xl mx-auto px-3 py-5 space-y-4">
        <h1 className="text-lg font-bold text-gray-900 flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-[#ee4d2d]" /> Giỏ Hàng Của Bạn (Gom Nhóm Theo Đại Lý)
        </h1>

        {groups.length === 0 ? (
          <div className="bg-white rounded p-10 text-center space-y-3 shadow-xs">
            <p className="text-sm text-gray-500">Giỏ hàng của bạn đang trống.</p>
            <Link
              to="/"
              className="inline-block bg-[#ee4d2d] text-white text-sm font-bold px-5 py-2.5 rounded"
            >
              Mua sắm ngay
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((group) => (
              <div key={group.shopId} className="bg-white rounded-sm shadow-xs overflow-hidden">
                <div className="px-4 py-3 border-b bg-orange-50/50 flex items-center justify-between">
                  <Link
                    to={`/shop/${group.shopId}`}
                    className="font-bold text-sm text-gray-900 flex items-center gap-2 hover:text-[#ee4d2d]"
                  >
                    <Store className="w-4 h-4 text-[#ee4d2d]" />
                    {group.shopName}
                    {group.shopBadge && (
                      <span className="bg-[#ee4d2d] text-white text-[10px] px-1.5 py-0.5 rounded">
                        {group.shopBadge}
                      </span>
                    )}
                  </Link>
                  <span className="text-xs text-gray-500">
                    Ship nội xã: {formatVnd(group.shippingFeeWard)}
                  </span>
                </div>

                <div className="divide-y">
                  {group.items.map((item) => (
                    <div key={item.id} className="p-4 flex flex-wrap sm:flex-nowrap items-center gap-3">
                      <input
                        type="checkbox"
                        checked={effectiveSelected.includes(item.id)}
                        onChange={() => toggleItem(item.id)}
                        className="w-4 h-4 accent-[#ee4d2d]"
                      />
                      <img
                        src={item.imageUrl}
                        alt={item.productName}
                        className="w-16 h-16 rounded object-cover border shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <Link
                          to={`/product/${item.productId}`}
                          className="text-sm font-medium text-gray-900 hover:text-[#ee4d2d] line-clamp-2"
                        >
                          {item.productName}
                        </Link>
                        {item.variantName && (
                          <div className="text-xs text-gray-500 mt-0.5">
                            Phân loại: {item.variantName}
                          </div>
                        )}
                        <div className="text-sm font-bold text-[#ee4d2d] mt-1">
                          {formatVnd(item.unitPrice)}
                        </div>
                      </div>

                      <div className="flex items-center border rounded">
                        <button
                          onClick={() => updateQty(item.id, item.quantity - 1)}
                          className="px-2.5 py-1 text-sm hover:bg-gray-100 cursor-pointer"
                        >
                          -
                        </button>
                        <span className="px-3 py-1 text-xs font-bold">{item.quantity}</span>
                        <button
                          onClick={() => updateQty(item.id, item.quantity + 1)}
                          className="px-2.5 py-1 text-sm hover:bg-gray-100 cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      <div className="w-24 text-right font-bold text-sm text-[#ee4d2d]">
                        {formatVnd(item.unitPrice * item.quantity)}
                      </div>

                      <button
                        onClick={() => removeItem(item.id)}
                        className="text-gray-400 hover:text-red-600 p-1 cursor-pointer"
                        title="Xóa"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Sticky Checkout Bar (sits cleanly above MobileBottomBar on mobile) */}
      {groups.length > 0 && (
        <div className="fixed bottom-15 md:bottom-0 inset-x-0 bg-white border-t shadow-lg z-30 md:pb-safe">
          <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-gray-600">
              Đã chọn <strong>{effectiveSelected.length}</strong> SP
              <div className="text-base sm:text-xl font-black text-[#ee4d2d] leading-tight">
                {formatVnd(subtotal)}
              </div>
            </div>
            <button
              onClick={() =>
                navigate('/checkout', { state: { cartItemIds: effectiveSelected } })
              }
              disabled={effectiveSelected.length === 0}
              className="min-h-[44px] bg-[#ee4d2d] hover:bg-[#d73211] text-white font-bold px-5 sm:px-6 py-2.5 rounded text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              Mua Hàng <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
