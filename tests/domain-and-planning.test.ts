import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVendorCapacityEdit,
  canReserveSlot,
  computeSlotCapacity,
  hydrateSlot,
} from '../src/domain/capacity';
import {
  computeDeterministicForecast,
  filterEligibleObservations,
  filterEligibleReservations,
} from '../src/domain/forecast';
import {
  computeMae,
  computeScenarioEconomics,
  computeWape,
  summarizeTodayFulfilledSales,
} from '../src/domain/metrics';
import { DEFAULT_DEMO_SERVICE_DATE } from '../src/domain/date';
import {
  buildDefaultSlotsForStall,
  buildInitialDemoReservations,
  buildInitialHistoricalObservations,
  DEMO_MENUS,
} from '../server/services/demoFixtures';
import {
  DemoPlanningRepository,
  PlanningDomainError,
} from '../server/services/planningService';
import { generateGroundedPlanExplanation } from '../server/services/explainService';

test('1. Canonical stall_1 forecast at 2026-12-21 09:00 produces C=35, R=57, D=92', () => {
  const repo = new DemoPlanningRepository();
  const run = repo.createForecast({
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    cutoffTime: '09:00',
    datasetMode: 'synthetic_demo',
  });

  assert.equal(run.confirmedPortions, 35);
  assert.equal(run.predictedRemainingPortions, 57);
  assert.equal(run.estimatedTotalPortions, 92);
  assert.equal(run.method, 'historical_baseline');
  assert.equal(run.modelVersion, 'baseline-v1');
  assert.equal(run.uncertaintyStatus, 'not_calibrated');
  assert.equal(run.datasetMode, 'synthetic_demo');
  assert.equal(run.historyDaysUsed, 4);

  const byMenu = Object.fromEntries(run.menuBreakdown.map((m) => [m.menuId, m]));
  assert.equal(byMenu.menu_1_1.confirmedPortions, 17);
  assert.equal(byMenu.menu_1_1.predictedRemainingPortions, 28);
  assert.equal(byMenu.menu_1_2.confirmedPortions, 10);
  assert.equal(byMenu.menu_1_2.predictedRemainingPortions, 15);
  assert.equal(byMenu.menu_1_3.confirmedPortions, 8);
  assert.equal(byMenu.menu_1_3.predictedRemainingPortions, 14);
});

test('2. Signal & dataset hygiene: excludes cancelled/expired, closed shop days, synthetic_demo vs live_pilot, and future-date fulfilled sales', () => {
  const baseReservations = buildInitialDemoReservations();
  const extraReservations = [
    ...baseReservations,
    {
      ...baseReservations[0],
      reservationId: 'cancelled_1',
      status: 'cancelled' as const,
      totalPortions: 10,
    },
    {
      ...baseReservations[0],
      reservationId: 'expired_1',
      status: 'expired' as const,
      totalPortions: 10,
    },
    {
      ...baseReservations[0],
      reservationId: 'live_today_fulfilled',
      status: 'fulfilled' as const,
      datasetMode: 'live_pilot' as const,
      items: [{ ...baseReservations[0].items[0], quantity: 4 }],
      totalPortions: 4,
      totalAmount: 180,
    },
    {
      ...baseReservations[0],
      reservationId: 'live_future_fulfilled',
      status: 'fulfilled' as const,
      datasetMode: 'live_pilot' as const,
      serviceDate: '2026-12-22',
      totalPortions: 9,
      totalAmount: 405,
    },
  ];

  // Cancelled, expired, and live_pilot rows must not pollute synthetic_demo C(t)
  const eligibleDemo = filterEligibleReservations(extraReservations, {
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    datasetMode: 'synthetic_demo',
    atOrBeforeCutoffIso: `${DEFAULT_DEMO_SERVICE_DATE}T09:00:00+07:00`,
  });
  assert.equal(
    eligibleDemo.reduce((s, r) => s + r.totalPortions, 0),
    35
  );

  // Closed-shop row (shopOpen: false) in fixtures must be excluded even with same weekday
  const obs = buildInitialHistoricalObservations();
  const { rows: openRows } = filterEligibleObservations(obs, {
    stallId: 'stall_1',
    weekday: 1,
    datasetMode: 'synthetic_demo',
  });
  assert.ok(openRows.every((r) => r.shopOpen === true));
  assert.equal(openRows.some((r) => r.id === 'obs_s1_closed_holiday'), false);

  // synthetic_demo vs live_pilot forecast isolation
  const liveForecast = computeDeterministicForecast({
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    cutoffTime: '09:00',
    datasetMode: 'live_pilot',
    reservations: extraReservations,
    observations: obs,
    menuStocks: DEMO_MENUS.filter((m) => m.stallId === 'stall_1'),
    slots: buildDefaultSlotsForStall('stall_1', DEFAULT_DEMO_SERVICE_DATE),
  });
  assert.equal(liveForecast.confirmedPortions, 4);
  assert.equal(liveForecast.predictedRemainingPortions, 0);
  assert.equal(liveForecast.method, 'insufficient_data');

  // Future-date bookings excluded from today's fulfilled sales
  const liveSummary = summarizeTodayFulfilledSales(
    extraReservations,
    DEFAULT_DEMO_SERVICE_DATE,
    'live_pilot'
  );
  assert.equal(liveSummary.fulfilledCount, 1);
  assert.equal(liveSummary.fulfilledPortions, 4);
  assert.equal(liveSummary.totalAmount, 180);

  const demoSummary = summarizeTodayFulfilledSales(
    extraReservations,
    DEFAULT_DEMO_SERVICE_DATE,
    'synthetic_demo'
  );
  assert.equal(demoSummary.fulfilledPortions, 0);
});

