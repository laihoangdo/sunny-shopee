import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { QRCodeCanvas } from 'qrcode.react';
import { Printer, Download, ArrowLeft, QrCode, Sparkles, MapPin } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { ThemeToggle } from '../../components/ThemeToggle';

export function QrPosterPage() {
  const [shop, setShop] = useState<any>(null);
  const qrContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiFetch<{ shop: any }>('/api/seller/shop')
      .then((res) => setShop(res.shop))
      .catch(() => {});
  }, []);

  if (!shop) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-gray-500">
        Đang tải Poster QR của Đại lý...
      </div>
    );
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://choxa.vn';
  const qrUrl = `${origin}/shop/${shop.id}?ref=qr_store&voucher=CHAOXOM`;

  const downloadPng = () => {
    const canvas = qrContainerRef.current?.querySelector('canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `poster-qr-${shop.slug || shop.id}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="min-h-screen bg-gray-100 py-6 px-4">
      {/* Toolbar (hidden when printing) */}
      <div className="max-w-2xl mx-auto mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to="/seller" className="text-xs font-bold text-gray-700 hover:text-[#ee4d2d] flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> Quay lại Kênh Đại Lý
        </Link>
        <div className="flex items-center gap-2 flex-wrap">
          <ThemeToggle variant="surface" showLabel />
          <span className="text-xs bg-white px-3 py-1.5 rounded border font-semibold">
            Lượt quét QR: <strong className="text-[#ee4d2d]">{shop.qrScansCount || 0}</strong> • Đơn từ QR:{' '}
            <strong className="text-emerald-700">{shop.qrOrdersCount || 0}</strong>
          </span>
          <button
            onClick={downloadPng}
            className="border border-[#ee4d2d] text-[#ee4d2d] bg-white px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Tải QR PNG
          </button>
          <button
            onClick={() => window.print()}
            className="bg-[#ee4d2d] hover:bg-[#d73211] text-white px-4 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> In Poster A4 / A5
          </button>
        </div>
      </div>

      {/* Printable A4/A5 Counter Poster (viewport-fitted on Mobile, crisp A4/A5 on print) */}
      <div className="print-preserve-light w-full max-w-[560px] mx-auto bg-white rounded-2xl shadow-xl overflow-hidden border-4 border-[#ee4d2d] print:shadow-none print:border-4 print:rounded-none">
        <div className="shopee-gradient text-white text-center px-4 sm:px-6 py-5 sm:py-6">
          <div className="inline-flex items-center gap-1.5 bg-white/20 px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-yellow-200 shrink-0" /> ĐẶT HÀNG ONLINE — GIAO NHANH 15 PHÚT
          </div>
          <h1 className="text-xl sm:text-3xl font-black uppercase tracking-tight">
            {shop.name}
          </h1>
          <p className="text-xs text-white/95 flex items-center justify-center gap-1 mt-1.5">
            <MapPin className="w-3.5 h-3.5 shrink-0" /> {shop.addressDetail}
          </p>
        </div>

        <div className="p-4 sm:p-6 text-center space-y-4 sm:space-y-5">
          <div className="bg-amber-50 border-2 border-dashed border-[#ee4d2d] rounded-xl p-3">
            <div className="text-xs font-bold text-gray-700">QUÀ TẶNG KHÁCH HÀNG QUÉT MÃ TẠI QUẦY</div>
            <div className="text-xl font-black text-[#ee4d2d] mt-0.5">
              GIẢM NGAY 12.000₫ + TẶNG 500 XU
            </div>
            <div className="text-xs text-gray-600 mt-0.5">
              Nhập mã: <strong className="font-mono bg-white px-2 py-0.5 rounded border">CHAOXOM</strong>
            </div>
          </div>

          <div
            ref={qrContainerRef}
            className="inline-block p-4 bg-white rounded-2xl border-4 border-gray-900 shadow-inner"
          >
            <QRCodeCanvas
              value={qrUrl}
              size={220}
              level="H"
              includeMargin
              fgColor="#111827"
            />
          </div>

          <div className="text-[11px] font-mono text-gray-500 break-all px-4">{qrUrl}</div>

          {/* 3-Step Guide */}
          <div className="grid grid-cols-3 gap-2 pt-3 border-t text-center">
            <div className="bg-orange-50 rounded-lg p-2.5">
              <div className="w-6 h-6 rounded-full bg-[#ee4d2d] text-white font-black text-xs flex items-center justify-center mx-auto mb-1">
                1
              </div>
              <div className="text-[11px] font-bold text-gray-800">Mở Camera / Zalo Quét Mã QR</div>
            </div>
            <div className="bg-orange-50 rounded-lg p-2.5">
              <div className="w-6 h-6 rounded-full bg-[#ee4d2d] text-white font-black text-xs flex items-center justify-center mx-auto mb-1">
                2
              </div>
              <div className="text-[11px] font-bold text-gray-800">Chọn Gạo, Sữa, Tạp Hóa Cần Mua</div>
            </div>
            <div className="bg-orange-50 rounded-lg p-2.5">
              <div className="w-6 h-6 rounded-full bg-[#ee4d2d] text-white font-black text-xs flex items-center justify-center mx-auto mb-1">
                3
              </div>
              <div className="text-[11px] font-bold text-gray-800">Shipper Xã Giao Tận Cổng 15 Phút</div>
            </div>
          </div>

          <div className="text-[10px] text-gray-400 pt-2 flex items-center justify-center gap-1">
            <QrCode className="w-3.5 h-3.5" /> Hỗ trợ bởi Nền tảng Chợ Xã — Shopee Địa Phương
          </div>
        </div>
      </div>
    </div>
  );
}
