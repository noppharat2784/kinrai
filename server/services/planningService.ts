import {
  applyVendorCapacityEdit,
  canReserveSlot,
  hydrateSlot,
} from '../../src/domain/capacity.ts';
import {
  DEFAULT_CUTOFF_TIME,
  DEFAULT_DEMO_SERVICE_DATE,
  isValidServiceDate,
} from '../../src/domain/date.ts';
import { computeDeterministicForecast } from '../../src/domain/forecast.ts';
import type {
  ApprovedPlanRecord,
  CloseDayRecord,
  DatasetMode,
  ForecastRunResult,
  HistoricalObservation,
  PickupSlot,
  PlanningRecommendation,
  ReservationStatus,
  SlotMenuLine,
  SlotReservation,
  StockSnapshot,
} from '../../src/domain/types.ts';
import {
  buildDefaultSlotsForStall,
  buildInitialDemoReservations,
  buildInitialHistoricalObservations,
  DEMO_MENUS,
  DEMO_STALLS,
} from './demoFixtures.ts';

export class PlanningDomainError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export class DemoPlanningRepository {
  private slotsByKey = new Map<string, PickupSlot[]>();
  private reservations = new Map<string, SlotReservation>();
  private idempotencyIndex = new Map<string, string>();
  private observations: HistoricalObservation[] = [];
  private menuStocks = new Map<string, StockSnapshot>();
  private forecastRuns = new Map<string, ForecastRunResult>();
  private approvedPlans = new Map<string, ApprovedPlanRecord>();
  private closeDayRecords = new Map<string, CloseDayRecord>();
  private lockQueues = new Map<string, Promise<unknown>>();
  private queueCounter = 300;

  constructor() {
    this.resetDemoScenario();
  }

  private slotKey(stallId: string, serviceDate: string): string {
    return `${stallId}::${serviceDate}`;
  }

  private async withLock<T>(lockKey: string, task: () => Promise<T> | T): Promise<T> {
    const prev = this.lockQueues.get(lockKey) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => next);
    this.lockQueues.set(lockKey, chained);