test('3. Cutoff shift after 09:00 incorporates new confirmed booking into C(t) without double-counting D', async () => {
  const repo = new DemoPlanningRepository();
  // Book 3 portions of menu_1_1 at 10:15 (after 09:00 baseline cutoff)
  await repo.createReservation({
    ownerUid: 'student_after_0900',
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    slotId: `stall_1_${DEFAULT_DEMO_SERVICE_DATE}_1210`,
    items: [{ menuId: 'menu_1_1', quantity: 3 }],
    confirmedAt: `${DEFAULT_DEMO_SERVICE_DATE}T10:15:00+07:00`,
  });

  // At 09:00 cutoff: post-09:00 order is NOT yet confirmed => still 35 + 57 = 92
  const run0900 = repo.createForecast({
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    cutoffTime: '09:00',
  });
  assert.equal(run0900.confirmedPortions, 35);
  assert.equal(run0900.predictedRemainingPortions, 57);
  assert.equal(run0900.estimatedTotalPortions, 92);

  // At 10:30 cutoff: post-09:00 order is now in C(t)=38, and R(t) decreases by 3 to 54 => D stays 92
  const run1030 = repo.createForecast({
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    cutoffTime: '10:30',
  });
  assert.equal(run1030.confirmedPortions, 38);
  assert.equal(run1030.predictedRemainingPortions, 54);
  assert.equal(run1030.estimatedTotalPortions, 92);
});

test('4. stall_5 with zero historical rows returns insufficient_data and predictedRemainingPortions === 0', () => {
  const repo = new DemoPlanningRepository();
  const run = repo.createForecast({
    stallId: 'stall_5',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    cutoffTime: '09:00',
  });

  assert.equal(run.method, 'insufficient_data');
  assert.equal(run.historyDaysUsed, 0);
  assert.equal(run.confirmedPortions, 0);
  assert.equal(run.predictedRemainingPortions, 0);
  assert.equal(run.estimatedTotalPortions, 0);
  assert.ok(run.warnings.some((w) => w.includes('Insufficient history')));
});

test('5. Metrics math: WAPE division-by-zero protection, MAE calculation, and SCENARIO_ONLY economics', () => {
  assert.equal(computeWape([0, 0], [5, 5]), null);
  assert.equal(computeWape([], []), null);
  assert.equal(computeWape([50, 50], [45, 55]), 10);
  assert.equal(computeMae([40, 50], [45, 45]), 5);

  const econ = computeScenarioEconomics({
    avoidedWastePortionsPerDay: 5,
    avoidableCostPerPortion: 20,
    serviceDaysPerMonth: 22,
    incrementalSoldPortionsPerDay: 2,
    contributionMarginPerPortion: 15,
    addedOperationalCostPerMonth: 100,
    subscriptionFeePerMonth: 490,
  });
  assert.equal(econ.label, 'SCENARIO_ONLY');
  assert.equal(econ.grossAvoidableCostSavedPerMonth, 2200);
  assert.equal(econ.incrementalMarginPerMonth, 660);
  assert.equal(econ.netVendorBenefitPerMonth, 2270);
  assert.equal(econ.benefitToFeeRatio, 5.84);
});

