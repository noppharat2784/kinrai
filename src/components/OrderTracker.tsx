import React, { useState, useEffect } from 'react';
import { Clock, Check, QrCode, AlertCircle, Volume2, ArrowLeft, RefreshCw, XCircle } from 'lucide-react';
import { Order, OrderStatus, User } from '../types';
import { V6Reservation, V6ReservationStatus } from '../domain/v6Types';
import { formatBaht } from '../domain/v6Reservation';
import { formatThaiServiceDate } from '../domain/date';
import { generatePromptPayPayload, getQRCodeImageUrl } from '../utils/promptpay';
import { useTranslation, Language } from '../utils/lang';

interface OrderTrackerProps {
  activeOrder: Order | null;
  orderHistory: Order[];
  onCancelOrder: (orderId: string) => void;
  onSimulatePayment: (orderId: string) => void;
  onSimulatePickup: (orderId: string) => void;
  onCloseTracker: () => void;
  language: Language;
  currentUser: User | null;
  onOpenLogin: () => void;
  onPayViaWallet: (amount: number) => boolean;
  competitionDemoMode?: boolean;
  v6Reservations?: V6Reservation[];
  activeV6ReservationId?: string | null;
  onCancelV6Reservation?: (reservationId: string) => Promise<void> | void;
  onRefreshV6Reservations?: () => void;
  cancellingV6Id?: string | null;
}

const CARRIERS = [
  { name: 'นายพัชรพงษ์ จิตดี', dept: 'วิศวกรรมคอมพิวเตอร์ ปี 3', code: 'VU-67-1249' },
  { name: 'นางสาวศศิธร สุขใจ', dept: 'พยาบาลศาสตร์ ปี 2', code: 'VU-68-3015' },
  { name: 'นายมงคล แสนดี', dept: 'บริหารธุรกิจ ปี 4', code: 'VU-65-8842' },
  { name: 'นางสาววิภาพร อบอุ่น', dept: 'นิเทศศาสตร์ ปี 1', code: 'VU-69-0419' }
];

const getCarrierForOrder = (orderId: string) => {
  const seed = orderId.split('_')[1] || '0';
  const index = Math.abs(parseInt(seed) || 0) % CARRIERS.length;
  return CARRIERS[index];
};

