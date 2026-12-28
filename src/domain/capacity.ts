import type { MenuForecastBreakdown, PickupSlot, StockSnapshot } from './types.ts';

export interface SlotCapacityCalculation {
  preorderLimit: number;
  available: number;
  isOverflow: boolean;
  overflowAmount: number;
}

/**
 * Pure deterministic formula:
 * preorderLimit = max(0, floor(capacity - walkInReserve - buffer))
 * available = max(0, preorderLimit - reservedWorkload)
 * Preserves reservedWorkload even when vendor lowers capacity, flagging overflow.
 */
export function computeSlotCapacity(params: {
  capacity: number;
  walkInReserve: number;
  buffer: number;
  reservedWorkload: number;
}): SlotCapacityCalculation {
  const safeCapacity = Math.max(0, Math.floor(Number.isFinite(params.capacity) ? params.capacity : 0));
  const safeWalkIn = Math.max(0, Math.floor(Number.isFinite(params.walkInReserve) ? params.walkInReserve : 0));
  const safeBuffer = Math.max(0, Math.floor(Number.isFinite(params.buffer) ? params.buffer : 0));
  const safeReserved = Math.max(0, Math.floor(Number.isFinite(params.reservedWorkload) ? params.reservedWorkload : 0));

  const preorderLimit = Math.max(0, Math.floor(safeCapacity - safeWalkIn - safeBuffer));
  const available = Math.max(0, preorderLimit - safeReserved);
  const overflowAmount = Math.max(0, safeReserved - preorderLimit);

  return {
    preorderLimit,
    available,
    isOverflow: overflowAmount > 0,
    overflowAmount,
  };
}

export function hydrateSlot(slot: Omit<PickupSlot, 'preorderLimit' | 'available' | 'isOverflow' | 'overflowAmount'>): PickupSlot {
  const calc = computeSlotCapacity({
    capacity: slot.capacity,
    walkInReserve: slot.walkInReserve,
    buffer: slot.buffer,
    reservedWorkload: slot.reservedWorkload,
  });
  return {
    ...slot,
    capacity: Math.max(0, Math.floor(slot.capacity)),
    walkInReserve: Math.max(0, Math.floor(slot.walkInReserve)),
    buffer: Math.max(0, Math.floor(slot.buffer)),
    reservedWorkload: Math.max(0, Math.floor(slot.reservedWorkload)),
    ...calc,
  };
}

export function canReserveSlot(
  slot: PickupSlot,
  requestedWorkload: number
): { ok: true } | { ok: false; reason: string } {
  const units = Math.floor(requestedWorkload);
  if (!Number.isFinite(units) || units <= 0) {
    return { ok: false, reason: 'จำนวนการจองต้องมากกว่า 0' };
  }
  if (slot.capacity <= 0 || slot.preorderLimit <= 0) {
    return { ok: false, reason: `ช่วงเวลา ${slot.label} ยังไม่เปิดรับจองล่วงหน้า` };
  }
  if (slot.available < units) {
    return {
      ok: false,
      reason: `ช่วงเวลา ${slot.label} เหลือที่ว่าง ${slot.available} หน่วย ไม่เพียงพอสำหรับ ${units} หน่วย`,
    };
  }
  return { ok: true };
}

/**
 * Applies a vendor capacity edit WITHOUT silently cancelling existing confirmed bookings.
 * If new preorderLimit < existing reservedWorkload, flags isOverflow = true and reports warning.
 */
export function applyVendorCapacityEdit(
  slot: PickupSlot,
  update: { capacity: number; walkInReserve: number; buffer: number }
): { updatedSlot: PickupSlot; warning: string | null } {
  const updatedSlot = hydrateSlot({
    ...slot,
    capacity: Math.max(0, Math.floor(update.capacity)),
    walkInReserve: Math.max(0, Math.floor(update.walkInReserve)),
    buffer: Math.max(0, Math.floor(update.buffer)),
    version: slot.version + 1,
  });

  const warning = updatedSlot.isOverflow
    ? `ช่วงเวลา ${updatedSlot.label} มียอดจองยืนยันแล้ว ${updatedSlot.reservedWorkload} หน่วย เกินโควตาใหม่ (${updatedSlot.preorderLimit} หน่วย) อยู่ ${updatedSlot.overflowAmount} หน่วย — ระบบยังคงสิทธิ์ออเดอร์ที่ยืนยันแล้ว`
    : null;

  return { updatedSlot, warning };
}

/**
 * Derives deterministic per-menu preparation recommendations subject to confirmed demand,
 * opening stock, and total stall slot capacity. Never invents quantities via LLM.
 */
export function deriveMenuPlanBreakdown(params: {
  menuStocks: StockSnapshot[];
  confirmedByMenu: Record<string, number>;
  predictedRemainingByMenu: Record<string, number>;
  totalSlotCapacity: number;
}): { breakdown: MenuForecastBreakdown[]; capacityWarnings: string[] } {
  const { menuStocks, confirmedByMenu, predictedRemainingByMenu, totalSlotCapacity } = params;

  const rawRows: MenuForecastBreakdown[] = menuStocks.map((menu) => {
    const confirmedPortions = Math.max(0, Math.round(confirmedByMenu[menu.menuId] || 0));
    const predictedRemainingPortions = Math.max(0, Math.round(predictedRemainingByMenu[menu.menuId] || 0));
    const estimatedTotalPortions = confirmedPortions + predictedRemainingPortions;
    const openingStock = Math.max(0, Math.round(menu.openingStock));

    // Must at least cover confirmed obligations; cap recommendation to opening stock if known,
    // while explicitly flagging shortfall so vendor sees restock need.
    const recommendedPrepQty = Math.max(confirmedPortions, estimatedTotalPortions);
    const shortfallVsStock = Math.max(0, recommendedPrepQty - openingStock);
    const excessVsEstimated = Math.max(0, openingStock - estimatedTotalPortions);

    let statusFlag: MenuForecastBreakdown['statusFlag'] = 'balanced';
    if (shortfallVsStock > 0) {
      statusFlag = 'stock_shortfall';
    } else if (excessVsEstimated >= 8) {
      statusFlag = 'surplus_risk';
    }

    return {
      menuId: menu.menuId,
      menuName: menu.menuName,
      confirmedPortions,
      predictedRemainingPortions,
      estimatedTotalPortions,
      openingStock,
      recommendedPrepQty,
      shortfallVsStock,
      excessVsEstimated,
      statusFlag,
    };
  });

  const capacityWarnings: string[] = [];
  const totalEstimated = rawRows.reduce((sum, r) => sum + r.estimatedTotalPortions, 0);
  if (totalSlotCapacity > 0 && totalEstimated > totalSlotCapacity) {
    capacityWarnings.push(
      `ความต้องการคาดการณ์รวม (${totalEstimated} จาน) สูงกว่ากำลังผลิตรวมช่วงเวลาที่เปิด (${totalSlotCapacity} จาน) อยู่ ${totalEstimated - totalSlotCapacity} จาน`
    );
  }

  for (const row of rawRows) {
    if (row.shortfallVsStock > 0) {
      capacityWarnings.push(
        `${row.menuName}: แผนเตรียม ${row.recommendedPrepQty} จาน เกินสต็อกตั้งต้น (${row.openingStock} จาน) ขาดอีก ${row.shortfallVsStock} จาน`
      );
    }
  }

  return { breakdown: rawRows, capacityWarnings };
}
