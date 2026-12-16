export function formatVnd(amount: number | null | undefined): string {
  const val = Number(amount || 0);
  return `${val.toLocaleString('vi-VN')}₫`;
}

export function formatTime(ts: number | null | undefined): string {
  if (!ts) return '';
  return new Date(ts).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
}

export function calcDiscountPercent(price: number, originalPrice?: number | null): number {
  if (!originalPrice || originalPrice <= price) return 0;
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}

export function formatDistance(km: number | null | undefined): string {
  if (km === null || km === undefined || Number.isNaN(km)) return '';
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))}m`;
  return `${km.toFixed(1)} km`;
}

export function googleMapsDirUrl(lat?: number | null, lng?: number | null): string {
  if (!lat || !lng) return 'https://www.google.com/maps';
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export const ORDER_STATUS_META: Record<
  string,
  { label: string; color: string }
> = {
  PENDING: { label: 'Chờ xác nhận', color: 'bg-amber-100 text-amber-800' },
  PREPARING: { label: 'Đang chuẩn bị hàng', color: 'bg-blue-100 text-blue-800' },
  WAITING_DRIVER: { label: 'Đang gọi Shipper Xã', color: 'bg-purple-100 text-purple-800' },
  SHIPPING: { label: 'Đang giao hàng', color: 'bg-indigo-100 text-indigo-800' },
  COMPLETED: { label: 'Hoàn thành', color: 'bg-emerald-100 text-emerald-800' },
  CANCELLED: { label: 'Đã hủy', color: 'bg-gray-200 text-gray-700' },
  DISPUTED: { label: 'Đang khiếu nại', color: 'bg-red-100 text-red-700' },
};