test('6 & 11. Slot capacity math reconciles to 35, rejects full 12:00 and zero-capacity slots, accepts 12:10', async () => {
  const repo = new DemoPlanningRepository();
  const slots = repo.getSlots('stall_1', DEFAULT_DEMO_SERVICE_DATE);

  const sumReserved = slots.reduce((sum, s) => sum + s.reservedWorkload, 0);
  assert.equal(sumReserved, 35);

  const slot1200 = slots.find((s) => s.startTime === '12:00')!;
  assert.equal(slot1200.preorderLimit, 8);
  assert.equal(slot1200.reservedWorkload, 8);
  assert.equal(slot1200.available, 0);
  assert.equal(canReserveSlot(slot1200, 1).ok, false);

  const slot1210 = slots.find((s) => s.startTime === '12:10')!;
  assert.equal(slot1210.preorderLimit, 12);
  assert.equal(slot1210.reservedWorkload, 5);
  assert.equal(slot1210.available, 7);

  // 12:00 rejects with 409
  await assert.rejects(
    () =>
      repo.createReservation({
        ownerUid: 's1',
        stallId: 'stall_1',
        serviceDate: DEFAULT_DEMO_SERVICE_DATE,
        slotId: slot1200.slotId,
        items: [{ menuId: 'menu_1_1', quantity: 1 }],
      }),
    (err: unknown) => err instanceof PlanningDomainError && err.statusCode === 409
  );

  // Zero capacity slot rejects cleanly
  const zeroSlot = hydrateSlot({
    slotId: 'zero_slot',
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    startTime: '13:00',
    endTime: '13:10',
    label: '13:00 - 13:10',
    capacity: 0,
    walkInReserve: 0,
    buffer: 0,
    reservedWorkload: 0,
    version: 1,
  });
  assert.equal(canReserveSlot(zeroSlot, 1).ok, false);

  // 12:10 accepts 1 (7 -> 6) then 2 (6 -> 4)
  const r1 = await repo.createReservation({
    ownerUid: 's1',
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    slotId: slot1210.slotId,
    items: [{ menuId: 'menu_1_1', quantity: 1 }],
  });
  assert.equal(r1.slot.available, 6);

  const r2 = await repo.createReservation({
    ownerUid: 's2',
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    slotId: slot1210.slotId,
    items: [{ menuId: 'menu_1_1', quantity: 2 }],
  });
  assert.equal(r2.slot.available, 4);
});

test('7. Concurrency race test on last remaining seat of 12:10 allows strictly 1 booking', async () => {
  const repo = new DemoPlanningRepository();
  const slot1210Id = `stall_1_${DEFAULT_DEMO_SERVICE_DATE}_1210`;

  // Fill 6 of the 7 remaining seats, leaving strictly 1 seat
  const setup = await repo.createReservation({
    ownerUid: 'filler',
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    slotId: slot1210Id,
    items: [{ menuId: 'menu_1_1', quantity: 6 }],
  });
  assert.equal(setup.slot.available, 1);

  const [a, b] = await Promise.allSettled([
    repo.createReservation({
      ownerUid: 'racer_a',
      stallId: 'stall_1',
      serviceDate: DEFAULT_DEMO_SERVICE_DATE,
      slotId: slot1210Id,
      items: [{ menuId: 'menu_1_1', quantity: 1 }],
    }),
    repo.createReservation({
      ownerUid: 'racer_b',
      stallId: 'stall_1',
      serviceDate: DEFAULT_DEMO_SERVICE_DATE,
      slotId: slot1210Id,
      items: [{ menuId: 'menu_1_1', quantity: 1 }],
    }),
  ]);

  const fulfilled = [a, b].filter((r) => r.status === 'fulfilled');
  const rejected = [a, b].filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.ok(rejected[0].reason instanceof PlanningDomainError);
  assert.equal((rejected[0].reason as PlanningDomainError).statusCode, 409);

  const updated1210 = repo
    .getSlots('stall_1', DEFAULT_DEMO_SERVICE_DATE)
    .find((s) => s.slotId === slot1210Id)!;
  assert.equal(updated1210.available, 0);
  assert.equal(updated1210.reservedWorkload, 12);
});

test('8. Idempotency replay returns same reservation without double-booking capacity', async () => {
  const repo = new DemoPlanningRepository();
  const slot1210Id = `stall_1_${DEFAULT_DEMO_SERVICE_DATE}_1210`;

  const first = await repo.createReservation({
    ownerUid: 'idem_user',
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    slotId: slot1210Id,
    items: [{ menuId: 'menu_1_1', quantity: 2 }],
    idempotencyKey: 'key_retry_123',
  });
  assert.equal(first.idempotentReplay, false);
  assert.equal(first.slot.available, 5);

  const replay = await repo.createReservation({
    ownerUid: 'idem_user',
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    slotId: slot1210Id,
    items: [{ menuId: 'menu_1_1', quantity: 2 }],
    idempotencyKey: 'key_retry_123',
  });
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.reservation.reservationId, first.reservation.reservationId);
  assert.equal(replay.slot.available, 5);
});

