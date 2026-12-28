import { toBangkokTimestampIso } from '../../domain/v6Reservation';
import type {
  MenuSlotSummaryRow,
  V6Reservation,
  VendorDashboardSummary,
} from '../../domain/v6Types';

export type SlotOperationalState =
  | 'open'
  | 'full'
  | 'closed'
  | 'expired'
  | 'zero_quota';

export function getRowOperationalState(
  row: MenuSlotSummaryRow,
  nowMs: number = Date.now()
): SlotOperationalState {
  if (row.offerStatus !== 'published' || row.slotStatus === 'closed') {
    return 'closed';
  }
  const cutoffMs = Date.parse(toBangkokTimestampIso(row.serviceDate, row.startTime));
  if (!Number.isNaN(cutoffMs) && nowMs > cutoffMs) {
    return 'expired';
  }
  if (row.quota <= 0) {
    return 'zero_quota';
  }
  if (row.availableQty <= 0) {
    return 'full';
  }
  return 'open';
}

export interface DonutUtilizationBreakdown {
  totalPublishedQuota: number;
  allocatedQty: number;
  openRemainingQty: number;
  closedOrExpiredRemainingQty: number;
  allocatedPct: number;
  openRemainingPct: number;
  closedOrExpiredRemainingPct: number;
}

export function computeDonutBreakdown(
  summary: VendorDashboardSummary | null,
  nowMs: number = Date.now()
): DonutUtilizationBreakdown {
  if (!summary) {
    return {
      totalPublishedQuota: 0,
      allocatedQty: 0,
      openRemainingQty: 0,
      closedOrExpiredRemainingQty: 0,
      allocatedPct: 0,
      openRemainingPct: 0,
      closedOrExpiredRemainingPct: 0,
    };
  }

  let openRemainingQty = 0;
  let closedOrExpiredRemainingQty = 0;

  for (const row of summary.rows) {
    if (row.offerStatus !== 'published') continue;
    const state = getRowOperationalState(row, nowMs);
    if (state === 'open') {
      openRemainingQty += row.availableQty;
    } else if (state === 'closed' || state === 'expired') {
      closedOrExpiredRemainingQty += row.availableQty;
    }
  }

  const totalPublishedQuota = summary.totalPublishedQuota;
  const allocatedQty = summary.totalAllocatedQty;

  if (totalPublishedQuota <= 0) {
    return {
      totalPublishedQuota: 0,
      allocatedQty,
      openRemainingQty: 0,
      closedOrExpiredRemainingQty: 0,
      allocatedPct: 0,
      openRemainingPct: 0,
      closedOrExpiredRemainingPct: 0,
    };
  }

  const denom = Math.max(
    totalPublishedQuota,
    allocatedQty + openRemainingQty + closedOrExpiredRemainingQty
  );

  return {
    totalPublishedQuota,
    allocatedQty,
    openRemainingQty,
    closedOrExpiredRemainingQty,
    allocatedPct: Math.min(100, Math.round((allocatedQty / denom) * 100)),
    openRemainingPct: Math.min(100, Math.round((openRemainingQty / denom) * 100)),
    closedOrExpiredRemainingPct: Math.min(
      100,
      Math.round((closedOrExpiredRemainingQty / denom) * 100)
    ),
  };
}

export interface PickupWindowBarBucket {
  slotLabel: string;
  startTime: string;
  endTime: string;
  totalQuota: number;
  totalBooked: number;
  openRemainingQty: number;
  closedOrExpiredRemainingQty: number;
  activeInterestedUsers: number;
  menus: Array<{
    slotId: string;
    menuName: string;
    bookedQty: number;
    quota: number;
    state: SlotOperationalState;
  }>;
}

export function computePickupWindowBars(
  rows: MenuSlotSummaryRow[],
  nowMs: number = Date.now()
): PickupWindowBarBucket[] {
  const byWindow = new Map<string, PickupWindowBarBucket>();
  const sortedRows = [...rows].sort((a, b) => a.startTime.localeCompare(b.startTime));

  for (const row of sortedRows) {
    const key = `${row.startTime}__${row.endTime}`;
    const state = getRowOperationalState(row, nowMs);
    const existing = byWindow.get(key) || {
      slotLabel: row.slotLabel,
      startTime: row.startTime,
      endTime: row.endTime,
      totalQuota: 0,
      totalBooked: 0,
      openRemainingQty: 0,
      closedOrExpiredRemainingQty: 0,
      activeInterestedUsers: 0,
      menus: [],
    };

    existing.totalQuota += row.quota;
    existing.totalBooked += row.bookedQty;
    if (state === 'open') {
      existing.openRemainingQty += row.availableQty;
    } else if (state === 'closed' || state === 'expired') {
      existing.closedOrExpiredRemainingQty += row.availableQty;
    }
    existing.activeInterestedUsers += row.activeInterestedUsers;
    existing.menus.push({
      slotId: row.slotId,
      menuName: row.menuName,
      bookedQty: row.bookedQty,
      quota: row.quota,
      state,
    });

    byWindow.set(key, existing);
  }

  return Array.from(byWindow.values()).sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );
}

export interface FulfillmentBreakdown {
  confirmedQty: number;
  readyQty: number;
  collectedQty: number;
  noShowQty: number;
  cancelledQty: number;
  activeAllocatedQty: number;
}

