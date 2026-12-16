import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Award, MapPin, MessageCircle, Phone, Tag } from 'lucide-react';
import { ShopeeHeader } from '../../components/ShopeeHeader';
import { ProductCard } from '../../components/ProductCard';
import { apiFetch } from '../../lib/api';
import { googleMapsDirUrl } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';

export function ShopPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { openChatWithShop } = useChat();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    apiFetch<any>(`/api/marketplace/shops/${id}`).then(setData).catch(() => {});
    if (searchParams.get('ref') === 'qr_store' && id) {
      apiFetch(`/api/shops/${id}/qr-scan`, { method: 'POST' }).catch(() => {});
      localStorage.setItem('choxa_qr_ref', 'qr_store');
      const v = searchParams.get('voucher');
      if (v) localStorage.setItem('choxa_qr_voucher', v);
    }
  }, [id, searchParams]);

  if (!data?.shop) {
    return (
      <div className="min-h-screen">
        <ShopeeHeader />
        <div className="p-10 text-center text-sm text-gray-500">Đang tải thông tin Đại lý...</div>
      </div>
    );
  }

  const { shop, products, vouchers } = data;

  return (
    <div className="min-h-screen pb-12">
      <ShopeeHeader />
      <main className="max-w-7xl mx-auto px-3 py-4 space-y-4">
        <div className="bg-white rounded-sm shadow-xs p-5 flex flex-wrap items-center justify-between gap-4 border-t-4 border-[#ee4d2d]">
          <div className="flex items-center gap-4">
            <img
              src={
                shop.logoUrl ||
                'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=120&q=80'
              }
              alt={shop.name}
              className="w-20 h-20 rounded-full object-cover border-2 border-[#ee4d2d]"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold">{shop.name}</h1>
                {shop.badgeText && (
                  <span className="bg-[#ee4d2d] text-white text-xs font-bold px-2 py-0.5 rounded flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" /> {shop.badgeText}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-600 mt-1 max-w-xl">{shop.description}</p>
              <div className="text-xs text-gray-500 flex items-center gap-1 mt-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#ee4d2d]" />
                {shop.addressDetail}, {shop.wardName}, {shop.districtName}, {shop.provinceName}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                if (!user) return navigate('/login');
                openChatWithShop(shop.id);
              }}
              className="min-h-[42px] bg-[#ee4d2d] text-white px-4 py-2 rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" /> Chat Với Đại Lý
            </button>
            {shop.latitude && shop.longitude && (
              <a
                href={googleMapsDirUrl(shop.latitude, shop.longitude)}
                target="_blank"
                rel="noreferrer"
                className="min-h-[42px] border border-blue-200 bg-blue-50 text-blue-700 px-4 py-2 rounded text-xs font-bold flex items-center gap-1.5"
              >
                🗺️ Chỉ đường Google Maps
              </a>
            )}
            <a
              href={`tel:${shop.phone}`}
              className="min-h-[42px] border border-gray-300 px-4 py-2 rounded text-xs font-semibold flex items-center gap-1.5"
            >
              <Phone className="w-4 h-4" /> {shop.phone}
            </a>
          </div>
        </div>

        {vouchers?.length > 0 && (
          <div className="bg-white rounded-sm p-4 shadow-xs">
            <div className="text-xs font-bold text-gray-600 uppercase mb-2">
              Mã Giảm Giá Của Đại Lý
            </div>
            <div className="flex flex-wrap gap-2">
              {vouchers.map((v: any) => (
                <div
                  key={v.id}
                  className="border border-dashed border-[#ee4d2d] bg-orange-50 px-3 py-2 rounded flex items-center gap-2"
                >
                  <Tag className="w-4 h-4 text-[#ee4d2d]" />
                  <div>
                    <div className="text-xs font-bold text-[#ee4d2d]">{v.code}</div>
                    <div className="text-[11px] text-gray-600">{v.title}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
          {products.map((p: any) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </main>
    </div>
  );
}
