import React from 'react';
import { Link } from 'react-router';
import { MapPin, Star, Award } from 'lucide-react';
import { calcDiscountPercent, formatDistance, formatVnd } from '../lib/format';

export interface ProductCardItem {
  id: number;
  shopId: number;
  name: string;
  images: string[];
  price: number;
  originalPrice?: number | null;
  salesCount: number;
  ratingAvg: number;
  isFlashSale?: number;
  flashSalePrice?: number | null;
  isSponsored?: boolean;
  shopName?: string;
  shopBadge?: string | null;
  wardName?: string;
  districtName?: string;
  distanceKm?: number;
}

export function ProductCard({ product }: { product: ProductCardItem }) {
  const displayPrice =
    product.isFlashSale && product.flashSalePrice ? product.flashSalePrice : product.price;
  const discount = calcDiscountPercent(displayPrice, product.originalPrice || product.price);
  const img =
    product.images?.[0] ||
    'https://images.unsplash.com/photo-1542838132-92c53300491e?w=400&q=80';

  return (
    <Link
      to={`/product/${product.id}`}
      className="group bg-white rounded-sm border border-gray-200 hover:border-[#ee4d2d] hover:shadow-md transition overflow-hidden flex flex-col"
    >
      <div className="relative aspect-square bg-gray-100 overflow-hidden">
        <img
          src={img}
          alt={product.name}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
        />
        {discount > 0 && (
          <span className="absolute top-0 right-0 bg-[#ffe97a] text-[#ee4d2d] text-[11px] font-bold px-1.5 py-0.5">
            -{discount}%
          </span>
        )}
        {product.shopBadge && (
          <span className="absolute top-1.5 left-0 bg-[#ee4d2d] text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-r flex items-center gap-0.5 shadow">
            <Award className="w-3 h-3" />
            {product.shopBadge}
          </span>
        )}
        {product.isSponsored && (
          <span className="absolute bottom-1.5 right-1.5 bg-black/55 text-white text-[10px] px-1.5 py-0.5 rounded">
            Tài trợ
          </span>
        )}
      </div>

      <div className="p-2 flex-1 flex flex-col justify-between">
        <h3 className="text-xs sm:text-[13px] text-gray-800 line-clamp-2 leading-snug min-h-[34px]">
          {product.name}
        </h3>

        <div className="mt-2">
          <div className="flex items-baseline justify-between gap-1">
            <span className="text-[#ee4d2d] font-bold text-sm sm:text-base">
              {formatVnd(displayPrice)}
            </span>
            <span className="text-[11px] text-gray-500">Đã bán {product.salesCount}</span>
          </div>

          <div className="mt-1.5 pt-1.5 border-t border-gray-100 flex items-center justify-between gap-1 text-[11px] text-gray-500">
            <span className="flex items-center gap-1 truncate">
              {product.distanceKm !== undefined ? (
                <span className="bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded text-[10px] shrink-0">
                  📍 {formatDistance(product.distanceKm)}
                </span>
              ) : (
                <MapPin className="w-3 h-3 text-[#ee4d2d] shrink-0" />
              )}
              <span className="truncate">{product.wardName || product.districtName || 'Gần bạn'}</span>
            </span>
            <span className="flex items-center gap-0.5 shrink-0 text-amber-500 font-medium">
              <Star className="w-3 h-3 fill-amber-400" />
              {product.ratingAvg?.toFixed(1) || '5.0'}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
