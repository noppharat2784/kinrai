import test from 'node:test';
import assert from 'node:assert/strict';
import { V6ReservationRepository } from '../server/services/v6ReservationService';
import {
  computeDonutBreakdown,
  computeFulfillmentBreakdown,
  computeMenuReservationRanking,
  computePickupWindowBars,
  getRowOperationalState,
  groupKitchenPreparationWindows,
  groupRowsByMenu,
} from '../src/components/vendor/vendorMetrics';

test('Vendor Visual Metrics: Scenario A handles open slots, bookings, cancellations, and closed/expired slot separation', async () => {
  const repo = new V6ReservationRepository('scenario_a', '2099-12-21');
  const offers = repo.getStudentOffers({ serviceDate: '2099-12-21' });
  const kaphrao = offers.find((o) => o.offer.menuName === 'กะเพราไก่')!;
  const garlic = offers.find((o) => o.offer.menuName === 'ข้าวไก่กระเทียม')!;
  const tomyum = offers.find((o) => o.offer.menuName === 'ข้าวผัดต้มยำทะเลแห้ง')!;

  const nowFutureBeforeCutoff = Date.parse('2099-12-21T10:00:00+07:00');

  // Book 3 kaphrao (12:00-12:10) and cancel 1 -> 2 active booked, 1 cancelled
  const b1 = await repo.createReservation({
    userId: 's_1',
    offerId: kaphrao.offer.id,
    slotId: kaphrao.slots[0].id,
    quantity: 2,
    clientRequestId: 'vm_req_1',
    nowMs: nowFutureBeforeCutoff,
  });
  const b2 = await repo.createReservation({
    userId: 's_2',
    offerId: kaphrao.offer.id,
    slotId: kaphrao.slots[0].id,
    quantity: 1,
    clientRequestId: 'vm_req_2',
    nowMs: nowFutureBeforeCutoff,
  });
  await repo.cancelReservation({
    reservationId: b2.reservation.id,
    actorUserId: 's_2',
    actorRole: 'student',
    nowMs: nowFutureBeforeCutoff,
  });

  // Transition b1 to ready (2 dishes ready; still undelivered, NOT needing cooking)
  await repo.updateReservationStatus({
    reservationId: b1.reservation.id,
    stallId: 'stall_1',
    nextStatus: 'ready',
  });

  // Book 1 garlic (12:00-12:10), keep confirmed (1 dish needs cooking)
  await repo.createReservation({
    userId: 's_3',
    offerId: garlic.offer.id,
    slotId: garlic.slots[0].id,
    quantity: 1,
    clientRequestId: 'vm_req_3',
    nowMs: nowFutureBeforeCutoff,
  });

  // Close tomyum (12:20-12:30, quota 8, booked 0) -> 8 closed remaining, NOT currently open available!
  await repo.updateSlotQuotaAndStatus({
    slotId: tomyum.slots[0].id,
    stallId: 'stall_1',
    status: 'closed',
  });

  const summary = repo.getVendorSummary({ stallId: 'stall_1', serviceDate: '2099-12-21' });

  // Published quota = 20 + 4 + 8 = 32; Booked = 2 + 1 = 3; Available = 18 + 3 + 8 = 29
  assert.equal(summary.totalPublishedQuota, 32);
  assert.equal(summary.totalAllocatedQty, 3);
  assert.equal(summary.totalAvailableQty, 29);
  assert.equal(summary.cancelledQty, 1);

  const donut = computeDonutBreakdown(summary, nowFutureBeforeCutoff);
  assert.equal(donut.allocatedQty, 3);
  assert.equal(donut.openRemainingQty, 21); // 18 kaphrao + 3 garlic
  assert.equal(donut.closedOrExpiredRemainingQty, 8); // 8 closed tomyum
  assert.equal(donut.allocatedPct, 9);

  // Fulfillment separates confirmed (1), ready (2), collected (0), cancelled (1)
  const fulfillment = computeFulfillmentBreakdown(summary);
  assert.equal(fulfillment.confirmedQty, 1);
  assert.equal(fulfillment.readyQty, 2);
  assert.equal(fulfillment.collectedQty, 0);
  assert.equal(fulfillment.cancelledQty, 1);
  assert.equal(fulfillment.activeAllocatedQty, 3);

  // Pickup window bars sorted chronologically: 12:00-12:10 then 12:20-12:30
  const bars = computePickupWindowBars(summary.rows, nowFutureBeforeCutoff);
  assert.equal(bars.length, 2);
  assert.equal(bars[0].slotLabel, '12:00 - 12:10');
  assert.equal(bars[0].totalQuota, 24);
  assert.equal(bars[0].totalBooked, 3);
  assert.equal(bars[0].openRemainingQty, 21);
  assert.equal(bars[1].slotLabel, '12:20 - 12:30');
  assert.equal(bars[1].closedOrExpiredRemainingQty, 8);

  // Expired detection when nowMs is past 12:00 startTime
  const after1205 = Date.parse('2099-12-21T12:05:00+07:00');
  const kaphraoRow = summary.rows.find((r) => r.menuName === 'กะเพราไก่')!;
  const tomyumRow = summary.rows.find((r) => r.menuName === 'ข้าวผัดต้มยำทะเลแห้ง')!;
  assert.equal(getRowOperationalState(kaphraoRow, after1205), 'expired');
  assert.equal(getRowOperationalState(tomyumRow, after1205), 'closed');

  // Menu grouping and ranking
  const grouped = groupRowsByMenu(summary.rows);
  assert.equal(grouped.length, 3);
  const ranking = computeMenuReservationRanking(summary.rows);
  assert.equal(ranking[0].menuName, 'กะเพราไก่');
  assert.equal(ranking[0].bookedQty, 2);

  // Kitchen groups
  const kitchen = groupKitchenPreparationWindows(
    summary.rows,
    summary.reservations,
    nowFutureBeforeCutoff
  );
  assert.equal(kitchen[0].confirmedQty, 1);
  assert.equal(kitchen[0].readyQty, 2);
  assert.equal(kitchen[0].cancelledQty, 1);
  assert.equal(kitchen[0].isNextUrgent, true);
});

