import React, { useState } from 'react';
import { X, Trash2, CreditCard, ShoppingBag, MapPin, Sparkles, Star, Ticket, Clock, AlertCircle, RefreshCw } from 'lucide-react';
import { CartItem, User } from '../types';
import { PickupSlot } from '../domain/types';
import { formatThaiServiceDate } from '../domain/date';
import { useTranslation, Language } from '../utils/lang';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: CartItem[];
  onRemoveItem: (cartItemId: string) => void;
  onCheckout: (
    deliveryType: 'pickup' | 'delivery',
    deliveryLocation?: string,
    deliveryFee?: number,
    appliedCouponId?: string,
    pointsUsed?: number,
    slotId?: string
  ) => void;
  language: Language;
  currentUser: User | null;
  competitionDemoMode?: boolean;
  serviceDate?: string;
  slots?: PickupSlot[];
  selectedSlotId?: string;
  onSelectSlot?: (slotId: string) => void;
  onRefreshSlots?: () => void;
  isSubmittingBooking?: boolean;
  checkoutError?: string | null;
  onClearCheckoutError?: () => void;
}

const CAMPUS_LOCATIONS = {
  th: [
    'ตึกบริหารธุรกิจ ชั้น 1 โซนใต้ตึก',
    'ตึกวิศวกรรมศาสตร์ ชั้น 2 ห้อง 204',
    'คณะพยาบาลศาสตร์ ห้องพักอาจารย์',
    'หอสมุดกลาง ชั้น 2 โซนพักผ่อน',
    'หอพักนักศึกษา อาคาร A ห้อง 305'
  ],
  en: [
    'Business Admin Bldg, 1st Fl Lobby',
    'Engineering Bldg, 2nd Fl Rm 204',
    'Nursing Faculty, Teacher Lounge',
    'Central Library, 2nd Fl Social Zone',
    'Student Dorm A, Rm 305'
  ],
  zh: [
    '工商管理大楼 1楼大厅',
    '工程学院大楼 2楼 204教室',
    '护理学院 教师办公室',
    '中央图书馆 2楼休闲区',
    '学生宿舍 A栋 305寝室'
  ]
};