export default function OrderTracker({
  activeOrder,
  orderHistory,
  onCancelOrder,
  onSimulatePayment,
  onSimulatePickup,
  onCloseTracker,
  language,
  currentUser,
  onOpenLogin,
  onPayViaWallet,
  competitionDemoMode = false,
  v6Reservations = [],
  activeV6ReservationId = null,
  onCancelV6Reservation,
  onRefreshV6Reservations,
  cancellingV6Id = null
}: OrderTrackerProps) {
  const { t, translateData } = useTranslation(language);
  const [secondsRemaining, setSecondsRemaining] = useState(15); // Auto payment count down for fun

  useEffect(() => {
    if (!activeOrder || activeOrder.paymentStatus !== 'pending_payment') return;
    setSecondsRemaining(15);
  }, [activeOrder?.id, activeOrder?.paymentStatus]);

  // Status mappings for Thai UI
  const getStatusLabel = (status: OrderStatus) => {
    switch (status) {
      case 'pending': 
        return language === 'th' ? 'รอดำเนินการ (รอร้านรับออเดอร์)' : 
               language === 'zh' ? '等待接单 (商家确认中)' : 
               'Pending (Waiting for Stall)';
      case 'cooking': 
        return language === 'th' ? 'กำลังปรุงสดๆ ร้อนๆ (Cooking)' : 
               language === 'zh' ? '后厨制作中 (Cooking)' : 
               'Now Cooking (Fresh)';
      case 'ready': 
        return language === 'th' ? 'ปรุงเสร็จแล้ว! มารับอาหารเลย' : 
               language === 'zh' ? '出餐完成！请凭号取餐' : 
               'Ready for Pickup!';
      case 'completed': 
        return language === 'th' ? 'รับประทานเรียบร้อย (เสร็จสิ้น)' : 
               language === 'zh' ? '订单已完成' : 
               'Completed';
      case 'cancelled': 
        return language === 'th' ? 'ยกเลิกคำสั่งซื้อ' : 
               language === 'zh' ? '订单已取消' : 
               'Cancelled';
      default: 
        return language === 'th' ? 'ไม่ทราบสถานะ' : 
               language === 'zh' ? '未知状态' : 
               'Unknown Status';
    }
  };

  const getStatusColor = (status: OrderStatus) => {
    switch (status) {
      case 'pending': return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'cooking': return 'bg-orange-100 text-orange-800 border-orange-200 animate-pulse';
      case 'ready': return 'bg-green-100 text-green-800 border-green-200 ring-2 ring-green-400';
      case 'completed': return 'bg-slate-100 text-slate-800 border-slate-200';
      case 'cancelled': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-slate-100 text-slate-800';
    }
  };

  // Compute standard payload for Vongchavalitkul Canteen Account
  // Target: KINRAI @ VU - Vongchavalitkul University (using a real PromptPay standard mobile mockup)
  const targetPromptPay = '0812345678'; 
  const promptPayPayload = activeOrder ? generatePromptPayPayload(targetPromptPay, activeOrder.totalAmount) : '';
  const qrImageUrl = getQRCodeImageUrl(promptPayPayload);

  return (
    <div className="py-2">
      <div className="space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0B1729]">
              {competitionDemoMode
                ? 'รายการจองของฉัน'
                : language === 'th'
                ? 'ติดตามคำสั่งซื้อและการจอง'
                : language === 'zh'
                ? '实时订单与排队追踪'
                : 'Order Tracking & Queue'}
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              {competitionDemoMode
                ? 'ตรวจสอบรหัสรับอาหาร ช่วงเวลา และสถานะล่าสุด'
                : language === 'th'
                ? 'KINRAI @ VU - โรงอาหาร มหาวิทยาลัยวงษ์ชวลิตกุล'
                : language === 'zh'
                ? 'KINRAI @ VU 翁查瓦里库大学食堂'
                : 'KINRAI @ VU - Vongchavalitkul University'}
            </p>
          </div>

          {competitionDemoMode && onRefreshV6Reservations && (
            <button
              id="btn-refresh-tracker-demo"
              type="button"
              onClick={onRefreshV6Reservations}
              className="min-h-[40px] px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-[#0B1729] hover:bg-[#F1F5F9] flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#F97316]" />
              <span>อัปเดตสถานะ</span>
            </button>
          )}
        </div>

        {/* V6.1 Reservations Panel */}
        {competitionDemoMode && (
          <div id="demo-reservations-tracker" className="space-y-4">
            {(() => {
              const sortedDemo = [...v6Reservations].sort((a, b) => {
                if (a.id === activeV6ReservationId) return -1;
                if (b.id === activeV6ReservationId) return 1;
                return Date.parse(b.createdAt) - Date.parse(a.createdAt);
              });
              const activeRes =
                sortedDemo.find((r) => r.id === activeV6ReservationId) ||
                sortedDemo.find((r) => r.status === 'confirmed' || r.status === 'ready') ||
                sortedDemo[0] ||
                null;

              if (!activeRes) {
                return (
                  <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 space-y-3">
                    <p className="text-base font-bold text-[#0B1729]">ยังไม่มีรายการจองในขณะนี้</p>
                    <p className="text-xs sm:text-sm text-[#64748B] max-w-sm mx-auto">
                      เลือกเมนูและช่วงเวลารับอาหารจากหน้าหลักเพื่อวางแผนมื้อเที่ยงล่วงหน้า
                    </p>
                    <button
                      type="button"
                      onClick={onCloseTracker}
                      className="min-h-[44px] px-5 py-2.5 bg-[#F97316] hover:bg-orange-600 text-white rounded-xl text-sm font-semibold cursor-pointer"
                    >
                      เลือกเมนูเปิดจอง
                    </button>
                  </div>
                );
              }

              const statusTextMap: Record<V6ReservationStatus, string> = {
                confirmed: 'ยืนยันการจองแล้ว',
                ready: 'อาหารพร้อมรับที่หน้าร้าน',
                collected: 'รับอาหารแล้ว',
                cancelled: 'ยกเลิกการจองแล้ว',
                no_show: 'ไม่ได้มารับตามเวลา',
              };

              const statusColorMap: Record<V6ReservationStatus, string> = {
                confirmed: 'text-[#F97316]',
                ready: 'text-emerald-700',
                collected: 'text-[#64748B]',
                cancelled: 'text-red-700',
                no_show: 'text-[#64748B]',
              };

              return (
                <>
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="bg-[#0B1729] text-white p-5 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-[#FFCC99]">
                          จ่ายเงินเมื่อรับอาหาร
                        </p>
                        <h3 className="text-lg font-bold">{activeRes.stallName}</h3>
                        <p className="text-xs sm:text-sm text-slate-300 tabular-nums">
                          {formatThaiServiceDate(activeRes.serviceDate)} · รับอาหาร {activeRes.slotLabel}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xs text-slate-300 block">รหัสอ้างอิง</span>
                        <span className="text-2xl font-bold text-[#F97316] tabular-nums">
                          {activeRes.referenceCode}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className={`text-sm font-bold ${statusColorMap[activeRes.status]}`}>
                          {statusTextMap[activeRes.status]}
                        </span>
                        <span className="text-sm text-[#0B1729] font-semibold tabular-nums">
                          {activeRes.quantity} จาน · {Math.round(activeRes.totalSatang / 100)} บาท
                        </span>
                      </div>

                      <div className="border-t border-slate-100 pt-3 flex justify-between text-sm">
                        <div>
                          <span className="font-semibold text-[#0B1729]">
                            {activeRes.menuNameSnapshot} × {activeRes.quantity}
                          </span>
                          {activeRes.note && (
                            <p className="text-xs text-[#64748B] mt-0.5">หมายเหตุ: {activeRes.note}</p>
                          )}
                        </div>
                        <span className="font-bold text-[#0B1729] tabular-nums">
                          {Math.round(activeRes.totalSatang / 100)} บาท
                        </span>
                      </div>

                      {activeRes.status === 'confirmed' && onCancelV6Reservation && (
                        <button
                          id={`btn-cancel-demo-res-${activeRes.id}`}
                          type="button"
                          disabled={cancellingV6Id === activeRes.id}
                          onClick={() => void onCancelV6Reservation(activeRes.id)}
                          className="w-full min-h-[44px] py-2.5 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-700 border border-red-200 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>
                            {cancellingV6Id === activeRes.id
                              ? 'กำลังยกเลิกการจอง...'
                              : 'ยกเลิกการจอง'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {sortedDemo.length > 1 && (
                    <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#0B1729]">
                          ประวัติรายการจอง ({sortedDemo.length})
                        </h3>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {sortedDemo.slice(0, 10).map((res) => (
                          <div key={res.id} className="py-3 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-sm">
                                <span className="font-bold text-[#0B1729] tabular-nums">{res.referenceCode}</span>
                                <span className="text-slate-300">·</span>
                                <span className="font-semibold text-[#F97316] tabular-nums">{res.slotLabel}</span>
                                <span className="text-slate-300">·</span>
                                <span className={`text-xs font-medium ${statusColorMap[res.status]}`}>
                                  {statusTextMap[res.status]}
                                </span>
                              </div>
                              <p className="text-xs text-[#64748B] truncate mt-0.5">
                                {res.menuNameSnapshot} × {res.quantity} · {res.stallName}
                              </p>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <span className="text-sm font-bold text-[#0B1729] tabular-nums">
                                {Math.round(res.totalSatang / 100)} บาท
                              </span>
                              {res.status === 'confirmed' && onCancelV6Reservation && (
                                <button
                                  type="button"
                                  disabled={cancellingV6Id === res.id}
                                  onClick={() => void onCancelV6Reservation(res.id)}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* 1. Active Order Panel (Legacy Firestore mode) */}
        {!competitionDemoMode && (
          <>
          {activeOrder ? (
          <div className="space-y-5">
            {/* If Payment is Pending, show QR Code Checkout card */}
            {activeOrder.paymentStatus === 'pending_payment' ? (
              <div
                id="promptpay-payment-card"
                className="bg-white rounded-3xl border border-orange-100 shadow-xl overflow-hidden animate-in fade-in zoom-in-95"
              >
                {/* PromptPay Official Header Banner */}
                <div className="bg-[#002060] p-4 text-center text-white relative">
                  <div className="absolute top-3 left-4 text-[10px] font-semibold bg-blue-800 text-blue-200 px-2 py-0.5 rounded-full uppercase tracking-wider">
                    Thai QR Payment
                  </div>
                  <h3 className="text-lg font-extrabold tracking-widest text-white">Prompt Pay</h3>
                  <p className="text-[10px] text-slate-200">
                    {language === 'th' ? 'พร้อมเพย์มิติใหม่ สะดวก รวดเร็ว ไร้เงินสด' : language === 'zh' ? '泰国标准快捷扫码 极速零现金订餐' : 'PromptPay QR Cashless Ordering'}
                  </p>
                </div>

                <div className="p-6 flex flex-col items-center text-center space-y-5">
                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-slate-400 block uppercase tracking-wider">
                      {language === 'th' ? 'บัญชีร้านค้าส่วนกลาง KINRAI @ VU' : language === 'zh' ? 'KINRAI @ VU 统一收款账户' : 'KINRAI @ VU Central Escrow Account'}
                    </span>
                    <h4 className="font-bold text-slate-800 text-sm sm:text-base">
                      KINRAI @ VU ({translateData(activeOrder.items[0]?.menuItem.stallName)})
                    </h4>
                  </div>

                  {/* QR Code Frame */}
                  <div className="relative p-4 bg-white border-4 border-orange-500 rounded-3xl shadow-md group">
                    <img
                      src={qrImageUrl}
                      alt="PromptPay QR Code"
                      className="w-52 h-52 sm:w-60 sm:h-60 object-contain"
                    />
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-white/95 rounded-2xl p-4">
                      <div className="text-xs text-slate-500 space-y-1">
                        <QrCode className="w-8 h-8 text-orange-600 mx-auto" />
                        <p className="font-bold text-orange-600">
                          {language === 'th' ? 'สแกนจ่ายสำเร็จ' : language === 'zh' ? '可真实付款' : 'Live Scan Support'}
                        </p>
                        <p className="text-[10px]">{t('tracker.simulated_scan_desc')}</p>
                      </div>
                    </div>
                  </div>

                  {/* Pricing Details */}
                  <div className="w-full bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-2.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-400 font-medium">
                        {language === 'th' ? 'หมายเลขอ้างอิงคิว' : language === 'zh' ? '排队凭证号' : 'Queue Reference ID'}
                      </span>
                      <span className="font-bold text-slate-700">{activeOrder.queueNumber}</span>
                    </div>
                    <div className="h-px bg-slate-200/60" />
                    <div className="flex justify-between items-end">
                      <span className="text-sm font-bold text-slate-500">{t('tracker.total_payment_due')}</span>
                      <span className="text-2xl font-black text-orange-500">฿{activeOrder.totalAmount}.00</span>
                    </div>
                  </div>

                  {/* VU Digital Wallet Payment Card */}
                  <div className="w-full p-5 bg-orange-50 border border-orange-200 rounded-2xl text-left space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="p-1.5 bg-orange-500 text-white rounded-lg text-xs">💳</span>
                        <h5 className="font-bold text-sm text-slate-800">{t('login.wallet')}</h5>
                      </div>
                      {currentUser && (
                        <span className="text-xs font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">
                          {t('login.balance_label')}: ฿{currentUser.balance.toFixed(2)}
                        </span>
                      )}
                    </div>

                    {currentUser ? (
                      currentUser.balance >= activeOrder.totalAmount ? (
                        <button
                          id="btn-pay-wallet"
                          onClick={() => {
                            const success = onPayViaWallet(activeOrder.totalAmount);
                            if (success) {
                              onSimulatePayment(activeOrder.id);
                            }
                          }}
                          className="w-full py-3 bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-extrabold rounded-xl flex items-center justify-center gap-1.5 shadow-md hover:shadow-orange-500/10 transition-all"
                        >
                          <span>⚡</span>
                          <span>{t('login.pay_wallet')}</span>
                        </button>
                      ) : (
                        <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-center">
                          <p className="text-[11px] text-red-600 font-bold">{t('login.insufficient')}</p>
                        </div>
                      )
                    ) : (
                      <button
                        id="btn-pay-wallet-login"
                        onClick={onOpenLogin}
                        className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all border border-slate-200"
                      >
                        <span>🔑</span>
                        <span>{t('login.not_logged_in')}</span>
                      </button>
                    )}
                    <p className="text-[9px] text-center text-slate-400">
                      {t('login.or_promptpay')}
                    </p>
                  </div>

                  {/* Simulation Helper */}
                  <div className="space-y-3.5 w-full">
                    <button
                      id="btn-pay-simulate"
                      onClick={() => onSimulatePayment(activeOrder.id)}
                      className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-extrabold flex items-center justify-center gap-2 shadow-lg hover:shadow-emerald-500/25 transition-all text-sm sm:text-base"
                    >
                      <Check className="w-5 h-5" />
                      <span>
                        {language === 'th' ? `จำลองสแกนจ่ายเงินเสร็จสิ้น (฿${activeOrder.totalAmount})` : 
                         language === 'zh' ? `模拟扫描并完成支付 (฿${activeOrder.totalAmount})` : 
                         `Simulate Approved QR Payment (฿${activeOrder.totalAmount})`}
                      </span>
                    </button>

                    <div className="flex items-center justify-center gap-2.5 text-xs text-slate-400">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>
                        {language === 'th' ? 'คลิกจำลองเพื่อชำระเงิน และฟังเสียงเตือนการทำรายการ' : 
                         language === 'zh' ? '点击模拟即可完成支付，后厨会立即收到订单并播放提示音' : 
                         'Click here to simulate the instant sandbox bank callback'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* If Paid, show real-time cooking/notification tracker */
              <div
                id="active-order-cooking-card"
                className="bg-white rounded-3xl border border-slate-100 shadow-xl overflow-hidden animate-in fade-in"
              >
                {/* Header Card */}
                <div className="bg-orange-500 p-5 text-white flex justify-between items-start">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-white uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full">
                      {t('tracker.status_success')}
                    </span>
                    <h3 className="text-lg font-black">{translateData(activeOrder.items[0]?.menuItem.stallName)}</h3>
                    <p className="text-xs text-orange-50">
                      {language === 'th' ? 'สั่งเมื่อ ' + new Date(activeOrder.createdAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.' : 
                       language === 'zh' ? '下单时间 ' + new Date(activeOrder.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : 
                       'Ordered at ' + new Date(activeOrder.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-orange-200 block">{t('tracker.queue_number')}</span>
                    <span className="text-3xl font-black text-white tracking-tight">{activeOrder.queueNumber}</span>
                  </div>
                </div>

                {/* Progress Steps */}
                <div className="p-6 space-y-6">
                  
                  {/* Visual Timeline Stepper */}
                  <div className="relative">
                    {/* Background Line */}
                    <div className="absolute left-[17px] top-4 bottom-4 w-1 bg-slate-100" />
                    
                    {/* Active Progress Overlay */}
                    <div
                      className="absolute left-[17px] top-4 w-1 bg-orange-500 transition-all duration-1000"
                      style={{
                        height: 
                          activeOrder.status === 'pending' ? '0%' :
                          activeOrder.status === 'cooking' ? '33%' :
                          activeOrder.status === 'ready' ? '66%' : '100%'
                      }}
                    />

                    {/* Step 1: Pending */}
                    <div className="flex items-start gap-4 relative z-10">
                      <div className={`w-9 h-9 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                        activeOrder.status === 'pending'
                          ? 'bg-orange-500 text-white border-orange-500 shadow-md scale-110'
                          : 'bg-emerald-500 text-white border-emerald-500'
                      }`}>
                        {activeOrder.status === 'pending' ? '⏳' : <Check className="w-4 h-4" />}
                      </div>
                      <div className="pt-1.5">
                        <h4 className={`text-sm font-bold ${activeOrder.status === 'pending' ? 'text-orange-500' : 'text-slate-500'}`}>
                          {t('tracker.order_received')}
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5">{t('tracker.order_received_desc')}</p>
                      </div>
                    </div>

                    {/* Step 2: Cooking */}
                    <div className="flex items-start gap-4 relative z-10 mt-6">
                      <div className={`w-9 h-9 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                        activeOrder.status === 'cooking'
                          ? 'bg-orange-500 text-white border-orange-500 shadow-md scale-110 animate-pulse'
                          : activeOrder.status === 'ready' || activeOrder.status === 'completed'
                          ? 'bg-emerald-500 text-white border-emerald-500'
                          : 'bg-white text-slate-300 border-slate-200'
                      }`}>
                        {activeOrder.status === 'cooking' ? '🔥' : activeOrder.status === 'ready' || activeOrder.status === 'completed' ? <Check className="w-4 h-4" /> : '2'}
                      </div>
                      <div className="pt-1.5">
                        <h4 className={`text-sm font-bold ${activeOrder.status === 'cooking' ? 'text-orange-500' : 'text-slate-500'}`}>
                          {t('tracker.cooking')}
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {language === 'th' ? `พ่อครัวร้าน ${translateData(activeOrder.items[0]?.menuItem.stallName)} กำลังปรุงอาหารจานร้อนของคุณ` :
                           language === 'zh' ? `商家 ${translateData(activeOrder.items[0]?.menuItem.stallName)} 正在后厨大火烹制您的佳肴` :
                           `Chef at ${translateData(activeOrder.items[0]?.menuItem.stallName)} is now cooking your fresh hot meal`}
                        </p>
                      </div>
                    </div>

                    {/* Step 3: Ready for pickup / Delivery */}
                    <div className="flex items-start gap-4 relative z-10 mt-6">
                      <div className={`w-9 h-9 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                        activeOrder.status === 'ready'
                          ? 'bg-emerald-500 text-white border-emerald-500 shadow-md scale-115 ring-4 ring-emerald-500/20'
                          : activeOrder.status === 'completed'
                          ? 'bg-emerald-500 text-white border-emerald-500'
                          : 'bg-white text-slate-300 border-slate-200'
                      }`}>
                        {activeOrder.deliveryType === 'delivery'
                          ? (activeOrder.status === 'ready' ? '🛵' : activeOrder.status === 'completed' ? <Check className="w-4 h-4" /> : '3')
                          : (activeOrder.status === 'ready' ? '🔔' : activeOrder.status === 'completed' ? <Check className="w-4 h-4" /> : '3')}
                      </div>
                      <div className="pt-1.5 flex-1">
                        <h4 className={`text-sm font-bold ${activeOrder.status === 'ready' ? 'text-emerald-600 font-extrabold' : 'text-slate-500'}`}>
                          {activeOrder.deliveryType === 'delivery' ? (
                            activeOrder.status === 'ready'
                              ? (language === 'th' ? 'ผู้รับหิ้วกำลังจัดส่งอาหาร 🛵' : language === 'zh' ? '帮带同学派送中 🛵' : 'Carrier is Delivering 🛵')
                              : (language === 'th' ? 'ส่งมอบอาหารสำเร็จ ✅' : language === 'zh' ? '配送完成 ✅' : 'Delivered Successfully ✅')
                          ) : (
                            t('tracker.ready_pickup')
                          )}
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {activeOrder.deliveryType === 'delivery' ? (
                            activeOrder.status === 'ready'
                              ? (language === 'th' ? `ผู้หิ้ว: ${getCarrierForOrder(activeOrder.id).name} (${getCarrierForOrder(activeOrder.id).dept}) กำลังเดินเท้านำส่งไปที่ ${activeOrder.deliveryLocation}` :
                                 language === 'zh' ? `帮带员: ${getCarrierForOrder(activeOrder.id).name} (${getCarrierForOrder(activeOrder.id).dept}) 正在配送至 ${activeOrder.deliveryLocation}` :
                                 `Carrier: ${getCarrierForOrder(activeOrder.id).name} (${getCarrierForOrder(activeOrder.id).dept}) is delivering to ${activeOrder.deliveryLocation}`)
                              : (language === 'th' ? `ส่งตรงถึงมือคุณที่ ${activeOrder.deliveryLocation} เรียบร้อยแล้ว` :
                                 language === 'zh' ? `已送达至指定地点 ${activeOrder.deliveryLocation}` :
                                 `Delivered to ${activeOrder.deliveryLocation}`)
                          ) : (
                            language === 'th' ? 'กรุณาแสดงหน้าจอนี้แก่พ่อครัวที่ช่องรับอาหารของร้านค้า' :
                            language === 'zh' ? '请前往相应窗口，向商家展示此排队凭证号领餐' :
                            'Please present this screen ticket to the counter staff to collect.'
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Estimated Time & Notifications Banner Alert */}
                  {activeOrder.status === 'ready' ? (
                    activeOrder.deliveryType === 'delivery' ? (
                      <div className="bg-orange-50 border-2 border-orange-500/20 p-4 rounded-2xl flex items-center gap-3 animate-bounce">
                        <span className="text-2xl">🛵</span>
                        <div className="text-xs text-slate-800 space-y-0.5 flex-1">
                          <p className="font-extrabold flex items-center gap-1 text-orange-600">
                            <Volume2 className="w-4 h-4 animate-ping text-orange-500" /> {language === 'th' ? 'ผู้หิ้วกำลังจัดส่งอาหารให้คุณ!' : language === 'zh' ? '帮带同学正在送餐中！' : 'Carrier is bringing your food!'}
                          </p>
                          <p className="text-slate-600">
                            {language === 'th' ? `คุณ ${getCarrierForOrder(activeOrder.id).name} (รหัส ${getCarrierForOrder(activeOrder.id).code}) ได้รับอาหารแล้วและกำลังนำไปส่งที่: ${activeOrder.deliveryLocation}` : 
                             language === 'zh' ? `同学 ${getCarrierForOrder(activeOrder.id).name} (学号 ${getCarrierForOrder(activeOrder.id).code}) 已取餐，正在派送至: ${activeOrder.deliveryLocation}` : 
                             `Student carrier ${getCarrierForOrder(activeOrder.id).name} (${getCarrierForOrder(activeOrder.id).code}) has collected your food and is delivering to: ${activeOrder.deliveryLocation}`}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-emerald-50 border-2 border-emerald-500/20 p-4 rounded-2xl flex items-center gap-3 animate-bounce">
                        <span className="text-2xl">🎉</span>
                        <div className="text-xs text-emerald-800 space-y-0.5">
                          <p className="font-bold flex items-center gap-1">
                            <Volume2 className="w-4 h-4 animate-ping" /> {language === 'th' ? 'อาหารร้อนพร้อมรับแล้ว!' : language === 'zh' ? '美味餐点已出锅！' : 'Freshly Cooked Meal Ready!'}
                          </p>
                          <p>
                            {language === 'th' ? `มารับอาหารได้ที่เคาน์เตอร์ ${translateData(activeOrder.items[0]?.menuItem.stallName)} ได้ทันที` : 
                             language === 'zh' ? `请立即前往 ${translateData(activeOrder.items[0]?.menuItem.stallName)} 柜台凭号取餐` : 
                             `Collect your meal at ${translateData(activeOrder.items[0]?.menuItem.stallName)} immediately.`}
                          </p>
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-orange-500" />
                        <span className="text-slate-500">{t('tracker.prep_time_est')}</span>
                      </div>
                      <span className="font-bold text-orange-500">~{activeOrder.items.reduce((s, i) => s + (i.menuItem.prepTime * i.quantity), 0)} {t('menu.prep_time')}</span>
                    </div>
                  )}

                  {/* Summary of Items */}
                  <div className="border-t border-slate-100 pt-4 space-y-3">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex justify-between">
                      <span>{language === 'th' ? 'รายการอาหารที่สั่ง' : language === 'zh' ? '订单明细列表' : 'Ordered Meal Details'}</span>
                      <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded-full text-slate-600">
                        {activeOrder.deliveryType === 'delivery' 
                          ? (language === 'th' ? '🛵 ระบบ VU หิ้วให้' : language === 'zh' ? '同学帮带' : 'VU Delivery')
                          : (language === 'th' ? '🚶 รับเองที่ร้าน' : language === 'zh' ? '自提' : 'Self Pickup')}
                      </span>
                    </h4>
                    {activeOrder.items.map((item) => (
                      <div key={item.id} className="flex justify-between items-start text-xs sm:text-sm">
                        <div>
                          <p className="font-bold text-slate-700">
                            {translateData(item.menuItem.name)} <span className="text-orange-500 font-black">x {item.quantity}</span>
                          </p>
                          {item.selectedOptions.length > 0 && (
                            <p className="text-[11px] text-slate-400">
                              {language === 'th' ? 'ตัวเลือก: ' : language === 'zh' ? '口味加料选择: ' : 'Custom Options: '}
                              {item.selectedOptions.map((o) => translateData(o.name)).join(', ')}
                            </p>
                          )}
                          {item.notes && (
                            <p className="text-[11px] text-orange-600 font-medium mt-0.5">💡 {t('cart.special_notes')} {item.notes}</p>
                          )}
                        </div>
                        <span className="font-semibold text-slate-600">
                          ฿{item.quantity * (item.menuItem.price + item.selectedOptions.reduce((su, o) => su + o.price, 0))}
                        </span>
                      </div>
                    ))}

                    {activeOrder.deliveryType === 'delivery' && (
                      <div className="flex justify-between items-center text-xs text-slate-500 pt-1">
                        <span>{language === 'th' ? 'ค่าธรรมเนียมหิ้ว (VU Carrier)' : language === 'zh' ? '帮带服务费' : 'VU Carrier Service Fee'}</span>
                        <span className="font-semibold text-slate-600">฿{activeOrder.deliveryFee || 15}</span>
                      </div>
                    )}

                    <div className="h-px bg-slate-100 pt-2" />
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-xs text-slate-500">{t('tracker.total_amount')}</span>
                      <span className="text-lg font-black text-orange-500">฿{activeOrder.totalAmount}</span>
                    </div>
                  </div>

                  {/* Pick up simulating button for students if it is ready */}
                  {activeOrder.status === 'ready' && (
                    <button
                      id="btn-simulate-pickup"
                      onClick={() => onSimulatePickup(activeOrder.id)}
                      className="w-full py-3.5 bg-orange-500 hover:bg-orange-600 text-white rounded-2xl font-extrabold flex items-center justify-center gap-1.5 text-xs sm:text-sm shadow-md active:scale-95 transition-all"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {activeOrder.deliveryType === 'delivery'
                          ? (language === 'th' ? 'ฉันได้รับอาหารจากผู้หิ้วแล้ว ✅' : language === 'zh' ? '我已收到帮带外卖 ✅' : 'I have received the food ✅')
                          : t('tracker.received_btn')}
                      </span>
                    </button>
                  )}

                  {/* Cancellation button (only when pending) */}
                  {activeOrder.status === 'pending' && (
                    <button
                      id="btn-cancel-order"
                      onClick={() => onCancelOrder(activeOrder.id)}
                      className="w-full py-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-xs font-semibold transition-colors"
                    >
                      {language === 'th' ? 'ยกเลิกคำสั่งซื้อจองอาหาร' : language === 'zh' ? '取消订餐预订' : 'Cancel Food Booking'}
                    </button>
                  )}

                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-6 text-center border border-slate-100 shadow-sm text-slate-400 space-y-2">
            <span className="text-3xl">🎫</span>
            <p className="text-sm font-semibold text-slate-600">
              {language === 'th' ? 'คุณไม่มีคิวสั่งอาหารที่กำลังดำเนินการอยู่' : language === 'zh' ? '您当前没有正在进行的排队订单' : 'No active order queues right now'}
            </p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {language === 'th' ? 'สั่งอาหารจานร้อนผ่านเมนูหลักด้านบน เมื่อชำระเงินแล้วจะปรากฏการติดตามคิวแบบเรียลไทม์ทันที!' :
               language === 'zh' ? '在主页菜单下单付款后，即可在这里实时查看大厨的烹饪状态和排队详情！' :
               'Browse food items above and check out to trace active kitchen updates here.'}
            </p>
            <button
              id="btn-back-to-menu-empty"
              onClick={onCloseTracker}
              className="mt-2 text-xs text-orange-500 font-bold hover:underline"
            >
              {t('tracker.back_to_menu')}
            </button>
          </div>
        )}

        {/* 2. Order History Panel */}
        <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-extrabold text-slate-800 text-sm sm:text-base flex items-center gap-1.5">
              <span>{language === 'th' ? '🧾 ประวัติการสั่งซื้ออาหารล่าสุด' : language === 'zh' ? '🧾 最近订单历史记录' : '🧾 Recent Ordering History'}</span>
              <span className="text-xs bg-slate-100 text-slate-500 font-normal px-2 py-0.5 rounded-full">
                {orderHistory.length} {language === 'th' ? 'ออเดอร์' : language === 'zh' ? '个订单' : 'order(s)'}
              </span>
            </h3>
          </div>

          {orderHistory.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">
              {language === 'th' ? 'ยังไม่เคยมีประวัติสั่งซื้อใน KINRAI @ VU' : language === 'zh' ? '您在 KINRAI @ VU 还没有订餐记录' : 'No previous orders at KINRAI @ VU'}
            </p>
          ) : (
            <div className="space-y-3 divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
              {orderHistory.map((order, index) => (
                <div
                  key={order.id}
                  className={`pt-3 flex justify-between items-start gap-2 ${index === 0 ? 'pt-0' : ''}`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-slate-700">{order.queueNumber}</span>
                      <span className={`text-[10px] border px-2 py-0.5 rounded font-semibold ${getStatusColor(order.status)}`}>
                        {getStatusLabel(order.status)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{translateData(order.items[0]?.menuItem.stallName)}</p>
                    <p className="text-[11px] text-slate-500 font-medium line-clamp-1">
                      {order.items.map((it) => `${translateData(it.menuItem.name)} (${it.quantity})`).join(', ')}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-extrabold text-slate-700 block">฿{order.totalAmount}</span>
                    <span className="text-[9px] text-slate-400">
                      {new Date(order.createdAt).toLocaleTimeString(language === 'th' ? 'th-TH' : language === 'zh' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit' })} {language === 'th' ? 'น.' : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>
          </>
        )}

      </div>
    </div>
  );
}
