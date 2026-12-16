import React, { useEffect, useState } from 'react';
import { Crown, QrCode, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ResponsiveModal } from './ResponsiveModal';
import { apiFetch } from '../lib/api';
import { formatVnd } from '../lib/format';

export function UpgradePlanModal({
  open,
  onClose,
  reasonMessage,
  currentUsed,
  currentLimit,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  reasonMessage?: string;
  currentUsed?: number;
  currentLimit?: number;
  onSuccess?: () => void;
}) {
  const [plans, setPlans] = useState<any[]>([]);
  const [currentPlanId, setCurrentPlanId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [qrData, setQrData] = useState<{
    transferContent: string;
    amount: number;
    vietQrUrl: string;
    planName: string;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      setQrData(null);
      return;
    }
    setLoading(true);
    apiFetch<any>('/api/seller/plans')
      .then((res) => {
        setPlans(res.plans || []);
        setCurrentPlanId(res.shop?.planId ?? null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  const handleBuyPlan = async (plan: any) => {
    try {
      const res = await apiFetch<any>('/api/seller/transactions', {
        method: 'POST',
        body: JSON.stringify({ txType: 'SUBSCRIPTION', planId: plan.id }),
      });
      setQrData({
        transferContent: res.transaction.transferContent,
        amount: res.transaction.amount,
        vietQrUrl: res.vietQrUrl,
        planName: plan.name,
      });
      onSuccess?.();
    } catch (err: any) {
      alert(err?.message || 'Không thể tạo mã thanh toán VietQR');
    }
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title="Nâng Cấp Gói Cước Đại Lý"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        {reasonMessage && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-red-900">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-sm">Đã chạm giới hạn gói cước hiện tại</div>
              <p className="mt-0.5">{reasonMessage}</p>
              {currentLimit !== undefined && currentLimit !== -1 && (
                <div className="mt-1 font-bold text-red-700">
                  Mức sử dụng: {currentUsed ?? currentLimit} / {currentLimit} sản phẩm
                </div>
              )}
            </div>
          </div>
        )}

        {qrData ? (
          <div className="bg-orange-50 border-2 border-[#ee4d2d] rounded-xl p-5 text-center space-y-3">
            <div className="font-black text-base text-[#ee4d2d] flex items-center justify-center gap-1.5">
              <QrCode className="w-5 h-5" /> Quét VietQR nâng cấp {qrData.planName}
            </div>
            <img
              src={qrData.vietQrUrl}
              alt="VietQR"
              className="w-56 mx-auto rounded-xl border-2 border-white shadow"
            />
            <div className="text-xs space-y-1">
              <div>
                Số tiền: <strong className="text-base text-[#ee4d2d]">{formatVnd(qrData.amount)}</strong>
              </div>
              <div>
                Nội dung CK:{' '}
                <strong className="font-mono bg-white px-2 py-0.5 rounded border text-[#ee4d2d]">
                  {qrData.transferContent}
                </strong>
              </div>
              <p className="text-gray-600 pt-1">
                Hệ thống tự động kích hoạt gói ngay sau khi nhận chuyển khoản (Webhook SePay/Casso) hoặc Admin duyệt!
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] bg-[#ee4d2d] text-white px-6 py-2 rounded-lg text-xs font-bold cursor-pointer"
            >
              Đã chuyển khoản — Đóng cửa sổ
            </button>
          </div>
        ) : loading ? (
          <div className="py-8 text-center text-xs text-gray-500">Đang tải bảng gói cước...</div>
        ) : (
          <div className="grid sm:grid-cols-3 gap-3">
            {plans.map((pl) => {
              const isCurrent = pl.id === currentPlanId;
              const maxStaff = pl.tierLevel >= 2 ? 5 : pl.tierLevel === 1 ? 2 : 0;
              return (
                <div
                  key={pl.id}
                  className={`rounded-xl p-4 border-2 flex flex-col justify-between ${
                    pl.tierLevel === 2
                      ? 'border-[#ee4d2d] bg-orange-50/40 shadow-sm'
                      : pl.tierLevel === 1
                        ? 'border-amber-400 bg-white'
                        : 'border-gray-200 bg-gray-50/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-sm text-gray-900">{pl.name}</span>
                      {isCurrent && (
                        <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded">
                          Đang dùng
                        </span>
                      )}
                    </div>
                    <div className="text-xl font-black text-[#ee4d2d] my-2">
                      {formatVnd(pl.priceMonthly)}
                      <span className="text-[11px] font-normal text-gray-500">/tháng</span>
                    </div>
                    <ul className="text-xs space-y-1.5 text-gray-700">
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          Tối đa:{' '}
                          <strong>
                            {pl.maxProducts === -1 ? 'Không giới hạn SP' : `${pl.maxProducts} SP`}
                          </strong>
                        </span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          Đẩy Top SEO: <strong>{pl.boostCreditsIncluded} lượt</strong>
                        </span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          Broadcast Xã: <strong>{pl.broadcastCreditsIncluded || 0} lượt</strong>
                        </span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          Nhân viên phụ: <strong>{maxStaff} tài khoản</strong>
                        </span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          Flash Sale &amp; Đa sàn:{' '}
                          <strong>{pl.tierLevel >= 1 ? 'Mở khóa' : 'Không'}</strong>
                        </span>
                      </li>
                    </ul>
                  </div>

                  {pl.priceMonthly > 0 ? (
                    <button
                      type="button"
                      onClick={() => handleBuyPlan(pl)}
                      className="mt-4 w-full min-h-[42px] bg-[#ee4d2d] hover:bg-[#d73211] text-white font-bold py-2 rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Crown className="w-3.5 h-3.5" /> Nâng Cấp VietQR 1 Chạm
                    </button>
                  ) : (
                    <div className="mt-4 text-center text-[11px] text-gray-400 font-semibold py-2">
                      Gói mặc định miễn phí
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ResponsiveModal>
  );
}