export default function CartDrawer({
  isOpen,
  onClose,
  cartItems,
  onRemoveItem,
  onCheckout,
  language,
  currentUser,
  competitionDemoMode = false,
  serviceDate = '2026-12-21',
  slots = [],
  selectedSlotId = '',
  onSelectSlot,
  onRefreshSlots,
  isSubmittingBooking = false,
  checkoutError = null,
  onClearCheckoutError
}: CartDrawerProps) {
  const { t, translateData } = useTranslation(language);

  // Delivery State
  const [deliveryType, setDeliveryType] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryLocation, setDeliveryLocation] = useState<string>('');
  const [localError, setLocalError] = useState<string | null>(null);

  // Points & Coupons State
  const [appliedCouponId, setAppliedCouponId] = useState<string | null>(null);
  const [usePoints, setUsePoints] = useState<boolean>(false);

  if (!isOpen) return null;

  const itemsAmount = cartItems.reduce((sum, item) => {
    const basePrice = item.menuItem.price;
    const optionsPrice = item.selectedOptions.reduce((oSum, opt) => oSum + opt.price, 0);
    return sum + (basePrice + optionsPrice) * item.quantity;
  }, 0);

  const totalPortions = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const uniqueCartStalls = Array.from(new Set(cartItems.map((ci) => ci.menuItem.stallName)));
  const hasMultipleStalls = uniqueCartStalls.length > 1;

  const effectiveDeliveryType = competitionDemoMode ? 'pickup' : deliveryType;
  const deliveryFee = effectiveDeliveryType === 'delivery' ? 15 : 0;
  const subtotal = itemsAmount + deliveryFee;

  // Coupons / Vouchers List
  const availableCoupons = currentUser?.coupons?.filter(c => !c.used) || [];
  const selectedCoupon = availableCoupons.find(c => c.id === appliedCouponId);
  const couponDiscount = competitionDemoMode ? 0 : (selectedCoupon ? selectedCoupon.value : 0);

  // After coupon discount
  const remainingAfterCoupon = Math.max(0, subtotal - couponDiscount);

  // Points Discount (10 points = 1 Baht)
  const maxPointsPossible = Math.min(currentUser?.points || 0, Math.floor(remainingAfterCoupon * 10));
  const pointsToUse = !competitionDemoMode && usePoints ? maxPointsPossible : 0;
  const pointsDiscount = pointsToUse / 10;

  // Final Total
  const totalAmount = Math.max(0, remainingAfterCoupon - pointsDiscount);

  const selectedSlot = slots.find((s) => s.slotId === selectedSlotId);
  const suggestedOpenSlot = slots.find((s) => s.available >= Math.max(1, totalPortions));

  const handleCheckoutClick = () => {
    setLocalError(null);
    if (onClearCheckoutError) onClearCheckoutError();

    if (competitionDemoMode) {
      if (hasMultipleStalls) {
        setLocalError('การจองรอบรับอาหารล่วงหน้ากรุณาเลือกรายการจาก 1 ร้านค้าต่อ 1 คิวจอง');
        return;
      }
      if (!selectedSlotId) {
        setLocalError('กรุณาเลือกช่วงเวลารับอาหาร 10 นาทีที่ยังเปิดรับจอง');
        return;
      }
      if (selectedSlot && selectedSlot.available < totalPortions) {
        setLocalError(
          `รอบเวลา ${selectedSlot.label} เหลือโควตา ${selectedSlot.available} จาน ไม่เพียงพอสำหรับ ${totalPortions} จาน${
            suggestedOpenSlot ? ` (แนะนำรอบ ${suggestedOpenSlot.startTime} น.)` : ''
          }`
        );
        return;
      }
      onCheckout('pickup', undefined, 0, undefined, undefined, selectedSlotId);
      return;
    }

    if (effectiveDeliveryType === 'delivery' && !deliveryLocation.trim()) {
      setLocalError(
        language === 'th'
          ? 'กรุณาระบุสถานที่จัดส่งภายใน ม.วงษ์ชวลิตกุล'
          : language === 'zh'
          ? '请填写翁大校内配送地点'
          : 'Please specify delivery location inside VU Campus'
      );
      return;
    }
    onCheckout(
      effectiveDeliveryType,
      effectiveDeliveryType === 'delivery' ? deliveryLocation.trim() : undefined,
      deliveryFee,
      appliedCouponId || undefined,
      pointsToUse || undefined
    );
  };

  const currentPresets = CAMPUS_LOCATIONS[language] || CAMPUS_LOCATIONS.th;
  const activeError = checkoutError || localError;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/60 backdrop-blur-sm flex justify-end">
      {/* Absolute background click listener to close */}
      <div className="absolute inset-0" onClick={onClose}></div>

      {/* Drawer content panel */}
      <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-300">
        
        {/* Drawer Header */}
        <div className="p-5 border-b border-orange-100 flex items-center justify-between bg-orange-500 text-white relative">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-white" />
            <h2 className="text-lg font-bold tracking-tight">
              {competitionDemoMode ? 'ยืนยันจองรอบรับอาหาร' : t('cart.title')}
            </h2>
          </div>
          <button
            id="btn-close-cart"
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart items list & slot/delivery configs */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {cartItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-3.5">
              <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center text-3xl">
                🍲
              </div>
              <div>
                <h3 className="font-bold text-slate-700">{t('cart.empty')}</h3>
                <p className="text-xs text-slate-400 max-w-xs mt-1">
                  {t('cart.empty_desc')}
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Item List */}
              <div className="space-y-3.5">
                {cartItems.map((item) => {
                  const basePrice = item.menuItem.price;
                  const optionsPrice = item.selectedOptions.reduce((sum, opt) => sum + opt.price, 0);
                  const itemTotal = (basePrice + optionsPrice) * item.quantity;

                  return (
                    <div
                      key={item.id}
                      id={`cart-item-${item.id}`}
                      className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex gap-3.5 relative hover:border-slate-200 transition-all"
                    >
                      <img
                        src={item.menuItem.image}
                        alt={translateData(item.menuItem.name)}
                        className="w-16 h-16 rounded-xl object-cover shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <div className="flex-1 min-w-0 pr-6 space-y-1">
                        <h4 className="font-bold text-slate-800 text-xs sm:text-sm truncate">
                          {translateData(item.menuItem.name)}
                        </h4>
                        <span className="text-[10px] text-slate-400 font-medium block">
                          {translateData(item.menuItem.stallName)}
                        </span>

                        {/* Selected Options */}
                        {item.selectedOptions.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {item.selectedOptions.map((opt) => (
                              <span
                                key={opt.name}
                                className="bg-orange-50 text-orange-600 border border-orange-100 text-[10px] px-1.5 py-0.5 rounded font-medium"
                              >
                                {translateData(opt.name)} {opt.price > 0 ? `(+฿${opt.price})` : ''}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Note */}
                        {item.notes && (
                          <div className="mt-1 space-y-1">
                            <p className="text-[11px] text-orange-600 bg-orange-50 px-2 py-0.5 rounded italic inline-block">
                              💡 {item.notes}
                            </p>
                            {item.translatedNote && (
                              <p className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-semibold">
                                🇹🇭 {language === 'th' ? 'แปลให้ครัว:' : language === 'zh' ? '厨师泰语备注:' : 'Thai for chef:'} {item.translatedNote}
                              </p>
                            )}
                            {item.noteAllergenAlert && (
                              <p className="text-[10px] text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded font-bold">
                                {item.noteAllergenAlert}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Qty & Price */}
                        <div className="flex items-center justify-between pt-1.5">
                          <span className="text-xs font-bold text-slate-500">
                            {t('cart.quantity')} {item.quantity} {language === 'th' ? 'จาน' : language === 'zh' ? '份' : 'dish(es)'}
                          </span>
                          <span className="text-xs font-bold text-orange-500 bg-white border border-slate-100 px-2.5 py-1 rounded-lg tabular-nums">
                            ฿{itemTotal}
                          </span>
                        </div>
                      </div>

                      {/* Remove Button */}
                      <button
                        id={`btn-remove-cart-${item.id}`}
                        onClick={() => onRemoveItem(item.id)}
                        className="absolute top-3 right-3 text-slate-300 hover:text-red-500 transition-colors p-1 rounded-lg hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Competition Demo Mode: 10-minute Pickup Slot Selector */}
              {competitionDemoMode ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-black text-orange-600 uppercase tracking-wider">
                        DEMO DATA · {formatThaiServiceDate(serviceDate)}
                      </p>
                      <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 flex items-center gap-1.5 mt-0.5">
                        <Clock className="w-4 h-4 text-orange-500" />
                        <span>เลือกช่วงเวลารับอาหาร (10 นาที/รอบ)</span>
                      </h4>
                    </div>
                    {onRefreshSlots && (
                      <button
                        type="button"
                        onClick={onRefreshSlots}
                        className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                        title="รีเฟรชโควตา"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {hasMultipleStalls ? (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-800">
                      พบเมนูจากหลายร้านในตะกร้า กรุณาจองทีละ 1 ร้านค้าเพื่อล็อกคิวผลิตตามกำลังร้านได้อย่างแม่นยำ
                    </div>
                  ) : slots.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">กำลังโหลดช่วงเวลารับอาหาร...</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {slots.map((slot) => {
                        const isFull = slot.available < totalPortions || slot.available === 0;
                        const isSelected = selectedSlotId === slot.slotId && !isFull;
                        return (
                          <button
                            key={slot.slotId}
                            id={`cart-slot-${slot.startTime.replace(':', '')}`}
                            type="button"
                            disabled={isFull}
                            onClick={() => {
                              setLocalError(null);
                              if (onClearCheckoutError) onClearCheckoutError();
                              if (onSelectSlot) onSelectSlot(slot.slotId);
                            }}
                            className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                              isFull
                                ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                : isSelected
                                ? 'bg-orange-500 border-orange-500 text-white shadow-sm cursor-pointer'
                                : 'bg-white border-slate-200 text-slate-800 hover:border-orange-300 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-extrabold tabular-nums">{slot.label}</span>
                            </div>
                            <div className="flex items-center justify-between text-[10px] font-bold tabular-nums mt-1">
                              <span className={isFull ? 'text-red-500' : isSelected ? 'text-orange-50' : 'text-emerald-700'}>
                                {isFull ? 'เต็มแล้ว' : `ว่าง ${slot.available}/${slot.preorderLimit}`}
                              </span>
                              <span className={isSelected ? 'text-orange-100' : 'text-slate-400'}>
                                จอง {slot.reservedWorkload}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {selectedSlot && selectedSlot.available === 0 && suggestedOpenSlot && (
                    <p className="text-[11px] font-semibold text-orange-700 bg-orange-50 border border-orange-200 rounded-xl px-3 py-2">
                      รอบ {selectedSlot.startTime} เต็มแล้ว แนะนำรอบถัดไปที่ว่าง: <strong>{suggestedOpenSlot.label}</strong> (ว่าง {suggestedOpenSlot.available})
                    </p>
                  )}

                  <div className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-xl p-2.5">
                    <strong>DEMO SIMULATION · ไม่มีการตัดเงินจริง</strong> — ระบบจะตรวจสอบโควตาช่วงเวลาแบบ Atomic และตัดสต็อกเฉพาะใน Demo Sandbox
                  </div>
                </div>
              ) : (
                /* Legacy Full Mode Delivery Settings Block */
                <div className="p-4 bg-orange-50/20 border border-orange-100 rounded-3xl space-y-4">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base">🛵</span>
                    <h4 className="font-extrabold text-xs sm:text-sm text-slate-800">{t('delivery.method')}</h4>
                  </div>

                  {/* Switcher Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      id="btn-delivery-type-pickup"
                      type="button"
                      onClick={() => setDeliveryType('pickup')}
                      className={`py-2.5 px-3 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all border ${
                        deliveryType === 'pickup'
                          ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{t('delivery.pickup')}</span>
                    </button>
                    <button
                      id="btn-delivery-type-carrier"
                      type="button"
                      onClick={() => setDeliveryType('delivery')}
                      className={`py-2.5 px-3 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all border ${
                        deliveryType === 'delivery'
                          ? 'bg-orange-500 text-white border-orange-500 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{t('delivery.carrier')}</span>
                    </button>
                  </div>

                  {/* Delivery Location Input if carrier is selected */}
                  {deliveryType === 'delivery' && (
                    <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-200 pt-1">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-500 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-orange-500" />
                          <span>{t('delivery.location')} <span className="text-red-500">*</span></span>
                        </label>
                        <input
                          id="input-delivery-location"
                          type="text"
                          required
                          value={deliveryLocation}
                          onChange={(e) => setDeliveryLocation(e.target.value)}
                          placeholder={t('delivery.location_placeholder')}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 text-xs sm:text-sm"
                        />
                      </div>

                      {/* Presets Grid */}
                      <div className="space-y-1.5">
                        <p className="text-[10px] text-slate-400 font-bold uppercase">
                          📍 {language === 'th' ? 'เลือกจุดส่งด่วน' : language === 'zh' ? '快速选择校内投递点' : 'Quick Landmark Preset'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {currentPresets.map((loc) => (
                            <button
                              key={loc}
                              type="button"
                              onClick={() => setDeliveryLocation(loc)}
                              className={`text-[10px] px-2.5 py-1 rounded-lg border font-medium transition-all ${
                                deliveryLocation === loc
                                  ? 'bg-orange-50 text-orange-700 border-orange-200 font-bold'
                                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {loc}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3 bg-white/70 border border-orange-100 rounded-xl flex items-start gap-2">
                        <Sparkles className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                        <p className="text-[10px] text-orange-700 leading-normal">
                          {t('delivery.carrier_tip')}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Inline error message (replaces window.alert) */}
              {activeError && (
                <div
                  id="cart-inline-error"
                  className="p-3 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-2 text-xs font-semibold text-red-700"
                >
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <span>{activeError}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Drawer Footer with calculation and submit */}
        {cartItems.length > 0 && (
          <div className="p-5 bg-slate-50 border-t border-slate-100 space-y-4">
            
            {/* Points & Coupons Checkout Section (legacy full mode only) */}
            {!competitionDemoMode && currentUser && (
              <div className="bg-white border border-slate-150 p-3.5 rounded-2xl space-y-2.5 shadow-xs">
                {availableCoupons.length > 0 ? (
                  <div className="space-y-1">
                    <label className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Ticket className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{language === 'th' ? 'เลือกคูปองส่วนลดที่มี' : 'Apply Redeemed Coupon'}</span>
                    </label>
                    <select
                      id="select-checkout-coupon"
                      value={appliedCouponId || ''}
                      onChange={(e) => setAppliedCouponId(e.target.value || null)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-emerald-500/10 focus:border-emerald-500 cursor-pointer"
                    >
                      <option value="">{language === 'th' ? '-- ไม่ใช้คูปอง --' : '-- No coupon --'}</option>
                      {availableCoupons.map(c => (
                        <option key={c.id} value={c.id}>
                          ฿{c.value} OFF (Code: {c.code})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <p className="text-[9px] text-slate-400 font-bold leading-normal italic">
                    💡 {language === 'th' ? 'คุณไม่มีคูปองที่แลกไว้ สามารถสะสมและแลกแต้มได้ที่ปุ่มแต้มด้านบน' : 'No coupons active. Redeem points in the Rewards center.'}
                  </p>
                )}

                {currentUser.points > 0 && (
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span>{language === 'th' ? 'ใช้แต้มสะสมลดราคา' : 'Pay with VU Points'}</span>
                      </div>
                      <p className="text-[9px] text-slate-400 font-bold">
                        {language === 'th' ? `คุณมี ${currentUser.points} แต้ม (ลดได้สูงสุด ฿${(maxPointsPossible / 10).toFixed(2)})` : `Balance: ${currentUser.points} pts (Max ฿${(maxPointsPossible / 10).toFixed(2)})`}
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer select-none">
                      <input
                        id="toggle-use-points"
                        type="checkbox"
                        checked={usePoints}
                        onChange={(e) => setUsePoints(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4.5 bg-slate-200 rounded-full peer peer-focus:ring-2 peer-focus:ring-orange-500/20 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-orange-500"></div>
                    </label>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-400">
                <span>{language === 'th' ? 'จำนวนรายการสั่งซื้อทั้งหมด' : language === 'zh' ? '合计项目数量' : 'Total Items'}</span>
                <span className="tabular-nums">{totalPortions} {language === 'th' ? 'จาน' : language === 'zh' ? '份' : 'portion(s)'}</span>
              </div>

              <div className="space-y-1 pt-1.5 border-t border-slate-200/40 mt-1">
                <div className="flex justify-between text-xs text-slate-500 tabular-nums">
                  <span>{language === 'th' ? 'ค่าอาหารทั้งหมด' : language === 'zh' ? '菜品小计' : 'Food Subtotal'}</span>
                  <span>฿{itemsAmount}</span>
                </div>
                {effectiveDeliveryType === 'delivery' && (
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>{t('delivery.fee')}</span>
                    <span className="text-orange-500 font-bold">+฿15</span>
                  </div>
                )}
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-xs text-emerald-600 font-bold">
                    <span>🎟️ {language === 'th' ? 'คูปองส่วนลด' : 'Coupon Discount'}</span>
                    <span>-฿{couponDiscount}</span>
                  </div>
                )}
                {pointsDiscount > 0 && (
                  <div className="flex justify-between text-xs text-amber-600 font-bold">
                    <span>🌟 {language === 'th' ? `ส่วนลดแต้ม (${pointsToUse} pts)` : `Points Discount (${pointsToUse} pts)`}</span>
                    <span>-฿{pointsDiscount.toFixed(2)}</span>
                  </div>
                )}
              </div>

              <div className="flex justify-between items-end border-t border-slate-200/60 pt-1.5 mt-1">
                <span className="text-sm font-bold text-slate-600">{t('cart.total_price')}</span>
                <span className="text-2xl font-black text-orange-500 tabular-nums">฿{totalAmount}</span>
              </div>
            </div>

            <button
              id="btn-cart-checkout"
              type="button"
              disabled={isSubmittingBooking || (competitionDemoMode && hasMultipleStalls)}
              onClick={handleCheckoutClick}
              className="w-full min-h-[48px] py-3.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-2xl font-extrabold flex items-center justify-center gap-2 shadow-lg transition-all text-sm sm:text-base hover:shadow-orange-500/25 active:scale-98 cursor-pointer"
            >
              <CreditCard className="w-5 h-5 text-white" />
              <span>
                {isSubmittingBooking
                  ? 'กำลังบันทึกคิว...'
                  : competitionDemoMode
                  ? `ยืนยันจองรอบ ${selectedSlot?.startTime || ''}`
                  : t('cart.checkout_btn')}
              </span>
            </button>
            <p className="text-[10px] text-center text-slate-400">
              {competitionDemoMode
                ? 'DEMO RESERVATION · ไม่มีการเรียกเก็บเงินจริง ใช้เพื่อสาธิตการจัดคิวและพยากรณ์ความต้องการ'
                : language === 'th'
                ? '*ส่งเสร็จอาหารจะส่งคิวไปยังร้านค้าทันที และจะได้รับเสียงเตือนเมื่อเสร็จสิ้น'
                : language === 'zh'
                ? '*下单后订单将即时发送到商家后厨，并在出餐时获得提示音通知'
                : '*Order is directly sent to cook. You will hear an alert sound when ready.'}
            </p>
          </div>
        )}

      </div>
    </div>
  );
}