export function computeFulfillmentBreakdown(
  summary: VendorDashboardSummary | null
): FulfillmentBreakdown {
  if (!summary) {
    return {
      confirmedQty: 0,
      readyQty: 0,
      collectedQty: 0,
      noShowQty: 0,
      cancelledQty: 0,
      activeAllocatedQty: 0,
    };
  }

  let confirmedQty = 0;
  let readyQty = 0;
  let collectedQty = 0;
  let noShowQty = 0;
  let cancelledQty = 0;

  for (const row of summary.rows) {
    confirmedQty += row.confirmedQty;
    readyQty += row.readyQty;
    collectedQty += row.collectedQty;
    noShowQty += row.noShowQty;
    cancelledQty += row.cancelledQty;
  }

  return {
    confirmedQty,
    readyQty,
    collectedQty,
    noShowQty,
    cancelledQty,
    activeAllocatedQty: confirmedQty + readyQty + collectedQty + noShowQty,
  };
}

export interface MenuGroupedSlots {
  offerId: string;
  menuName: string;
  priceSatang: number;
  totalQuota: number;
  totalBooked: number;
  totalAvailable: number;
  slots: MenuSlotSummaryRow[];
}

export function groupRowsByMenu(rows: MenuSlotSummaryRow[]): MenuGroupedSlots[] {
  const byOffer = new Map<string, MenuGroupedSlots>();
  const sortedRows = [...rows].sort((a, b) => a.startTime.localeCompare(b.startTime));

  for (const row of sortedRows) {
    const existing = byOffer.get(row.offerId) || {
      offerId: row.offerId,
      menuName: row.menuName,
      priceSatang: row.priceSatang,
      totalQuota: 0,
      totalBooked: 0,
      totalAvailable: 0,
      slots: [],
    };
    existing.totalQuota += row.quota;
    existing.totalBooked += row.bookedQty;
    existing.totalAvailable += row.availableQty;
    existing.slots.push(row);
    byOffer.set(row.offerId, existing);
  }

  return Array.from(byOffer.values());
}

export interface MenuReservationRankItem {
  offerId: string;
  menuName: string;
  priceSatang: number;
  bookedQty: number;
  quota: number;
  slotCount: number;
}

export function computeMenuReservationRanking(
  rows: MenuSlotSummaryRow[]
): MenuReservationRankItem[] {
  const map = new Map<string, MenuReservationRankItem>();
  for (const row of rows) {
    const existing = map.get(row.offerId) || {
      offerId: row.offerId,
      menuName: row.menuName,
      priceSatang: row.priceSatang,
      bookedQty: 0,
      quota: 0,
      slotCount: 0,
    };
    existing.bookedQty += row.bookedQty;
    existing.quota += row.quota;
    existing.slotCount += 1;
    map.set(row.offerId, existing);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.bookedQty - a.bookedQty || b.quota - a.quota
  );
}

export interface KitchenPreparationWindowGroup {
  windowKey: string;
  slotLabel: string;
  startTime: string;
  endTime: string;
  confirmedQty: number;
  readyQty: number;
  collectedQty: number;
  cancelledQty: number;
  noShowQty: number;
  outstandingToPrepareQty: number;
  isPastWindow: boolean;
  isNextUrgent: boolean;
  items: MenuSlotSummaryRow[];
  reservations: V6Reservation[];
}

export function groupKitchenPreparationWindows(
  rows: MenuSlotSummaryRow[],
  reservations: V6Reservation[],
  nowMs: number = Date.now()
): KitchenPreparationWindowGroup[] {
  const byWindow = new Map<
    string,
    Omit<KitchenPreparationWindowGroup, 'isNextUrgent'>
  >();

  const sortedRows = [...rows].sort(
    (a, b) =>
      a.startTime.localeCompare(b.startTime) ||
      a.menuName.localeCompare(b.menuName, 'th')
  );

  for (const row of sortedRows) {
    const windowKey = `${row.startTime}__${row.endTime}`;
    const endMs = Date.parse(toBangkokTimestampIso(row.serviceDate, row.endTime));
    const isPastWindow = !Number.isNaN(endMs) && nowMs > endMs;

    const existing = byWindow.get(windowKey) || {
      windowKey,
      slotLabel: row.slotLabel,
      startTime: row.startTime,
      endTime: row.endTime,
      confirmedQty: 0,
      readyQty: 0,
      collectedQty: 0,
      cancelledQty: 0,
      noShowQty: 0,
      outstandingToPrepareQty: 0,
      isPastWindow,
      items: [],
      reservations: [],
    };

    existing.confirmedQty += row.confirmedQty;
    existing.readyQty += row.readyQty;
    existing.collectedQty += row.collectedQty;
    existing.cancelledQty += row.cancelledQty;
    existing.noShowQty += row.noShowQty;
    existing.outstandingToPrepareQty += row.outstandingToPrepareQty;
    existing.items.push(row);

    byWindow.set(windowKey, existing);
  }

  const slotIdToWindowKey = new Map<string, string>();
  for (const row of rows) {
    slotIdToWindowKey.set(row.slotId, `${row.startTime}__${row.endTime}`);
  }

  for (const res of reservations) {
    const key = slotIdToWindowKey.get(res.slotId);
    if (!key) continue;
    const group = byWindow.get(key);
    if (group) {
      group.reservations.push(res);
    }
  }

  const groups = Array.from(byWindow.values()).sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );

  const urgentKey =
    groups.find((g) => !g.isPastWindow && g.confirmedQty > 0)?.windowKey ??
    groups.find((g) => g.confirmedQty > 0)?.windowKey ??
    groups.find((g) => !g.isPastWindow && g.readyQty > 0)?.windowKey ??
    null;

  return groups.map((g) => ({
    ...g,
    isNextUrgent: urgentKey !== null && g.windowKey === urgentKey,
  }));
}