test('Vendor Visual Metrics: Scenario B matches 10 booked + 8 waitlist and handles zero quota & no-show safely', async () => {
  const repoB = new V6ReservationRepository('scenario_b', '2099-12-21');
  const summaryB = repoB.getVendorSummary({ stallId: 'stall_1', serviceDate: '2099-12-21' });
  const nowBefore = Date.parse('2099-12-21T10:00:00+07:00');

  const donutB = computeDonutBreakdown(summaryB, nowBefore);
  assert.equal(donutB.totalPublishedQuota, 10);
  assert.equal(donutB.allocatedQty, 10);
  assert.equal(donutB.openRemainingQty, 0);
  assert.equal(donutB.allocatedPct, 100);
  assert.equal(summaryB.rows[0].activeInterestedUsers, 8);
  assert.equal(getRowOperationalState(summaryB.rows[0], nowBefore), 'full');

  // Mark one reservation as no_show and one as collected
  await repoB.updateReservationStatus({
    reservationId: summaryB.reservations[0].id,
    stallId: 'stall_1',
    nextStatus: 'no_show',
  });
  await repoB.updateReservationStatus({
    reservationId: summaryB.reservations[1].id,
    stallId: 'stall_1',
    nextStatus: 'ready',
  });
  await repoB.updateReservationStatus({
    reservationId: summaryB.reservations[1].id,
    stallId: 'stall_1',
    nextStatus: 'collected',
  });

  const updatedB = repoB.getVendorSummary({ stallId: 'stall_1', serviceDate: '2099-12-21' });
  const fulfillmentB = computeFulfillmentBreakdown(updatedB);
  assert.equal(fulfillmentB.confirmedQty, 8);
  assert.equal(fulfillmentB.readyQty, 0);
  assert.equal(fulfillmentB.collectedQty, 1);
  assert.equal(fulfillmentB.noShowQty, 1);

  // Zero-quota safety check
  const emptyDonut = computeDonutBreakdown(null);
  assert.equal(emptyDonut.totalPublishedQuota, 0);
  assert.equal(emptyDonut.allocatedPct, 0);

  const zeroQuotaDonut = computeDonutBreakdown({
    ...updatedB,
    totalPublishedQuota: 0,
    totalAllocatedQty: 0,
    totalAvailableQty: 0,
    rows: [
      {
        ...updatedB.rows[0],
        quota: 0,
        bookedQty: 0,
        availableQty: 0,
      },
    ],
  });
  assert.equal(zeroQuotaDonut.allocatedPct, 0);
  assert.equal(
    getRowOperationalState(
      { ...updatedB.rows[0], quota: 0, bookedQty: 0, availableQty: 0 },
      nowBefore
    ),
    'zero_quota'
  );
});
