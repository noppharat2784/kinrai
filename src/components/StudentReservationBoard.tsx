import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Bell,
  BellOff,
  CheckCircle2,
  AlertCircle,
  Search,
  MapPin,
  X,
} from 'lucide-react';
import { formatThaiServiceDate } from '../domain/date';
import { satangToBaht, timeToMinutes } from '../domain/v6Reservation';
import {
  EnrichedOfferWithSlots,
  V6PickupSlot,
  V6Reservation,
} from '../domain/v6Types';
import { createV6Reservation, toggleV6Waitlist } from '../utils/v6Client';
import FoodVisualThumb from './FoodVisualThumb';

interface StudentReservationBoardProps {
  mode: 'home' | 'discover';
  offers: EnrichedOfferWithSlots[];
  serviceDate: string;
  userId: string;
  isLoading: boolean;
  searchQuery: string;
  onSearchChange?: (q: string) => void;
  selectedStallId: string | null;
  onSelectStallId?: (stallId: string | null) => void;
  selectedDraftSlot?: { offerId: string; slotId: string } | null;
  onSelectDraftSlot?: (pair: { offerId: string; slotId: string } | null) => void;
  onRefreshOffers: () => Promise<void>;
  onReservationConfirmed: (reservation: V6Reservation) => void;
  onWaitlistUpdated: (message: string) => void;
  onNavigateToMyReservations?: () => void;
  onNavigateToDiscover?: () => void;
}

