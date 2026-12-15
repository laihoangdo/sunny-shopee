import React, { useEffect, useRef, useState } from 'react';
import { ScanBarcode, X, Search } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { apiFetch } from '../lib/api';

const SAMPLE_BARCODES = [
  { code: '8934563138165', label: 'Mì Hảo Hảo' },
  { code: '8935217400018', label: 'Sữa TH True Milk' },
  { code: '8934588012112', label: 'Coca-Cola 24 lon' },
  { code: '8936017360015', label: 'Nước Mắm Nam Ngư' },
  { code: '8934868151111', label: 'Nước Giặt OMO' },
  { code: '8936079120012', label: 'Gạo ST25 5kg' },
];

export function BarcodeScannerModal({
  onSelect,
  onClose,
}: {
  onSelect: (item: {
    barcode: string;
    name: string;
    categoryId: number;
    imageUrl: string;
    description: string;
    suggestedPrice: number;
  }) => void;
  onClose: () => void;
}) {
  const [manualCode, setManualCode] = useState('');
  const [error, setError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const lookupBarcode = async (code: string) => {
    setError('');
    try {
      const res = await apiFetch<{ item: any }>(
        `/api/catalog/barcode/${encodeURIComponent(code.trim())}`
      );
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop().catch(() => {});
      }
      onSelect(res.item);
    } catch (err: any) {
      setError(err?.message || `Không tìm thấy mã vạch ${code}`);
    }
  };

  useEffect(() => {
    const elId = 'choxa-barcode-reader';
    const scanner = new Html5Qrcode(elId);
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 120 } },
        (decodedText) => {
          lookupBarcode(decodedText);
        },
        () => {}
      )
      .then(() => setCameraActive(true))
      .catch(() => {
        setCameraActive(false);
      });

    return () => {
      if (scanner.isScanning) {
        scanner.stop().catch(() => {});
      }
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end md:items-center justify-center md:p-4">
      <div className="bg-white rounded-t-2xl md:rounded-xl max-w-md w-full p-4 sm:p-5 pb-safe space-y-3 max-h-[92dvh] overflow-y-auto animate-sheet-up md:animate-none">
        <div className="md:hidden flex justify-center pb-1">
          <div className="w-10 h-1.5 rounded-full bg-gray-300" />
        </div>
        <div className="flex items-center justify-between border-b pb-2">
          <h3 className="font-bold text-sm flex items-center gap-1.5 text-[#ee4d2d]">
            <ScanBarcode className="w-5 h-5" /> Quét Mã Vạch Đăng Sản Phẩm Siêu Tốc
          </h3>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-gray-400 hover:text-gray-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          id="choxa-barcode-reader"
          className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-gray-900 flex items-center justify-center text-xs text-gray-400 text-center p-3"
        >
          {!cameraActive && 'Đưa mã vạch vào camera hoặc nhập / chọn mã mẫu bên dưới'}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualCode.trim()) lookupBarcode(manualCode);
          }}
          className="flex gap-2"
        >
          <input
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Nhập mã vạch (VD: 8934563138165)"
            className="flex-1 border rounded px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="bg-[#ee4d2d] text-white px-3 py-2 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" /> Tra cứu
          </button>
        </form>

        {error && <div className="text-xs text-red-600 bg-red-50 p-2 rounded">{error}</div>}

        <div>
          <div className="text-[11px] font-semibold text-gray-500 mb-1.5">
            Quét nhanh mã vạch mẫu (Master Catalog):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_BARCODES.map((b) => (
              <button
                key={b.code}
                type="button"
                onClick={() => lookupBarcode(b.code)}
                className="text-[11px] bg-orange-50 border border-orange-200 text-[#ee4d2d] px-2 py-1 rounded hover:bg-orange-100 cursor-pointer"
              >
                {b.label} ({b.code.slice(-4)})
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
