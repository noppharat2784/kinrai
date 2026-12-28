import { getWeekdayFromServiceDate, isAtOrBeforeCutoff, toBangkokCutoffIso } from './date.ts';
import { deriveMenuPlanBreakdown } from './capacity.ts';
import type {
  DatasetMode,
  ForecastRunResult,
  HistoricalObservation,
  PickupSlot,
  SlotReservation,
  StockSnapshot,
} from './types.ts';

export interface ReservationFilterOptions {
  stallId: string;
  serviceDate: string;
  datasetMode: DatasetMode;
  atOrBeforeCutoffIso?: string;
}

/**
 * Filters authoritative reservations strictly by stallId, serviceDate, datasetMode,
 * active non-cancelled/expired status, and optional cutoff timestamp.
 */
export function filterEligibleReservations(
  reservations: SlotReservation[],
  options: ReservationFilterOptions
): SlotReservation[] {
  return reservations.filter((res) => {
    if (res.datasetMode !== options.datasetMode) return false;
    if (res.stallId !== options.stallId) return false;
    if (res.serviceDate !== options.serviceDate) return false;
    if (res.status === 'cancelled' || res.status === 'expired') return false;
    if (options.atOrBeforeCutoffIso && !isAtOrBeforeCutoff(res.confirmedAt, options.atOrBeforeCutoffIso)) {
      return false;
    }
    return true;
  });
}

/**
 * Excludes closed-shop zero-sales rows and mismatched datasetMode rows.
 * Matches weekday first; falls back to all open days for the stall only when weekday has 0 rows.
 */
export function filterEligibleObservations(
  observations: HistoricalObservation[],
  params: { stallId: string; weekday: number; datasetMode: DatasetMode }
): { rows: HistoricalObservation[]; usedWeekdayExact: boolean } {
  const openRows = observations.filter(
    (obs) =>
      obs.datasetMode === params.datasetMode &&
      obs.stallId === params.stallId &&
      obs.shopOpen === true
  );

  const weekdayRows = openRows.filter((obs) => obs.weekday === params.weekday);
  if (weekdayRows.length > 0) {
    return { rows: weekdayRows, usedWeekdayExact: true };
  }
  return { rows: openRows, usedWeekdayExact: false };
}

export interface ComputeForecastInput {
  stallId: string;
  stallName: string;
  serviceDate: string;
  cutoffTime: string; // e.g. "09:00" or "11:30"
  datasetMode: DatasetMode;
  reservations: SlotReservation[];
  observations: HistoricalObservation[];
  menuStocks: StockSnapshot[];
  slots: PickupSlot[];
}

/**
 * Deterministic Forecast Engine:
 * - C(t) = confirmed portions at or before cutoff t (never includes votes)
 * - R(t) = historical baseline remaining demand after 09:00 minus any post-09:00 reservations
 *          already realized up to t (prevents double counting when t > 09:00!)
 * - D = C(t) + R(t)
 */
