import {
  BANGKOK_TIMEZONE,
  isValidServiceDate,
} from './date.ts';
import type {
  BusinessInsightFactSheet,
  DemandInterest,
  MenuSlotSummaryRow,
  ReservationOffer,
  V6DatasetMode,
  V6PickupSlot,
  V6Reservation,
  VendorDashboardSummary,
} from './v6Types.ts';

export function isValidTimeHHMM(timeStr: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(timeStr)) return false;
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function timeToMinutes(timeStr: string): number {
  const [hStr, mStr] = timeStr.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function toBangkokTimestampIso(serviceDate: string, timeHHMM: string): string {
  return `${serviceDate}T${timeHHMM}:00+07:00`;
}

export function getBangkokCurrentTimeHHMM(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BANGKOK_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const h = parts.find((p) => p.type === 'hour')?.value ?? '12';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

export function satangToBaht(satang: number): number {
  return Math.round(satang) / 100;
}

export function bahtToSatang(baht: number): number {
  return Math.round(Number(baht) * 100);
}

export function formatBaht(satang: number): string {
  const baht = satangToBaht(satang);
  return Number.isInteger(baht) ? `฿${baht}` : `฿${baht.toFixed(2)}`;
}

export function computeSlotAvailableQty(quota: number, bookedQty: number): number {
  const safeQuota = Math.max(0, Math.floor(Number.isFinite(quota) ? quota : 0));
  const safeBooked = Math.max(0, Math.floor(Number.isFinite(bookedQty) ? bookedQty : 0));
  return Math.max(0, safeQuota - safeBooked);
}

export function hydrateV6Slot(
  slot: Omit<V6PickupSlot, 'availableQty'>
): V6PickupSlot {
  const quota = Math.max(0, Math.floor(slot.quota));
  const bookedQty = Math.max(0, Math.floor(slot.bookedQty));
  return {
    ...slot,
    quota,
    bookedQty,
    availableQty: computeSlotAvailableQty(quota, bookedQty),
  };
}

export function validateOfferAndSlotInputs(params: {
  menuName: string;
  priceSatang: number;
  serviceDate: string;
  startTime: string;
  endTime: string;
  quota: number;
}): { ok: true } | { ok: false; message: string } {
  if (!params.menuName || !params.menuName.trim()) {
    return { ok: false, message: 'กรุณาระบุชื่อเมนูที่ต้องการเปิดรับจอง' };
  }
  if (
    !Number.isInteger(params.priceSatang) ||
    params.priceSatang < 0 ||
    params.priceSatang > 1000000
  ) {
    return { ok: false, message: 'ราคาต่อหน่วยต้องเป็นจำนวนเต็มสตางค์ที่ไม่ติดลบ' };
  }
  if (!isValidServiceDate(params.serviceDate)) {
    return { ok: false, message: 'รูปแบบวันที่ให้บริการไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)' };
  }
  if (!isValidTimeHHMM(params.startTime) || !isValidTimeHHMM(params.endTime)) {
    return { ok: false, message: 'รูปแบบเวลารับอาหารไม่ถูกต้อง (ต้องเป็น HH:mm)' };
  }
  if (timeToMinutes(params.endTime) <= timeToMinutes(params.startTime)) {
    return {
      ok: false,
      message: 'เวลาสิ้นสุดช่วงรับอาหารต้องมากกว่าเวลาเริ่มต้น',
    };
  }
  if (!Number.isInteger(params.quota) || params.quota < 0 || params.quota > 2000) {
    return { ok: false, message: 'จำนวนเปิดรับจองต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 2,000' };
  }
  return { ok: true };
}

export function validateSlotBookingEligibility(params: {
  offer: ReservationOffer;
  slot: V6PickupSlot;
  quantity: number;
  nowMs?: number;
}): { ok: true } | { ok: false; message: string } {
  const { offer, slot, quantity } = params;
  const nowMs = params.nowMs ?? Date.now();

  if (offer.id !== slot.offerId || offer.stallId !== slot.stallId) {
    return { ok: false, message: 'ข้อมูลเมนูและช่วงเวลารับอาหารไม่ตรงกัน' };
  }
  if (offer.status !== 'published') {
    return { ok: false, message: 'รายการนี้ยังไม่เปิดรับจองหรือปิดให้บริการแล้ว' };
  }
  if (slot.status !== 'open') {
    return { ok: false, message: `ช่วงเวลา ${slot.label} ปิดรับจองแล้ว` };
  }
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 20) {
    return { ok: false, message: 'จำนวนที่จองต้องเป็นจำนวนเต็ม 1 ถึง 20' };
  }
  const cutoffMs = Date.parse(slot.cutoffAt);
  if (!Number.isNaN(cutoffMs) && nowMs > cutoffMs) {
    return { ok: false, message: `เลยเวลาตัดรอบการจองสำหรับช่วง ${slot.label} แล้ว` };
  }
  const availableQty = computeSlotAvailableQty(slot.quota, slot.bookedQty);
  if (availableQty < quantity) {
    return {
      ok: false,
      message:
        availableQty === 0
          ? `ช่วงเวลา ${slot.label} เต็มแล้ว กรุณาเลือกช่วงเวลาอื่นหรือกดแจ้งเตือนเมื่อเปิดเพิ่ม`
          : `ช่วงเวลา ${slot.label} เหลือเปิดจอง ${availableQty} ที่ ไม่พอสำหรับ ${quantity} ที่`,
    };
  }
  return { ok: true };
}

export function validateQuotaReduction(
  slot: V6PickupSlot,
  nextQuota: number
): { ok: true } | { ok: false; message: string } {
  if (!Number.isInteger(nextQuota) || nextQuota < 0 || nextQuota > 2000) {
    return { ok: false, message: 'จำนวนเปิดรับจองต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 2,000' };
  }
  if (nextQuota < slot.bookedQty) {
    return {
      ok: false,
      message: `ไม่สามารถลดจำนวนเปิดรับจองเป็น ${nextQuota} ได้ เนื่องจากมีการจองยืนยันแล้ว ${slot.bookedQty} ที่`,
    };
  }
  return { ok: true };
}

/**
 * Counts unique active interested users who do NOT already hold an active
 * (confirmed/ready/collected) reservation for that same slot.
 */
export function countActiveUniqueWaitlistUsers(params: {
  slotId: string;
  interests: DemandInterest[];
  reservations: V6Reservation[];
  datasetMode: V6DatasetMode;
}): number {
  const { slotId, interests, reservations, datasetMode } = params;

  const activeBookedUserIds = new Set(
    reservations
      .filter(
        (r) =>
          r.datasetMode === datasetMode &&
          r.slotId === slotId &&
          r.status !== 'cancelled'
      )
      .map((r) => r.userId)
  );

  const uniqueInterestedUserIds = new Set<string>();
  for (const item of interests) {
    if (item.datasetMode !== datasetMode) continue;
    if (item.slotId !== slotId) continue;
    if (item.status !== 'active') continue;
    if (activeBookedUserIds.has(item.userId)) continue;
    uniqueInterestedUserIds.add(item.userId);
  }

  return uniqueInterestedUserIds.size;
}

/**
 * Computes authoritative Vendor Dashboard Summary strictly from persisted entities.
 * Keeps `collected` separate from `outstandingToPrepareQty`.
 */
export function buildVendorDashboardSummary(params: {
  stallId: string;
  stallName: string;
  serviceDate: string;
  datasetMode: V6DatasetMode;
  offers: ReservationOffer[];
  slots: V6PickupSlot[];
  reservations: V6Reservation[];
  interests: DemandInterest[];
}): VendorDashboardSummary {
  const {
    stallId,
    stallName,
    serviceDate,
    datasetMode,
    offers,
    slots,
    reservations,
    interests,
  } = params;

  const matchingOffers = offers.filter(
    (o) =>
      o.datasetMode === datasetMode &&
      o.stallId === stallId &&
      o.serviceDate === serviceDate
  );
  const offerById = new Map(matchingOffers.map((o) => [o.id, o]));

  const matchingSlots = slots
    .filter(
      (s) =>
        s.stallId === stallId &&
        s.serviceDate === serviceDate &&
        offerById.has(s.offerId)
    )
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const stallReservations = reservations.filter(
    (r) =>
      r.datasetMode === datasetMode &&
      r.stallId === stallId &&
      r.serviceDate === serviceDate
  );

  let totalPublishedQuota = 0;
  let totalAllocatedQty = 0;
  let totalAvailableQty = 0;
  let outstandingConfirmedAndReadyQty = 0;
  let collectedQty = 0;
  let cancelledQty = 0;

  const activeInterestedUserUnion = new Set<string>();
  const rows: MenuSlotSummaryRow[] = [];

  for (const slot of matchingSlots) {
    const offer = offerById.get(slot.offerId)!;
    const slotReservations = stallReservations.filter((r) => r.slotId === slot.id);

    let confirmedQty = 0;
    let readyQty = 0;
    let rowCollectedQty = 0;
    let rowCancelledQty = 0;
    let noShowQty = 0;

    for (const r of slotReservations) {
      if (r.status === 'confirmed') confirmedQty += r.quantity;
      else if (r.status === 'ready') readyQty += r.quantity;
      else if (r.status === 'collected') rowCollectedQty += r.quantity;
      else if (r.status === 'cancelled') rowCancelledQty += r.quantity;
      else if (r.status === 'no_show') noShowQty += r.quantity;
    }

    const rowInterestedCount = countActiveUniqueWaitlistUsers({
      slotId: slot.id,
      interests,
      reservations: stallReservations,
      datasetMode,
    });

    const activeBookedUserIds = new Set(
      slotReservations.filter((r) => r.status !== 'cancelled').map((r) => r.userId)
    );
    for (const intr of interests) {
      if (
        intr.datasetMode === datasetMode &&
        intr.slotId === slot.id &&
        intr.status === 'active' &&
        !activeBookedUserIds.has(intr.userId)
      ) {
        activeInterestedUserUnion.add(intr.userId);
      }
    }

    const availableQty = computeSlotAvailableQty(slot.quota, slot.bookedQty);
    const outstandingToPrepareQty = confirmedQty + readyQty;

    if (offer.status === 'published') {
      totalPublishedQuota += slot.quota;
      totalAvailableQty += availableQty;
    }
    totalAllocatedQty += slot.bookedQty;
    outstandingConfirmedAndReadyQty += outstandingToPrepareQty;
    collectedQty += rowCollectedQty;
    cancelledQty += rowCancelledQty;

    rows.push({
      offerId: offer.id,
      slotId: slot.id,
      menuName: offer.menuName,
      priceSatang: offer.priceSatang,
      serviceDate: offer.serviceDate,
      slotLabel: slot.label,
      startTime: slot.startTime,
      endTime: slot.endTime,
      quota: slot.quota,
      bookedQty: slot.bookedQty,
      availableQty,
      slotStatus: slot.status,
      offerStatus: offer.status,
      confirmedQty,
      readyQty,
      collectedQty: rowCollectedQty,
      cancelledQty: rowCancelledQty,
      noShowQty,
      outstandingToPrepareQty,
      activeInterestedUsers: rowInterestedCount,
    });
  }

  return {
    stallId,
    stallName,
    serviceDate,
    datasetMode,
    totalPublishedQuota,
    totalAllocatedQty,
    totalAvailableQty,
    outstandingConfirmedAndReadyQty,
    collectedQty,
    cancelledQty,
    totalActiveInterestedUsers: activeInterestedUserUnion.size,
    rows,
    reservations: [...stallReservations].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    ),
  };
}