test('9. Cancel reservation once releases slot capacity and stock; double cancel throws 409', async () => {
  const repo = new DemoPlanningRepository();
  const slot1210Id = `stall_1_${DEFAULT_DEMO_SERVICE_DATE}_1210`;

  const created = await repo.createReservation({
    ownerUid: 'cancel_user',
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    slotId: slot1210Id,
    items: [{ menuId: 'menu_1_1', quantity: 2 }],
  });
  assert.equal(created.slot.available, 5);

  const cancelled = await repo.cancelReservation(created.reservation.reservationId);
  assert.equal(cancelled.reservation.status, 'cancelled');
  assert.equal(cancelled.slot.available, 7);

  await assert.rejects(
    () => repo.cancelReservation(created.reservation.reservationId),
    (err: unknown) => err instanceof PlanningDomainError && err.statusCode === 409
  );
});

test('10. Vendor capacity reduction preserves confirmed reservations and flags overflow warning', async () => {
  const repo = new DemoPlanningRepository();
  const slot1210Id = `stall_1_${DEFAULT_DEMO_SERVICE_DATE}_1210`;

  // 12:10 starts with 5 reserved workload. Reduce capacity to 10 with walkInReserve 6, buffer 2 -> limit = 2 (< 5)
  const { slot, warning } = await repo.updateSlotCapacity({
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    slotId: slot1210Id,
    capacity: 10,
    walkInReserve: 6,
    buffer: 2,
  });

  assert.equal(slot.preorderLimit, 2);
  assert.equal(slot.reservedWorkload, 5);
  assert.equal(slot.available, 0);
  assert.equal(slot.isOverflow, true);
  assert.equal(slot.overflowAmount, 3);
  assert.ok(warning && warning.length > 0);

  // Pure function check as well
  const pureCheck = applyVendorCapacityEdit(
    hydrateSlot({
      slotId: 'x',
      stallId: 'stall_1',
      serviceDate: DEFAULT_DEMO_SERVICE_DATE,
      startTime: '12:10',
      endTime: '12:20',
      label: '12:10 - 12:20',
      capacity: 20,
      walkInReserve: 6,
      buffer: 2,
      reservedWorkload: 5,
      version: 1,
    }),
    { capacity: 10, walkInReserve: 6, buffer: 2 }
  );
  assert.equal(pureCheck.updatedSlot.isOverflow, true);
  assert.equal(computeSlotCapacity({ capacity: 10, walkInReserve: 6, buffer: 2, reservedWorkload: 5 }).overflowAmount, 3);
});

test('12. Cross-stall menu item throws 400 PlanningDomainError', async () => {
  const repo = new DemoPlanningRepository();
  await assert.rejects(
    () =>
      repo.createReservation({
        ownerUid: 'cross_stall_user',
        stallId: 'stall_1',
        serviceDate: DEFAULT_DEMO_SERVICE_DATE,
        slotId: `stall_1_${DEFAULT_DEMO_SERVICE_DATE}_1210`,
        items: [{ menuId: 'menu_2_1', quantity: 1 }],
      }),
    (err: unknown) => err instanceof PlanningDomainError && err.statusCode === 400
  );
});

test('13. Grounded explanation service returns structured read-only output without mutating recommendation', async () => {
  const repo = new DemoPlanningRepository();
  const recommendation = repo.getRecommendation({
    stallId: 'stall_1',
    serviceDate: DEFAULT_DEMO_SERVICE_DATE,
    cutoffTime: '09:00',
  });

  const explanation = await generateGroundedPlanExplanation({
    recommendation,
    vendorNote: 'วันนี้ฝนตกหนักช่วงเที่ยง',
    language: 'th',
  });

  assert.ok(explanation.summary.length > 10);
  assert.ok(explanation.keyDrivers.length >= 1);
  assert.ok(explanation.actionChecklist.length >= 1);
  assert.equal(explanation.detectedContext, 'rain_forecast');
  assert.ok(
    explanation.source === 'gemini' || explanation.source === 'deterministic_fallback'
  );
  // Recommendation numbers remain strictly unmutated
  assert.equal(recommendation.forecastRun.confirmedPortions, 35);
  assert.equal(recommendation.forecastRun.predictedRemainingPortions, 57);
  assert.equal(recommendation.forecastRun.estimatedTotalPortions, 92);
});