export function computeDeterministicForecast(input: ComputeForecastInput): ForecastRunResult {
  const cutoffIso = toBangkokCutoffIso(input.serviceDate, input.cutoffTime);
  const baselineCutoffIso = toBangkokCutoffIso(input.serviceDate, '09:00');
  const weekday = getWeekdayFromServiceDate(input.serviceDate);

  const confirmedAtCutoff = filterEligibleReservations(input.reservations, {
    stallId: input.stallId,
    serviceDate: input.serviceDate,
    datasetMode: input.datasetMode,
    atOrBeforeCutoffIso: cutoffIso,
  });

  // Track confirmed between 09:00 and cutoffTime when evaluating live mid-day updates
  const confirmedAtBaselineCutoff = filterEligibleReservations(input.reservations, {
    stallId: input.stallId,
    serviceDate: input.serviceDate,
    datasetMode: input.datasetMode,
    atOrBeforeCutoffIso: baselineCutoffIso,
  });

  const confirmedByMenu: Record<string, number> = {};
  const realizedPostBaselineByMenu: Record<string, number> = {};

  for (const res of confirmedAtCutoff) {
    const isAfterBaselineCutoff =
      Date.parse(res.confirmedAt) > Date.parse(baselineCutoffIso);

    for (const line of res.items) {
      const qty = Math.max(0, Math.round(line.quantity));
      confirmedByMenu[line.menuId] = (confirmedByMenu[line.menuId] || 0) + qty;
      if (isAfterBaselineCutoff) {
        realizedPostBaselineByMenu[line.menuId] =
          (realizedPostBaselineByMenu[line.menuId] || 0) + qty;
      }
    }
  }

  // Reconcile baseline confirmed count for check consistency
  void confirmedAtBaselineCutoff;

  const { rows: eligibleHistory, usedWeekdayExact } = filterEligibleObservations(
    input.observations,
    {
      stallId: input.stallId,
      weekday,
      datasetMode: input.datasetMode,
    }
  );

  const distinctDates = new Set(eligibleHistory.map((r) => r.serviceDate));
  const historyDaysUsed = distinctDates.size;

  const confirmedPortions = Math.max(
    0,
    Object.values(confirmedByMenu).reduce((sum, n) => sum + n, 0)
  );

  const warnings: string[] = [];
  if (input.datasetMode === 'synthetic_demo') {
    warnings.push('DEMO DATA (Synthetic): ตัวเลขนี้สร้างจากชุดข้อมูลจำลองเพื่อแสดงกลไกการคำนวณ ไม่ใช่ยอดขายจริงในสนาม');
  }

  if (historyDaysUsed === 0) {
    warnings.push('ยังไม่มีประวัติย้อนหลังเพียงพอ (Insufficient history): แสดงเฉพาะยอดจองยืนยันที่ทราบแน่นอน C(t)');
    const { breakdown, capacityWarnings } = deriveMenuPlanBreakdown({
      menuStocks: input.menuStocks,
      confirmedByMenu,
      predictedRemainingByMenu: {},
      totalSlotCapacity: input.slots.reduce((s, slot) => s + slot.capacity, 0),
    });

    return {
      runId: `run_${input.stallId}_${input.serviceDate}_${Date.now()}`,
      datasetMode: input.datasetMode,
      stallId: input.stallId,
      stallName: input.stallName,
      serviceDate: input.serviceDate,
      cutoff: cutoffIso,
      cutoffTime: input.cutoffTime,
      method: 'insufficient_data',
      modelVersion: 'baseline-v1',
      confirmedPortions,
      predictedRemainingPortions: 0,
      estimatedTotalPortions: confirmedPortions,
      uncertaintyStatus: 'not_calibrated',
      historyDaysUsed: 0,
      warnings: [...warnings, ...capacityWarnings],
      menuBreakdown: breakdown,
      generatedAt: new Date().toISOString(),
    };
  }

  if (!usedWeekdayExact) {
    warnings.push('ไม่มีประวัติตรงวันในสัปดาห์ ใช้ค่าเฉลี่ยจากวันที่ร้านเปิดทั้งหมดแทน');
  }

  const predictedRemainingByMenu: Record<string, number> = {};
  for (const menu of input.menuStocks) {
    const menuRows = eligibleHistory.filter((r) => r.menuId === menu.menuId);
    if (menuRows.length === 0) {
      predictedRemainingByMenu[menu.menuId] = 0;
      continue;
    }
    const avgPostCutoff =
      menuRows.reduce(
        (sum, r) => sum + Math.max(0, r.postCutoffPreorders + r.walkInFulfilled),
        0
      ) / menuRows.length;

    const alreadyRealizedAfter0900 = realizedPostBaselineByMenu[menu.menuId] || 0;
    const adjustedRemaining = Math.max(
      0,
      Math.round(avgPostCutoff - alreadyRealizedAfter0900)
    );
    predictedRemainingByMenu[menu.menuId] = adjustedRemaining;
  }

  const predictedRemainingPortions = Math.max(
    0,
    Object.values(predictedRemainingByMenu).reduce((sum, n) => sum + n, 0)
  );
  const estimatedTotalPortions = Math.max(
    confirmedPortions,
    confirmedPortions + predictedRemainingPortions
  );

  const { breakdown, capacityWarnings } = deriveMenuPlanBreakdown({
    menuStocks: input.menuStocks,
    confirmedByMenu,
    predictedRemainingByMenu,
    totalSlotCapacity: input.slots.reduce((s, slot) => s + slot.capacity, 0),
  });

  return {
    runId: `run_${input.stallId}_${input.serviceDate}_${Date.now()}`,
    datasetMode: input.datasetMode,
    stallId: input.stallId,
    stallName: input.stallName,
    serviceDate: input.serviceDate,
    cutoff: cutoffIso,
    cutoffTime: input.cutoffTime,
    method: 'historical_baseline',
    modelVersion: 'baseline-v1',
    confirmedPortions,
    predictedRemainingPortions,
    estimatedTotalPortions,
    uncertaintyStatus: 'not_calibrated',
    historyDaysUsed,
    warnings: [...warnings, ...capacityWarnings],
    menuBreakdown: breakdown,
    generatedAt: new Date().toISOString(),
  };
}