export default function StudentReservationBoard({
  mode,
  offers,
  serviceDate,
  userId,
  isLoading,
  searchQuery,
  onSearchChange,
  selectedStallId,
  onSelectStallId,
  selectedDraftSlot,
  onSelectDraftSlot,
  onRefreshOffers,
  onReservationConfirmed,
  onWaitlistUpdated,
  onNavigateToMyReservations,
  onNavigateToDiscover,
}: StudentReservationBoardProps) {
  const [maxBudgetBaht, setMaxBudgetBaht] = useState<number | null>(null);
  const [latestPickupTime, setLatestPickupTime] = useState<string | null>(null);
  const [onlyVerifiedNonSpicy, setOnlyVerifiedNonSpicy] = useState<boolean>(false);

  const [confirmingPair, setConfirmingPair] = useState<{
    offerId: string;
    slotId: string;
  } | null>(null);
  const [confirmedSuccessReservation, setConfirmedSuccessReservation] =
    useState<V6Reservation | null>(null);

  const [quantity, setQuantity] = useState<number>(1);
  const [note, setNote] = useState<string>('');
  const [clientRequestId, setClientRequestId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [busyWaitlistSlotId, setBusyWaitlistSlotId] = useState<string | null>(null);

  const activeSelection = confirmingPair || selectedDraftSlot || null;

  useEffect(() => {
    if (selectedDraftSlot) {
      setBookingError(null);
      setConfirmedSuccessReservation(null);
      setQuantity(1);
      setNote('');
      setClientRequestId(
        `req_${userId}_${selectedDraftSlot.slotId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
      );
    }
  }, [selectedDraftSlot?.offerId, selectedDraftSlot?.slotId, userId]);

  const uniqueStalls = useMemo(() => {
    const map = new Map<string, string>();
    offers.forEach((o) => map.set(o.offer.stallId, o.offer.stallName));
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [offers]);

  const filteredOffers = useMemo(() => {
    if (mode === 'home') {
      return offers;
    }

    const q = searchQuery.trim().toLowerCase();
    return offers
      .filter((entry) => {
        if (selectedStallId && entry.offer.stallId !== selectedStallId) return false;
        if (
          maxBudgetBaht !== null &&
          entry.offer.priceSatang > maxBudgetBaht * 100
        ) {
          return false;
        }
        if (onlyVerifiedNonSpicy && entry.offer.dietary.spicyLevel !== 'non_spicy') {
          return false;
        }
        if (q) {
          const hay = `${entry.offer.menuName} ${entry.offer.stallName} ${entry.offer.description || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (latestPickupTime) {
          const hasMatchingSlot = entry.slots.some(
            (s) => timeToMinutes(s.endTime) <= timeToMinutes(latestPickupTime)
          );
          if (!hasMatchingSlot) return false;
        }
        return true;
      })
      .map((entry) => ({
        ...entry,
        slots: latestPickupTime
          ? entry.slots.filter(
              (s) => timeToMinutes(s.endTime) <= timeToMinutes(latestPickupTime)
            )
          : entry.slots,
      }));
  }, [
    mode,
    offers,
    searchQuery,
    selectedStallId,
    maxBudgetBaht,
    latestPickupTime,
    onlyVerifiedNonSpicy,
  ]);

  const openConfirmModal = (offerId: string, slot: V6PickupSlot) => {
    setBookingError(null);
    setConfirmedSuccessReservation(null);
    setQuantity(1);
    setNote('');
    setClientRequestId(
      `req_${userId}_${slot.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    );
    const next = { offerId, slotId: slot.id };
    setConfirmingPair(next);
    onSelectDraftSlot?.(next);
  };

  const closeConfirmModal = () => {
    setConfirmingPair(null);
    setConfirmedSuccessReservation(null);
    onSelectDraftSlot?.(null);
    setBookingError(null);
  };

  const selectedOfferAndSlot = useMemo(() => {
    if (!activeSelection) return null;
    const entry = offers.find((o) => o.offer.id === activeSelection.offerId);
    const slot = entry?.slots.find((s) => s.id === activeSelection.slotId);
    if (!entry || !slot) return null;
    return { offer: entry.offer, slot };
  }, [activeSelection, offers]);

  const handleConfirmReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOfferAndSlot || isSubmitting) return;

    setIsSubmitting(true);
    setBookingError(null);
    const reqId =
      clientRequestId ||
      `req_${userId}_${selectedOfferAndSlot.slot.id}_${Date.now()}`;

    try {
      const res = await createV6Reservation({
        userId,
        offerId: selectedOfferAndSlot.offer.id,
        slotId: selectedOfferAndSlot.slot.id,
        quantity,
        clientRequestId: reqId,
        note: note.trim() || undefined,
        datasetMode: 'synthetic_demo',
      });
      setConfirmingPair(null);
      onSelectDraftSlot?.(null);
      await onRefreshOffers();
      setConfirmedSuccessReservation(res.reservation);
      onReservationConfirmed(res.reservation);
    } catch (err) {
      setBookingError(
        err instanceof Error ? err.message : 'ไม่สามารถยืนยันการจองได้ กรุณาลองใหม่'
      );
      await onRefreshOffers();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWaitlistToggle = async (slotId: string, currentlyWaitlisted: boolean) => {
    setBusyWaitlistSlotId(slotId);
    setBookingError(null);
    try {
      const action = currentlyWaitlisted ? 'withdraw' : 'opt_in';
      const res = await toggleV6Waitlist({
        userId,
        slotId,
        action,
        datasetMode: 'synthetic_demo',
      });
      await onRefreshOffers();
      onWaitlistUpdated(
        action === 'opt_in'
          ? `บันทึกความสนใจแล้ว ระบบจะแจ้งเตือนเมื่อร้านเปิดจองเพิ่ม (ผู้รอแจ้งเตือน ${res.activeInterestedUsers} คน)`
          : 'ยกเลิกการแจ้งเตือนรอบเวลานี้แล้ว'
      );
    } catch (err) {
      setBookingError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกการแจ้งเตือนได้'
      );
    } finally {
      setBusyWaitlistSlotId(null);
    }
  };

  const hasActiveFilters =
    mode === 'discover' &&
    Boolean(
      searchQuery.trim() ||
        selectedStallId ||
        maxBudgetBaht !== null ||
        latestPickupTime !== null ||
        onlyVerifiedNonSpicy
    );

  const handleClearFilters = () => {
    onSearchChange?.('');
    onSelectStallId?.(null);
    setMaxBudgetBaht(null);
    setLatestPickupTime(null);
    setOnlyVerifiedNonSpicy(false);
  };

  return (
    <div id="student-reservation-board" className="space-y-5">
      {/* Discover Mode Search & Manual Filters */}
      {mode === 'discover' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="search-menu-input"
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder="ค้นหาชื่อเมนู หรือร้านอาหาร..."
                className="w-full min-h-[46px] pl-10 pr-4 py-2 bg-[#F8FAFC] border border-slate-200 rounded-xl text-sm sm:text-base text-[#0B1729] placeholder:text-[#64748B] focus:bg-white focus:outline-none focus:border-[#F97316]"
              />
            </div>

            {uniqueStalls.length > 1 && onSelectStallId && (
              <select
                value={selectedStallId || ''}
                onChange={(e) => onSelectStallId(e.target.value || null)}
                className="min-h-[46px] px-4 py-2 bg-[#F8FAFC] border border-slate-200 rounded-xl text-sm font-semibold text-[#0B1729]"
              >
                <option value="">ทุกร้านค้า</option>
                {uniqueStalls.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {[
              { label: 'ทุกงบประมาณ', val: null },
              { label: 'ไม่เกิน 45 บาท', val: 45 },
              { label: 'ไม่เกิน 50 บาท', val: 50 },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={() => setMaxBudgetBaht(b.val)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  maxBudgetBaht === b.val
                    ? 'bg-[#0B1729] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:text-[#0B1729]'
                }`}
              >
                {b.label}
              </button>
            ))}

            {[
              { label: 'ทุกเวลา', val: null },
              { label: 'รับก่อน 12:15', val: '12:15' },
              { label: 'รับก่อน 12:30', val: '12:30' },
            ].map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => setLatestPickupTime(t.val)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  latestPickupTime === t.val
                    ? 'bg-[#F97316] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:text-[#0B1729]'
                }`}
              >
                {t.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setOnlyVerifiedNonSpicy((prev) => !prev)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                onlyVerifiedNonSpicy
                  ? 'bg-[#0B1729] text-white'
                  : 'bg-[#F1F5F9] text-[#475569] hover:text-[#0B1729]'
              }`}
            >
              ไม่เผ็ด
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="min-h-[38px] px-3 py-1.5 rounded-lg text-sm font-semibold text-[#F97316] hover:bg-[#FFCC99]/25 cursor-pointer whitespace-nowrap"
              >
                ล้างตัวกรอง
              </button>
            )}
          </div>
        </div>
      )}

      {/* Section Title for Meal Cards */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0B1729]">
            {mode === 'home' ? 'เมนูที่เปิดให้จอง' : 'รายการอาหารทั้งหมด'}
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            รอบวันที่ {formatThaiServiceDate(serviceDate)} · จ่ายเงินเมื่อรับอาหารที่หน้าร้าน
          </p>
        </div>

        {mode === 'home' && onNavigateToDiscover && (
          <button
            type="button"
            onClick={onNavigateToDiscover}
            className="text-sm font-semibold text-[#F97316] hover:underline whitespace-nowrap cursor-pointer"
          >
            ค้นหาและกรองทั้งหมด
          </button>
        )}
      </div>

      {/* Inline Booking Error (when modal isn't open) */}
      {bookingError && !selectedOfferAndSlot && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{bookingError}</span>
        </div>
      )}

      {/* Loading State */}
      {isLoading && offers.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden h-80"
            >
              <div className="w-full aspect-video bg-[#F1F5F9]" />
              <div className="p-4 space-y-3">
                <div className="h-5 w-2/3 bg-[#F1F5F9] rounded" />
                <div className="h-4 w-1/2 bg-[#F1F5F9] rounded" />
                <div className="h-10 w-full bg-[#F1F5F9] rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredOffers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <p className="text-base font-bold text-[#0B1729]">
            ไม่พบเมนูที่ตรงกับเงื่อนไข
          </p>
          <p className="text-sm text-[#475569]">
            ลองปรับงบประมาณ ขยายเวลารับอาหาร หรือล้างตัวกรอง
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="min-h-[42px] px-4 py-2 bg-[#0B1729] text-white text-sm font-semibold rounded-xl cursor-pointer"
            >
              แสดงเมนูทั้งหมด
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredOffers.map((entry) => {
            const slot = entry.slots[0];
            if (!slot) return null;
            const isFull = slot.availableQty <= 0;
            const isClosed = slot.status !== 'open';
            const unavailable = isFull || isClosed;
            const waitlistCount = entry.activeWaitlistBySlot[slot.id] ?? 0;
            const isUserWaitlisted = Boolean(entry.userWaitlistedSlots[slot.id]);
            const priceBaht = satangToBaht(entry.offer.priceSatang);

            return (
              <article
                key={entry.offer.id}
                data-offer-id={entry.offer.id}
                className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-colors ${
                  unavailable
                    ? 'bg-[#F8FAFC] border-slate-200'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                {/* Prominent 16:9 Food Photo */}
                <div>
                  <div className="relative bg-[#F1F5F9]">
                    <FoodVisualThumb
                      menuName={entry.offer.menuName}
                      className={`w-full aspect-video ${unavailable ? 'opacity-70 grayscale-[20%]' : ''}`}
                      roundedClassName="rounded-none"
                    />
                  </div>

                  {/* Concise Card Info: Menu Name · Price · Stall · Pickup Time · Remaining Qty */}
                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-lg font-bold text-[#0B1729] leading-snug">
                          {entry.offer.menuName}
                        </h3>
                        <p className="text-sm text-[#475569] truncate mt-0.5">
                          {entry.offer.stallName}
                        </p>
                      </div>
                      <span className="text-xl font-bold text-[#F97316] tabular-nums shrink-0 whitespace-nowrap">
                        {priceBaht} บาท
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-sm tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#0B1729]">
                        <Clock className="w-4 h-4 text-[#F97316] shrink-0" />
                        <span>รับ {slot.label}</span>
                      </span>

                      {unavailable ? (
                        <span className="font-semibold text-[#475569]">
                          จองเต็มแล้ว
                          {waitlistCount > 0 ? ` · รอ ${waitlistCount} คน` : ''}
                        </span>
                      ) : (
                        <span className="font-bold text-emerald-700">
                          เหลือ {slot.availableQty} จาน
                        </span>
                      )}
                    </div>

                    {entry.slots.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {entry.slots.slice(1).map((extraSlot) => (
                          <button
                            key={extraSlot.id}
                            type="button"
                            disabled={extraSlot.availableQty <= 0 || extraSlot.status !== 'open'}
                            onClick={() => openConfirmModal(entry.offer.id, extraSlot)}
                            className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] hover:bg-[#FFCC99]/40 disabled:opacity-50 text-xs font-semibold text-[#0B1729] tabular-nums cursor-pointer"
                          >
                            รอบ {extraSlot.label} ({extraSlot.availableQty})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Clear Primary Action */}
                <div className="px-4 sm:px-5 pb-4 sm:pb-5">
                  {!unavailable ? (
                    <button
                      id={`btn-select-slot-${slot.id}`}
                      type="button"
                      onClick={() => openConfirmModal(entry.offer.id, slot)}
                      className="w-full min-h-[46px] px-4 py-2.5 bg-[#F97316] hover:bg-orange-600 text-white text-base font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      จองมื้อนี้
                    </button>
                  ) : (
                    <button
                      id={`btn-waitlist-slot-${slot.id}`}
                      type="button"
                      disabled={busyWaitlistSlotId === slot.id}
                      onClick={() => void handleWaitlistToggle(slot.id, isUserWaitlisted)}
                      className={`w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold rounded-xl flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
                        isUserWaitlisted
                          ? 'bg-[#0B1729] text-white border-[#0B1729]'
                          : 'bg-white hover:bg-[#FFCC99]/25 text-[#0B1729] border-slate-300'
                      }`}
                    >
                      {isUserWaitlisted ? (
                        <>
                          <BellOff className="w-4 h-4 text-[#FFCC99]" />
                          <span>เปิดแจ้งเตือนแล้ว · กดเพื่อยกเลิก</span>
                        </>
                      ) : (
                        <>
                          <Bell className="w-4 h-4 text-[#F97316]" />
                          <span>แจ้งเตือนเมื่อเปิดจองเพิ่ม</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Clear Confirmation Modal */}
      {selectedOfferAndSlot && !confirmedSuccessReservation && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0" onClick={closeConfirmModal} />
          <form
            id="student-confirm-reservation-panel"
            onSubmit={(e) => void handleConfirmReservation(e)}
            className="relative z-10 w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-xl border border-slate-200"
          >
            <FoodVisualThumb
              menuName={selectedOfferAndSlot.offer.menuName}
              className="w-full aspect-video"
              roundedClassName="rounded-none"
            />

            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-xl font-bold text-[#0B1729]">
                    {selectedOfferAndSlot.offer.menuName}
                  </h3>
                  <p className="text-sm text-[#475569] mt-0.5">
                    {selectedOfferAndSlot.offer.stallName} · รอบวันที่{' '}
                    {formatThaiServiceDate(serviceDate)}
                  </p>
                  <p className="text-sm font-semibold text-[#0B1729] tabular-nums mt-1 inline-flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#F97316]" />
                    <span>เวลารับอาหาร {selectedOfferAndSlot.slot.label}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeConfirmModal}
                  aria-label="ปิดหน้าต่าง"
                  className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#475569]">จำนวนที่จอง</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="w-9 h-9 rounded-lg bg-white border border-slate-200 font-bold text-[#0B1729] cursor-pointer"
                    >
                      -
                    </button>
                    <span className="text-base font-bold tabular-nums w-6 text-center">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuantity((q) =>
                          Math.min(Math.max(1, selectedOfferAndSlot.slot.availableQty), 5, q + 1)
                        )
                      }
                      className="w-9 h-9 rounded-lg bg-white border border-slate-200 font-bold text-[#0B1729] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#475569]">วิธีชำระเงิน</span>
                  <span className="font-semibold text-[#0B1729]">จ่ายเงินเมื่อรับอาหาร</span>
                </div>

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#0B1729]">ราคารวม</span>
                  <span className="text-xl font-bold text-[#F97316] tabular-nums">
                    {satangToBaht(selectedOfferAndSlot.offer.priceSatang * quantity)} บาท
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#475569] mb-1.5">
                  หมายเหตุเพิ่มเติมถึงร้าน (ถ้ามี)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เช่น ไม่ใส่ผักชี"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-[#F8FAFC] border border-slate-200 rounded-xl text-sm text-[#0B1729] focus:bg-white focus:outline-none focus:border-[#F97316]"
                />
              </div>

              {bookingError && (
                <div
                  id="student-booking-error-banner"
                  className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm font-medium text-red-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{bookingError}</span>
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={closeConfirmModal}
                  className="min-h-[46px] px-4 py-2.5 bg-[#F1F5F9] hover:bg-slate-200 text-[#0B1729] text-sm font-semibold rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  id="btn-confirm-v6-reservation"
                  type="submit"
                  disabled={isSubmitting || selectedOfferAndSlot.slot.availableQty <= 0}
                  className="flex-1 min-h-[46px] px-4 py-2.5 bg-[#F97316] hover:bg-orange-600 disabled:bg-slate-300 text-white text-base font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? 'กำลังบันทึกการจอง...' : 'ยืนยันการจอง'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Clean Backend-Confirmed Success Screen */}
      {confirmedSuccessReservation && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0" onClick={closeConfirmModal} />
          <div
            id="reservation-success-screen"
            className="relative z-10 w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-6 space-y-5 shadow-xl border border-slate-200"
          >
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-bold text-[#0B1729]">จองอาหารสำเร็จ</h3>
              <p className="text-sm text-[#475569]">
                ร้านค้าได้รับรายการจองของคุณแล้ว กรุณามารับอาหารตามเวลาที่เลือก
              </p>
            </div>

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#475569]">รหัสอ้างอิง</span>
                <span className="text-lg font-bold text-[#F97316] tabular-nums">
                  {confirmedSuccessReservation.referenceCode}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#475569]">เมนู</span>
                <span className="font-semibold text-[#0B1729]">
                  {confirmedSuccessReservation.menuNameSnapshot} ×{' '}
                  {confirmedSuccessReservation.quantity}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#475569]">เวลารับอาหาร</span>
                <span className="font-semibold text-[#0B1729] tabular-nums">
                  {confirmedSuccessReservation.slotLabel}
                </span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-[#475569] shrink-0">ร้านค้า</span>
                <span className="font-semibold text-[#0B1729] text-right">
                  {confirmedSuccessReservation.stallName}
                  <span className="block text-xs font-normal text-[#475569] mt-0.5">
                    <MapPin className="w-3 h-3 inline mr-1" />
                    โรงอาหาร ม.วงษ์ชวลิตกุล
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#475569]">สถานะปัจจุบัน</span>
                <span className="font-semibold text-emerald-700">ยืนยันการจองแล้ว</span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                <span className="text-[#475569]">ยอดชำระเมื่อรับอาหาร</span>
                <span className="font-bold text-[#0B1729] tabular-nums">
                  {satangToBaht(confirmedSuccessReservation.totalSatang)} บาท
                </span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={closeConfirmModal}
                className="min-h-[44px] px-4 py-2 bg-[#F1F5F9] hover:bg-slate-200 text-[#0B1729] text-sm font-semibold rounded-xl cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
              <button
                type="button"
                onClick={() => {
                  closeConfirmModal();
                  onNavigateToMyReservations?.();
                }}
                className="flex-1 min-h-[44px] px-4 py-2 bg-[#0B1729] hover:bg-slate-800 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                ดูรายการจองของฉัน
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
