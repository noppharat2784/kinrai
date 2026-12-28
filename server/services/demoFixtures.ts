import { hydrateSlot } from '../../src/domain/capacity.ts';
import { DEFAULT_DEMO_SERVICE_DATE, getWeekdayFromServiceDate } from '../../src/domain/date.ts';
import type {
  HistoricalObservation,
  PickupSlot,
  SlotReservation,
  StockSnapshot,
} from '../../src/domain/types.ts';

export interface DemoStallMeta {
  stallId: string;
  stallName: string;
}

export const DEMO_STALLS: DemoStallMeta[] = [
  { stallId: 'stall_1', stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง' },
  { stallId: 'stall_2', stallName: 'ร้านข้าวมันไก่ VU' },
  { stallId: 'stall_3', stallName: 'ก๋วยเตี๋ยวเรือมิตรภาพ' },
  { stallId: 'stall_4', stallName: 'เย็นใจ ชงดี & เบเกอรี่' },
  { stallId: 'stall_5', stallName: 'ร้านข้าวแกงปักษ์ใต้ เมืองคอน' },
];

export const DEMO_MENUS: StockSnapshot[] = [
  {
    menuId: 'menu_1_1',
    menuName: 'ข้าวราดกะเพราหมูสับ',
    stallId: 'stall_1',
    price: 45,
    openingStock: 45,
    workloadUnits: 1,
  },
  {
    menuId: 'menu_1_2',
    menuName: 'ข้าวผัดต้มยำทะเลแห้ง',
    stallId: 'stall_1',
    price: 55,
    openingStock: 25,
    workloadUnits: 1,
  },
  {
    menuId: 'menu_1_3',
    menuName: 'ข้าวหมูกระเทียมพริกไทย',
    stallId: 'stall_1',
    price: 45,
    openingStock: 22,
    workloadUnits: 1,
  },
  {
    menuId: 'menu_2_1',
    menuName: 'ข้าวมันไก่ต้มสูตรพิเศษ',
    stallId: 'stall_2',
    price: 40,
    openingStock: 40,
    workloadUnits: 1,
  },
  {
    menuId: 'menu_2_3',
    menuName: 'ข้าวมันไก่ผสม (ต้ม + ทอด)',
    stallId: 'stall_2',
    price: 50,
    openingStock: 35,
    workloadUnits: 1,
  },
  {
    menuId: 'menu_3_1',
    menuName: 'ก๋วยเตี๋ยวเรือหมูน้ำตกเข้มข้น',
    stallId: 'stall_3',
    price: 40,
    openingStock: 35,
    workloadUnits: 1,
  },
  {
    menuId: 'menu_4_1',
    menuName: 'ชาไทยพ่นไฟเฉาก๊วย',
    stallId: 'stall_4',
    price: 35,
    openingStock: 50,
    workloadUnits: 1,
  },
  {
    menuId: 'menu_5_1',
    menuName: 'ข้าวแกงราด 2 อย่าง',
    stallId: 'stall_5',
    price: 40,
    openingStock: 30,
    workloadUnits: 1,
  },
];

export function buildDefaultSlotsForStall(stallId: string, serviceDate: string): PickupSlot[] {
  if (stallId === 'stall_1' && serviceDate === DEFAULT_DEMO_SERVICE_DATE) {
    // Reconciles exact 3 + 4 + 6 + 8 + 5 + 5 + 3 + 1 = 35 confirmed portions
    // 12:00 is FULL (20 - 10 - 2 = 8 cap, 8 reserved => 0 available)
    // 12:10 is OPEN (20 - 6 - 2 = 12 cap, 5 reserved => 7 available)
    const spec = [
      { code: '1130', startTime: '11:30', endTime: '11:40', capacity: 16, walkInReserve: 8, buffer: 2, reservedWorkload: 3 },
      { code: '1140', startTime: '11:40', endTime: '11:50', capacity: 18, walkInReserve: 8, buffer: 2, reservedWorkload: 4 },
      { code: '1150', startTime: '11:50', endTime: '12:00', capacity: 20, walkInReserve: 8, buffer: 2, reservedWorkload: 6 },
      { code: '1200', startTime: '12:00', endTime: '12:10', capacity: 20, walkInReserve: 10, buffer: 2, reservedWorkload: 8 },
      { code: '1210', startTime: '12:10', endTime: '12:20', capacity: 20, walkInReserve: 6, buffer: 2, reservedWorkload: 5 },
      { code: '1220', startTime: '12:20', endTime: '12:30', capacity: 20, walkInReserve: 8, buffer: 2, reservedWorkload: 5 },
      { code: '1230', startTime: '12:30', endTime: '12:40', capacity: 18, walkInReserve: 8, buffer: 2, reservedWorkload: 3 },
      { code: '1240', startTime: '12:40', endTime: '12:50', capacity: 16, walkInReserve: 6, buffer: 2, reservedWorkload: 1 },
    ];
    return spec.map((s) =>
      hydrateSlot({
        slotId: `${stallId}_${serviceDate}_${s.code}`,
        stallId,
        serviceDate,
        startTime: s.startTime,
        endTime: s.endTime,
        label: `${s.startTime} - ${s.endTime}`,
        capacity: s.capacity,
        walkInReserve: s.walkInReserve,
        buffer: s.buffer,
        reservedWorkload: s.reservedWorkload,
        version: 1,
      })
    );
  }

  const genericTimes = [
    { code: '1130', startTime: '11:30', endTime: '11:40', capacity: 16, walkInReserve: 6, buffer: 2 },
    { code: '1140', startTime: '11:40', endTime: '11:50', capacity: 16, walkInReserve: 6, buffer: 2 },
    { code: '1150', startTime: '11:50', endTime: '12:00', capacity: 18, walkInReserve: 8, buffer: 2 },
    { code: '1200', startTime: '12:00', endTime: '12:10', capacity: 18, walkInReserve: 8, buffer: 2 },
    { code: '1210', startTime: '12:10', endTime: '12:20', capacity: 18, walkInReserve: 6, buffer: 2 },
    { code: '1220', startTime: '12:20', endTime: '12:30', capacity: 16, walkInReserve: 6, buffer: 2 },
  ];

  return genericTimes.map((s) =>
    hydrateSlot({
      slotId: `${stallId}_${serviceDate}_${s.code}`,
      stallId,
      serviceDate,
      startTime: s.startTime,
      endTime: s.endTime,
      label: `${s.startTime} - ${s.endTime}`,
      capacity: s.capacity,
      walkInReserve: s.walkInReserve,
      buffer: s.buffer,
      reservedWorkload: 0,
      version: 1,
    })
  );
}

/**
 * Builds the canonical 35 confirmed portions for stall_1 at 2026-12-21T08:45:00+07:00
 * matching slot workloads (3+4+6+8+5+5+3+1 = 35) and menu totals (17 + 10 + 8 = 35).
 */
export function buildInitialDemoReservations(): SlotReservation[] {
  const serviceDate = DEFAULT_DEMO_SERVICE_DATE;
  const stallId = 'stall_1';
  const stallName = 'ครัวเจ๊สมศรี อาหารตามสั่ง';
  const confirmedAt = `${serviceDate}T08:45:00+07:00`;

  const distributions: Array<{
    code: string;
    label: string;
    menuId: string;
    menuName: string;
    unitPrice: number;
    qty: number;
  }> = [
    // 11:30 => 3
    { code: '1130', label: '11:30 - 11:40', menuId: 'menu_1_1', menuName: 'ข้าวราดกะเพราหมูสับ', unitPrice: 45, qty: 2 },
    { code: '1130', label: '11:30 - 11:40', menuId: 'menu_1_3', menuName: 'ข้าวหมูกระเทียมพริกไทย', unitPrice: 45, qty: 1 },
    // 11:40 => 4
    { code: '1140', label: '11:40 - 11:50', menuId: 'menu_1_1', menuName: 'ข้าวราดกะเพราหมูสับ', unitPrice: 45, qty: 2 },
    { code: '1140', label: '11:40 - 11:50', menuId: 'menu_1_2', menuName: 'ข้าวผัดต้มยำทะเลแห้ง', unitPrice: 55, qty: 2 },
    // 11:50 => 6
    { code: '1150', label: '11:50 - 12:00', menuId: 'menu_1_1', menuName: 'ข้าวราดกะเพราหมูสับ', unitPrice: 45, qty: 3 },
    { code: '1150', label: '11:50 - 12:00', menuId: 'menu_1_2', menuName: 'ข้าวผัดต้มยำทะเลแห้ง', unitPrice: 55, qty: 2 },
    { code: '1150', label: '11:50 - 12:00', menuId: 'menu_1_3', menuName: 'ข้าวหมูกระเทียมพริกไทย', unitPrice: 45, qty: 1 },
    // 12:00 => 8 (Full)
    { code: '1200', label: '12:00 - 12:10', menuId: 'menu_1_1', menuName: 'ข้าวราดกะเพราหมูสับ', unitPrice: 45, qty: 4 },
    { code: '1200', label: '12:00 - 12:10', menuId: 'menu_1_2', menuName: 'ข้าวผัดต้มยำทะเลแห้ง', unitPrice: 55, qty: 2 },
    { code: '1200', label: '12:00 - 12:10', menuId: 'menu_1_3', menuName: 'ข้าวหมูกระเทียมพริกไทย', unitPrice: 45, qty: 2 },
    // 12:10 => 5 (Open: 7 free)
    { code: '1210', label: '12:10 - 12:20', menuId: 'menu_1_1', menuName: 'ข้าวราดกะเพราหมูสับ', unitPrice: 45, qty: 3 },
    { code: '1210', label: '12:10 - 12:20', menuId: 'menu_1_2', menuName: 'ข้าวผัดต้มยำทะเลแห้ง', unitPrice: 55, qty: 1 },
    { code: '1210', label: '12:10 - 12:20', menuId: 'menu_1_3', menuName: 'ข้าวหมูกระเทียมพริกไทย', unitPrice: 45, qty: 1 },
    // 12:20 => 5
    { code: '1220', label: '12:20 - 12:30', menuId: 'menu_1_1', menuName: 'ข้าวราดกะเพราหมูสับ', unitPrice: 45, qty: 2 },
    { code: '1220', label: '12:20 - 12:30', menuId: 'menu_1_2', menuName: 'ข้าวผัดต้มยำทะเลแห้ง', unitPrice: 55, qty: 2 },
    { code: '1220', label: '12:20 - 12:30', menuId: 'menu_1_3', menuName: 'ข้าวหมูกระเทียมพริกไทย', unitPrice: 45, qty: 1 },
    // 12:30 => 3
    { code: '1230', label: '12:30 - 12:40', menuId: 'menu_1_1', menuName: 'ข้าวราดกะเพราหมูสับ', unitPrice: 45, qty: 1 },
    { code: '1230', label: '12:30 - 12:40', menuId: 'menu_1_2', menuName: 'ข้าวผัดต้มยำทะเลแห้ง', unitPrice: 55, qty: 1 },
    { code: '1230', label: '12:30 - 12:40', menuId: 'menu_1_3', menuName: 'ข้าวหมูกระเทียมพริกไทย', unitPrice: 45, qty: 1 },
    // 12:40 => 1
    { code: '1240', label: '12:40 - 12:50', menuId: 'menu_1_3', menuName: 'ข้าวหมูกระเทียมพริกไทย', unitPrice: 45, qty: 1 },
  ];

  return distributions.map((d, idx) => ({
    reservationId: `seed_res_${idx + 1}`,
    ownerUid: `demo_student_${(idx % 6) + 1}`,
    stallId,
    stallName,
    serviceDate,
    slotId: `${stallId}_${serviceDate}_${d.code}`,
    slotLabel: d.label,
    items: [
      {
        menuId: d.menuId,
        menuName: d.menuName,
        unitPrice: d.unitPrice,
        quantity: d.qty,
        workloadUnits: 1,
      },
    ],
    totalPortions: d.qty,
    totalWorkload: d.qty,
    totalAmount: d.unitPrice * d.qty,
    status: 'confirmed',
    confirmedAt,
    createdAt: confirmedAt,
    updatedAt: confirmedAt,
    idempotencyKey: `seed_idem_${idx + 1}`,
    datasetMode: 'synthetic_demo',
    channel: 'preorder',
    queueNumber: `VU-${200 + idx}`,
    isDemoPayment: true,
    note: 'Seeded pre-order before 09:00 cutoff',
  }));
}

/**
 * Historical weekday observations for baseline forecasting.
 * Monday (weekday = 1) averages post-cutoff remaining demand for stall_1:
 *   menu_1_1 = 28, menu_1_2 = 15, menu_1_3 = 14 => exact R = 57 portions!
 * Includes a closed shop holiday row (shopOpen: false) to verify closed days are excluded.
 */
export function buildInitialHistoricalObservations(): HistoricalObservation[] {
  const targetWeekday = getWeekdayFromServiceDate(DEFAULT_DEMO_SERVICE_DATE); // 1 (Monday)
  const pastMondays = ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'];

  const rows: HistoricalObservation[] = [];

  pastMondays.forEach((d, idx) => {
    // Symmetric perturbations around 28, 15, 14 so average is exact 28, 15, 14
    const deltas = [-2, 2, -1, 1];
    const delta = deltas[idx] ?? 0;

    rows.push(
      {
        id: `obs_s1_m1_${d}`,
        stallId: 'stall_1',
        menuId: 'menu_1_1',
        menuName: 'ข้าวราดกะเพราหมูสับ',
        serviceDate: d,
        weekday: targetWeekday,
        cutoffTime: '09:00',
        shopOpen: true,
        confirmedAtCutoff: 16 + (idx % 2),
        postCutoffPreorders: 10 + delta,
        walkInFulfilled: 18,
        totalObservedDemand: 44 + delta,
        wastePortions: 2,
        stockoutFlag: false,
        unmetRequests: 0,
        datasetMode: 'synthetic_demo',
      },
      {
        id: `obs_s1_m2_${d}`,
        stallId: 'stall_1',
        menuId: 'menu_1_2',
        menuName: 'ข้าวผัดต้มยำทะเลแห้ง',
        serviceDate: d,
        weekday: targetWeekday,
        cutoffTime: '09:00',
        shopOpen: true,
        confirmedAtCutoff: 9,
        postCutoffPreorders: 6 + delta,
        walkInFulfilled: 9,
        totalObservedDemand: 24 + delta,
        wastePortions: 1,
        stockoutFlag: false,
        unmetRequests: 0,
        datasetMode: 'synthetic_demo',
      },
      {
        id: `obs_s1_m3_${d}`,
        stallId: 'stall_1',
        menuId: 'menu_1_3',
        menuName: 'ข้าวหมูกระเทียมพริกไทย',
        serviceDate: d,
        weekday: targetWeekday,
        cutoffTime: '09:00',
        shopOpen: true,
        confirmedAtCutoff: 8,
        postCutoffPreorders: 5 + delta,
        walkInFulfilled: 9,
        totalObservedDemand: 22 + delta,
        wastePortions: 1,
        stockoutFlag: false,
        unmetRequests: 0,
        datasetMode: 'synthetic_demo',
      }
    );
  });

  // Closed holiday Sunday row — must be excluded by filterEligibleObservations
  rows.push({
    id: 'obs_s1_closed_holiday',
    stallId: 'stall_1',
    menuId: 'menu_1_1',
    menuName: 'ข้าวราดกะเพราหมูสับ',
    serviceDate: '2026-12-06',
    weekday: targetWeekday, // Intentionally same weekday tag to prove shopOpen filter guards it!
    cutoffTime: '09:00',
    shopOpen: false,
    confirmedAtCutoff: 0,
    postCutoffPreorders: 0,
    walkInFulfilled: 0,
    totalObservedDemand: 0,
    wastePortions: 0,
    stockoutFlag: false,
    unmetRequests: 0,
    datasetMode: 'synthetic_demo',
  });

  // Light history for stalls 2 & 3; leave stall_5 empty to test insufficient_data cleanly
  rows.push(
    {
      id: 'obs_s2_m1_prev',
      stallId: 'stall_2',
      menuId: 'menu_2_1',
      menuName: 'ข้าวมันไก่ต้มสูตรพิเศษ',
      serviceDate: '2026-12-14',
      weekday: targetWeekday,
      cutoffTime: '09:00',
      shopOpen: true,
      confirmedAtCutoff: 8,
      postCutoffPreorders: 9,
      walkInFulfilled: 16,
      totalObservedDemand: 33,
      wastePortions: 2,
      stockoutFlag: false,
      unmetRequests: 0,
      datasetMode: 'synthetic_demo',
    },
    {
      id: 'obs_s2_m3_prev',
      stallId: 'stall_2',
      menuId: 'menu_2_3',
      menuName: 'ข้าวมันไก่ผสม (ต้ม + ทอด)',
      serviceDate: '2026-12-14',
      weekday: targetWeekday,
      cutoffTime: '09:00',
      shopOpen: true,
      confirmedAtCutoff: 6,
      postCutoffPreorders: 8,
      walkInFulfilled: 14,
      totalObservedDemand: 28,
      wastePortions: 1,
      stockoutFlag: true,
      unmetRequests: 3,
      datasetMode: 'synthetic_demo',
    }
  );

  return rows;
}