    await prev;
    try {
      return await task();
    } finally {
      release();
      if (this.lockQueues.get(lockKey) === chained) {
        this.lockQueues.delete(lockKey);
      }
    }
  }

  resetDemoScenario(): void {
    this.slotsByKey.clear();
    this.reservations.clear();
    this.idempotencyIndex.clear();
    this.menuStocks.clear();
    this.forecastRuns.clear();
    this.approvedPlans.clear();
    this.closeDayRecords.clear();
    this.queueCounter = 300;

    for (const menu of DEMO_MENUS) {
      this.menuStocks.set(menu.menuId, { ...menu });
    }

    for (const stall of DEMO_STALLS) {
      this.slotsByKey.set(
        this.slotKey(stall.stallId, DEFAULT_DEMO_SERVICE_DATE),
        buildDefaultSlotsForStall(stall.stallId, DEFAULT_DEMO_SERVICE_DATE)
      );
    }

    for (const res of buildInitialDemoReservations()) {
      this.reservations.set(res.reservationId, {
        ...res,
        items: res.items.map((it) => ({ ...it })),
      });
      this.idempotencyIndex.set(res.idempotencyKey, res.reservationId);
    }

    this.observations = buildInitialHistoricalObservations();
  }

  private ensureStall(stallId: string): string {
    const found = DEMO_STALLS.find((s) => s.stallId === stallId);
    if (!found) {
      throw new PlanningDomainError(404, `ไม่พบร้านค้าที่ระบุ (${stallId})`);
    }
    return found.stallName;
  }

  private ensureSlots(stallId: string, serviceDate: string): PickupSlot[] {
    this.ensureStall(stallId);
    if (!isValidServiceDate(serviceDate)) {
      throw new PlanningDomainError(400, 'รูปแบบวันที่ให้บริการไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)');
    }
    const key = this.slotKey(stallId, serviceDate);
    let slots = this.slotsByKey.get(key);
    if (!slots) {
      slots = buildDefaultSlotsForStall(stallId, serviceDate);
      this.slotsByKey.set(key, slots);
    }
    return slots;
  }

  getSlots(stallId: string, serviceDate: string): PickupSlot[] {
    return this.ensureSlots(stallId, serviceDate).map((s) => ({ ...s }));
  }

  getMenuStocks(stallId?: string): StockSnapshot[] {
    const all = Array.from(this.menuStocks.values());
    return (stallId ? all.filter((m) => m.stallId === stallId) : all).map((m) => ({ ...m }));
  }

  listReservations(params: {
    stallId?: string;
    serviceDate?: string;
    datasetMode?: DatasetMode;
  }): SlotReservation[] {
    return Array.from(this.reservations.values())
      .filter((r) => (!params.stallId || r.stallId === params.stallId))
      .filter((r) => (!params.serviceDate || r.serviceDate === params.serviceDate))
      .filter((r) => (!params.datasetMode || r.datasetMode === params.datasetMode))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async updateSlotCapacity(params: {
    stallId: string;
    serviceDate: string;
    slotId: string;
    capacity: number;
    walkInReserve: number;
    buffer: number;
  }): Promise<{ slot: PickupSlot; warning: string | null }> {
    return this.withLock(this.slotKey(params.stallId, params.serviceDate), () => {
      const slots = this.ensureSlots(params.stallId, params.serviceDate);
      const idx = slots.findIndex((s) => s.slotId === params.slotId);
      if (idx === -1) {
        throw new PlanningDomainError(404, `ไม่พบช่วงเวลาที่ระบุ (${params.slotId})`);
      }

      const { updatedSlot, warning } = applyVendorCapacityEdit(slots[idx], {
        capacity: params.capacity,
        walkInReserve: params.walkInReserve,
        buffer: params.buffer,
      });

      slots[idx] = updatedSlot;
      return { slot: { ...updatedSlot }, warning };
    });
  }

  createForecast(params: {
    stallId: string;
    serviceDate: string;
    cutoffTime?: string;
    datasetMode?: DatasetMode;
  }): ForecastRunResult {
    const stallName = this.ensureStall(params.stallId);
    const serviceDate = params.serviceDate || DEFAULT_DEMO_SERVICE_DATE;
    if (!isValidServiceDate(serviceDate)) {
      throw new PlanningDomainError(400, 'รูปแบบวันที่ให้บริการไม่ถูกต้อง (YYYY-MM-DD)');
    }
    const cutoffTime = params.cutoffTime || DEFAULT_CUTOFF_TIME;
    const datasetMode: DatasetMode = params.datasetMode || 'synthetic_demo';

    const slots = this.ensureSlots(params.stallId, serviceDate);
    const menuStocks = this.getMenuStocks(params.stallId);
    const reservations = this.listReservations({
      stallId: params.stallId,
      serviceDate,
      datasetMode,
    });

    const run = computeDeterministicForecast({
      stallId: params.stallId,
      stallName,
      serviceDate,
      cutoffTime,
      datasetMode,
      reservations,
      observations: this.observations,
      menuStocks,
      slots,
    });

    this.forecastRuns.set(run.runId, run);
    return run;
  }

  getRecommendation(params: {
    stallId: string;
    serviceDate: string;
    cutoffTime?: string;
    datasetMode?: DatasetMode;
  }): PlanningRecommendation {
    const forecastRun = this.createForecast(params);
    const slots = this.getSlots(params.stallId, forecastRun.serviceDate);

    const totalSlotCapacity = slots.reduce((s, x) => s + x.capacity, 0);
    const totalWalkInReserve = slots.reduce((s, x) => s + x.walkInReserve, 0);
    const totalBuffer = slots.reduce((s, x) => s + x.buffer, 0);
    const totalPreorderLimit = slots.reduce((s, x) => s + x.preorderLimit, 0);
    const totalReservedWorkload = slots.reduce((s, x) => s + x.reservedWorkload, 0);
    const totalRemainingPreorderCapacity = slots.reduce((s, x) => s + x.available, 0);
    const overflowSlotIds = slots.filter((s) => s.isOverflow).map((s) => s.slotId);

    const capacityWarnings: string[] = [];
    for (const s of slots) {
      if (s.isOverflow) {
        capacityWarnings.push(
          `ช่วงเวลา ${s.label} มียอดจอง (${s.reservedWorkload}) เกินโควตาที่ตั้งใหม่ (${s.preorderLimit}) อยู่ ${s.overflowAmount} หน่วย`
        );
      }
    }

    const approvalKey = this.slotKey(params.stallId, forecastRun.serviceDate);
    const approvedPlan = this.approvedPlans.get(approvalKey) || null;

    return {
      forecastRun,
      slots,
      totalSlotCapacity,
      totalWalkInReserve,
      totalBuffer,
      totalPreorderLimit,
      totalReservedWorkload,
      totalRemainingPreorderCapacity,
      overflowSlotIds,
      capacityWarnings,
      approvedPlan,
    };
  }

  approvePlan(params: {
    stallId: string;
    serviceDate: string;
    forecastRunId: string;
    menuOverrides?: Record<string, number>;
    approvedBy: string;
    notes?: string;
  }): ApprovedPlanRecord {
    this.ensureStall(params.stallId);
    if (!isValidServiceDate(params.serviceDate)) {
      throw new PlanningDomainError(400, 'serviceDate ไม่ถูกต้อง');
    }

    const cleanOverrides: Record<string, number> = {};
    if (params.menuOverrides) {
      for (const [menuId, qty] of Object.entries(params.menuOverrides)) {
        const numeric = Math.max(0, Math.min(500, Math.round(Number(qty) || 0)));
        cleanOverrides[menuId] = numeric;
      }
    }

    const record: ApprovedPlanRecord = {
      planId: `plan_${Date.now()}`,
      forecastRunId: params.forecastRunId,
      stallId: params.stallId,
      serviceDate: params.serviceDate,
      menuOverrides: cleanOverrides,
      approvedBy: params.approvedBy || 'vendor_demo',
      approvedAt: new Date().toISOString(),
      notes: params.notes ? String(params.notes).slice(0, 300) : undefined,
    };

    this.approvedPlans.set(this.slotKey(params.stallId, params.serviceDate), record);
    return record;
  }

  async createReservation(params: {
    ownerUid: string;
    stallId: string;
    serviceDate: string;
    slotId: string;
    items: Array<{ menuId: string; quantity: number; notes?: string }>;
    idempotencyKey?: string;
    confirmedAt?: string;
    note?: string;
  }): Promise<{ reservation: SlotReservation; slot: PickupSlot; idempotentReplay: boolean }> {
    const key = this.slotKey(params.stallId, params.serviceDate);

    return this.withLock(key, () => {
      if (params.idempotencyKey && this.idempotencyIndex.has(params.idempotencyKey)) {
        const existingId = this.idempotencyIndex.get(params.idempotencyKey)!;
        const existingRes = this.reservations.get(existingId);
        if (existingRes) {
          const slots = this.ensureSlots(params.stallId, params.serviceDate);
          const slot = slots.find((s) => s.slotId === existingRes.slotId) || slots[0];
          return {
            reservation: { ...existingRes },
            slot: { ...slot },
            idempotentReplay: true,
          };
        }
      }

      const stallName = this.ensureStall(params.stallId);
      const slots = this.ensureSlots(params.stallId, params.serviceDate);
      const slotIdx = slots.findIndex((s) => s.slotId === params.slotId);
      if (slotIdx === -1) {
        throw new PlanningDomainError(404, 'ไม่พบช่วงเวลารับอาหารที่เลือก');
      }

      if (!Array.isArray(params.items) || params.items.length === 0) {
        throw new PlanningDomainError(400, 'กรุณาเลือกเมนูอาหารอย่างน้อย 1 รายการ');
      }

      // Server-side menu validation & pricing (never trust client price)
      const verifiedLines: SlotMenuLine[] = [];
      let totalPortions = 0;
      let totalWorkload = 0;
      let totalAmount = 0;

      for (const reqLine of params.items) {
        const qty = Math.floor(Number(reqLine.quantity));
        if (!Number.isFinite(qty) || qty <= 0 || qty > 20) {
          throw new PlanningDomainError(400, 'จำนวนอาหารต่อรายการต้องอยู่ระหว่าง 1 ถึง 20');
        }
        const menu = this.menuStocks.get(reqLine.menuId);
        if (!menu || menu.stallId !== params.stallId) {
          throw new PlanningDomainError(400, `เมนู ${reqLine.menuId} ไม่ได้อยู่ในร้าน ${stallName}`);
        }
        if (menu.openingStock < qty) {
          throw new PlanningDomainError(
            409,
            `สต็อกเมนู "${menu.menuName}" คงเหลือ ${menu.openingStock} จาน ไม่พอสำหรับ ${qty} จาน`
          );
        }

        const lineWorkload = qty * menu.workloadUnits;
        totalPortions += qty;
        totalWorkload += lineWorkload;
        totalAmount += menu.price * qty;

        verifiedLines.push({
          menuId: menu.menuId,
          menuName: menu.menuName,
          unitPrice: menu.price,
          quantity: qty,
          workloadUnits: menu.workloadUnits,
          notes: reqLine.notes ? String(reqLine.notes).slice(0, 200) : undefined,
        });
      }

      const targetSlot = slots[slotIdx];
      const capCheck = canReserveSlot(targetSlot, totalWorkload);
      if (capCheck.ok === false) {
        throw new PlanningDomainError(409, capCheck.reason);
      }

      // Deduct menu opening stock & update slot workload atomically inside lock
      for (const line of verifiedLines) {
        const m = this.menuStocks.get(line.menuId)!;
        this.menuStocks.set(line.menuId, {
          ...m,
          openingStock: m.openingStock - line.quantity,
        });
      }

      const updatedSlot = hydrateSlot({
        ...targetSlot,
        reservedWorkload: targetSlot.reservedWorkload + totalWorkload,
        version: targetSlot.version + 1,
      });
      slots[slotIdx] = updatedSlot;

      const nowIso = new Date().toISOString();
      const confirmedAt = params.confirmedAt || nowIso;
      const reservationId = `res_${Date.now()}_${++this.queueCounter}`;
      const idempotencyKey =
        params.idempotencyKey || `idem_${reservationId}`;

      const reservation: SlotReservation = {
        reservationId,
        ownerUid: params.ownerUid || 'demo_student',
        stallId: params.stallId,
        stallName,
        serviceDate: params.serviceDate,
        slotId: updatedSlot.slotId,
        slotLabel: updatedSlot.label,
        items: verifiedLines,
        totalPortions,
        totalWorkload,
        totalAmount,
        status: 'confirmed',
        confirmedAt,
        createdAt: nowIso,
        updatedAt: nowIso,
        idempotencyKey,
        datasetMode: 'synthetic_demo',
        channel: 'preorder',
        queueNumber: `VU-${this.queueCounter}`,
        isDemoPayment: true,
        note: params.note ? String(params.note).slice(0, 200) : undefined,
      };

      this.reservations.set(reservationId, reservation);
      this.idempotencyIndex.set(idempotencyKey, reservationId);

      return {
        reservation: { ...reservation },
        slot: { ...updatedSlot },
        idempotentReplay: false,
      };
    });
  }

  async cancelReservation(reservationId: string): Promise<{
    reservation: SlotReservation;
    slot: PickupSlot;
  }> {
    const existing = this.reservations.get(reservationId);
    if (!existing) {
      throw new PlanningDomainError(404, 'ไม่พบรายการจองที่ต้องการยกเลิก');
    }

    return this.withLock(this.slotKey(existing.stallId, existing.serviceDate), () => {
      const current = this.reservations.get(reservationId);
      if (!current) {
        throw new PlanningDomainError(404, 'ไม่พบรายการจองที่ต้องการยกเลิก');
      }
      if (current.status === 'cancelled') {
        throw new PlanningDomainError(409, 'รายการจองนี้ถูกยกเลิกไปแล้ว');
      }
      if (current.status !== 'confirmed') {
        throw new PlanningDomainError(
          409,
          `ไม่สามารถยกเลิกได้เนื่องจากสถานะปัจจุบันคือ ${current.status}`
        );
      }

      const slots = this.ensureSlots(current.stallId, current.serviceDate);
      const slotIdx = slots.findIndex((s) => s.slotId === current.slotId);
      if (slotIdx === -1) {
        throw new PlanningDomainError(404, 'ไม่พบข้อมูลช่วงเวลาของรายการจอง');
      }

      const updatedSlot = hydrateSlot({
        ...slots[slotIdx],
        reservedWorkload: Math.max(0, slots[slotIdx].reservedWorkload - current.totalWorkload),
        version: slots[slotIdx].version + 1,
      });
      slots[slotIdx] = updatedSlot;

      for (const line of current.items) {
        const m = this.menuStocks.get(line.menuId);
        if (m) {
          this.menuStocks.set(line.menuId, {
            ...m,
            openingStock: m.openingStock + line.quantity,
          });
        }
      }

      const cancelled: SlotReservation = {
        ...current,
        status: 'cancelled',
        updatedAt: new Date().toISOString(),
      };
      this.reservations.set(reservationId, cancelled);

      return {
        reservation: { ...cancelled },
        slot: { ...updatedSlot },
      };
    });
  }

  async updateReservationStatus(
    reservationId: string,
    nextStatus: ReservationStatus
  ): Promise<SlotReservation> {
    const existing = this.reservations.get(reservationId);
    if (!existing) {
      throw new PlanningDomainError(404, 'ไม่พบรายการจอง');
    }

    const allowedTransitions: Record<ReservationStatus, ReservationStatus[]> = {
      confirmed: ['cooking', 'cancelled'],
      cooking: ['ready'],
      ready: ['fulfilled'],
      fulfilled: [],
      cancelled: [],
      expired: [],
    };

    if (!allowedTransitions[existing.status].includes(nextStatus)) {
      throw new PlanningDomainError(
        409,
        `ไม่อนุญาตให้เปลี่ยนสถานะจาก ${existing.status} เป็น ${nextStatus}`
      );
    }

    const updated: SlotReservation = {
      ...existing,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    this.reservations.set(reservationId, updated);
    return { ...updated };
  }

  recordCloseDay(input: {
    stallId: string;
    serviceDate: string;
    actualPreorderFulfilled: number;
    actualWalkInServed: number;
    wastePortions: number;
    stockoutOccurred: boolean;
    unmetRequests: number;
    avoidableCostPerPortion: number;
    notes?: string;
    datasetMode?: DatasetMode;
  }): CloseDayRecord {
    this.ensureStall(input.stallId);
    if (!isValidServiceDate(input.serviceDate)) {
      throw new PlanningDomainError(400, 'รูปแบบวันที่ปิดยอดไม่ถูกต้อง (YYYY-MM-DD)');
    }

    const record: CloseDayRecord = {
      id: `closeday_${input.stallId}_${input.serviceDate}`,
      stallId: input.stallId,
      serviceDate: input.serviceDate,
      actualPreorderFulfilled: Math.max(0, Math.round(Number(input.actualPreorderFulfilled) || 0)),
      actualWalkInServed: Math.max(0, Math.round(Number(input.actualWalkInServed) || 0)),
      wastePortions: Math.max(0, Math.round(Number(input.wastePortions) || 0)),
      stockoutOccurred: Boolean(input.stockoutOccurred),
      unmetRequests: Math.max(0, Math.round(Number(input.unmetRequests) || 0)),
      avoidableCostPerPortion: Math.max(0, Math.round(Number(input.avoidableCostPerPortion) || 0)),
      notes: input.notes ? String(input.notes).trim().slice(0, 300) : '',
      datasetMode: input.datasetMode === 'live_pilot' ? 'live_pilot' : 'synthetic_demo',
      recordedAt: new Date().toISOString(),
    };

    this.closeDayRecords.set(this.slotKey(record.stallId, record.serviceDate), record);
    return record;
  }

  getCloseDay(stallId: string, serviceDate: string): CloseDayRecord | null {
    return this.closeDayRecords.get(this.slotKey(stallId, serviceDate)) || null;
  }
}

export const demoPlanningRepo = new DemoPlanningRepository();