/**
 * Deterministic Phase 2 Business Insight calculation.
 * Candidate increase rule:
 *   when full and >= 1 active additional interested user:
 *   proposedIncrease = min(activeUniqueInterestedUsers, 5, vendorMaxTrialIncrease ?? 5)
 * Explicitly conditional — never claims ML accuracy, profit, or walk-in sales.
 */
export function buildBusinessInsightFacts(params: {
  stallId: string;
  stallName: string;
  offer: ReservationOffer;
  slot: V6PickupSlot;
  reservations: V6Reservation[];
  interests: DemandInterest[];
  vendorMaxTrialIncrease?: number;
  nowMs?: number;
}): BusinessInsightFactSheet {
  const { offer, slot, reservations, interests } = params;
  const nowMs = params.nowMs ?? Date.now();
  const slotEndMs = Date.parse(slot.endAt);
  const isSlotWindowExpired = !Number.isNaN(slotEndMs) && nowMs > slotEndMs;

  const slotReservations = reservations.filter(
    (r) => r.datasetMode === offer.datasetMode && r.slotId === slot.id
  );
  const confirmedOrAllocatedUnits = slotReservations
    .filter((r) => r.status !== 'cancelled')
    .reduce((sum, r) => sum + r.quantity, 0);
  const collectedUnits = slotReservations
    .filter((r) => r.status === 'collected')
    .reduce((sum, r) => sum + r.quantity, 0);
  const cancelledUnits = slotReservations
    .filter((r) => r.status === 'cancelled')
    .reduce((sum, r) => sum + r.quantity, 0);

  const activeUniqueInterestedUsers = countActiveUniqueWaitlistUsers({
    slotId: slot.id,
    interests,
    reservations: slotReservations,
    datasetMode: offer.datasetMode,
  });

  const availableQty = computeSlotAvailableQty(slot.quota, slot.bookedQty);
  const isSlotFull = availableQty === 0 && slot.quota > 0;

  const cap =
    params.vendorMaxTrialIncrease !== undefined
      ? Math.max(0, Math.min(20, Math.floor(params.vendorMaxTrialIncrease)))
      : 5;

  const recommendedTrialIncrease =
    isSlotFull && activeUniqueInterestedUsers > 0
      ? Math.min(activeUniqueInterestedUsers, 5, cap)
      : 0;

  const proposedTrialQuota = slot.quota + recommendedTrialIncrease;

  let ruleExplanation: string;
  if (recommendedTrialIncrease > 0 && isSlotWindowExpired) {
    ruleExplanation = `ช่วงเวลา ${slot.label} เต็มแล้ว (${slot.bookedQty}/${slot.quota} ที่) และมีผู้สนใจรอคิวเพิ่มอีก ${activeUniqueInterestedUsers} คน — เนื่องจากเลยช่วงเวลารับของวันนี้แล้ว แนะนำพิจารณาเปิดรับจองทดลอง ${proposedTrialQuota} ที่ในวันให้บริการถัดไป หากร้านพร้อมผลิตเพิ่มได้`;
  } else if (recommendedTrialIncrease > 0) {
    ruleExplanation = `ช่วงเวลา ${slot.label} จองเต็มแล้ว (${slot.bookedQty}/${slot.quota} ที่) และมีผู้กดแจ้งเตือนเพิ่มอีก ${activeUniqueInterestedUsers} คน — ตามกติกาทดลองแบบระมัดระวัง (ไม่เกิน +5 หรือเพดานที่ร้านกำหนด) แนะนำให้ร้านเลือกทดลองเพิ่มเป็น ${proposedTrialQuota} ที่ได้เฉพาะเมื่อร้านพร้อมทำเพิ่ม`;
  } else {
    ruleExplanation = `ช่วงเวลา ${slot.label} มียอดจอง ${slot.bookedQty}/${slot.quota} ที่ (เหลือ ${availableQty} ที่) และผู้สนใจรอคิว ${activeUniqueInterestedUsers} คน — ยังไม่จำเป็นต้องเพิ่มโควตาในรอบนี้`;
  }

  return {
    stallId: params.stallId,
    stallName: params.stallName,
    serviceDate: offer.serviceDate,
    offerId: offer.id,
    slotId: slot.id,
    menuName: offer.menuName,
    slotLabel: slot.label,
    publishedQuota: slot.quota,
    confirmedOrAllocatedUnits,
    collectedUnits,
    cancelledUnits,
    activeUniqueInterestedUsers,
    isSlotFull,
    isSlotWindowExpired,
    recommendedTrialIncrease,
    proposedTrialQuota,
    ruleExplanation,
    observationScopeNote:
      'ตัวเลขทั้งหมดวัดเฉพาะช่องทางจองผ่าน KINRAI เท่านั้น ไม่ใช่ยอดขายรวมทั้งร้านและไม่รวมยอด Walk-in',
  };
}
