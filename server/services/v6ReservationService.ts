import {
  buildBusinessOpportunityFacts,
  buildVendorDemandDiscoverySummary,
} from '../../src/domain/v6Intent.ts';
import {
  buildBusinessInsightFacts,
  buildVendorDashboardSummary,
  computeSlotAvailableQty,
  hydrateV6Slot,
  toBangkokTimestampIso,
  validateOfferAndSlotInputs,
  validateQuotaReduction,
  validateSlotBookingEligibility,
} from '../../src/domain/v6Reservation.ts';
import type {
  BusinessInsightFactSheet,
  BusinessOpportunityFactSheet,
  DemandIntentEvent,
  DemandInterest,
  DietaryMeta,
  EnrichedOfferWithSlots,
  ExplicitInterestStatus,
  OfferStatus,
  ReservationOffer,
  SlotStatus,
  StudentAssistantResponse,
  V6DatasetMode,
  V6DemoScenarioId,
  V6PickupSlot,
  V6Reservation,
  V6ReservationStatus,
  VendorDashboardSummary,
  VendorDemandDiscoverySummary,
  VendorNotificationEvent,
} from '../../src/domain/v6Types.ts';
import {
  buildV6ScenarioSeed,
  getDefaultActiveV6ServiceDate,
  V6_MENU_CATALOG,
  V6_STALLS,
} from './v6Fixtures.ts';
import type {
  V6MenuCatalogEntry,
  V6StallCatalog,
} from './v6Fixtures.ts';

export class V6DomainError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, message: string, code: string = 'V6_DOMAIN_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class V6ReservationRepository {
  private offers = new Map<string, ReservationOffer>();
  private slots = new Map<string, V6PickupSlot>();
  private reservations = new Map<string, V6Reservation>();
  private idempotencyIndex = new Map<string, string>(); // `${datasetMode}::${userId}::${clientRequestId}` -> reservationId
  private interests = new Map<string, DemandInterest>(); // `${datasetMode}::${userId}__${slotId}`
  private demandIntentEvents = new Map<string, DemandIntentEvent>(); // eventId -> DemandIntentEvent
  private intentRequestIndex = new Map<string, string>(); // `${datasetMode}::${requestId}` -> eventId
  private notifications: VendorNotificationEvent[] = [];
  private locks = new Map<string, Promise<void>>();
  private activeScenarioId: V6DemoScenarioId = 'scenario_a';
  private activeDemoServiceDate: string = getDefaultActiveV6ServiceDate();
  private refCounter = 300;

  constructor(initialScenario: V6DemoScenarioId = 'scenario_a', serviceDate?: string) {
    this.resetScenario(initialScenario, serviceDate);
  }

  private async withLock<T>(lockKey: string, task: () => Promise<T> | T): Promise<T> {
    const prev = this.locks.get(lockKey) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => current);
    this.locks.set(lockKey, chained);

    await prev;
    try {
      return await task();
    } finally {
      release();
      if (this.locks.get(lockKey) === chained) {
        this.locks.delete(lockKey);
      }
    }
  }

  /**
   * Resets ONLY `synthetic_demo` records. Never deletes `live_pilot` records.
   */
  resetScenario(
    scenarioId: V6DemoScenarioId = 'scenario_a',
    serviceDate?: string
  ): {
    scenarioId: V6DemoScenarioId;
    serviceDate: string;
    offersCount: number;
    slotsCount: number;
    reservationsCount: number;
    interestsCount: number;
  } {
    const seed = buildV6ScenarioSeed(scenarioId, serviceDate);
    this.activeScenarioId = scenarioId;
    this.activeDemoServiceDate = seed.serviceDate;

    // Remove synthetic_demo offers & their slots
    const demoOfferIds = new Set<string>();
    for (const [offerId, offer] of this.offers.entries()) {
      if (offer.datasetMode === 'synthetic_demo') {
        demoOfferIds.add(offerId);
        this.offers.delete(offerId);
      }
    }
    for (const [slotId, slot] of this.slots.entries()) {
      if (demoOfferIds.has(slot.offerId)) {
        this.slots.delete(slotId);
      }
    }
    for (const [resId, res] of this.reservations.entries()) {
      if (res.datasetMode === 'synthetic_demo') {
        this.reservations.delete(resId);
      }
    }
    for (const key of this.idempotencyIndex.keys()) {
      if (key.startsWith('synthetic_demo::')) {
        this.idempotencyIndex.delete(key);
      }
    }
    for (const [intrKey, intr] of this.interests.entries()) {
      if (intr.datasetMode === 'synthetic_demo') {
        this.interests.delete(intrKey);
      }
    }
    for (const [eventId, ev] of this.demandIntentEvents.entries()) {
      if (ev.datasetMode === 'synthetic_demo') {
        this.demandIntentEvents.delete(eventId);
      }
    }
    for (const reqKey of this.intentRequestIndex.keys()) {
      if (reqKey.startsWith('synthetic_demo::')) {
        this.intentRequestIndex.delete(reqKey);
      }
    }
    this.notifications = [];
    this.refCounter =
      scenarioId === 'scenario_b' ? 210 : scenarioId === 'scenario_c' ? 310 : 100;

    for (const offer of seed.offers) {
      this.offers.set(offer.id, offer);
    }
    for (const slot of seed.slots) {
      this.slots.set(slot.id, hydrateV6Slot(slot));
    }
    for (const res of seed.reservations) {
      this.reservations.set(res.id, res);
      this.idempotencyIndex.set(
        `synthetic_demo::${res.userId}::${res.clientRequestId}`,
        res.id
      );
    }
    for (const intr of seed.interests) {
      this.interests.set(`synthetic_demo::${intr.id}`, intr);
    }
    for (const ev of seed.demandIntentEvents) {
      this.demandIntentEvents.set(ev.eventId, ev);
      this.intentRequestIndex.set(`synthetic_demo::${ev.requestId}`, ev.eventId);
    }

    return {
      scenarioId: this.activeScenarioId,
      serviceDate: this.activeDemoServiceDate,
      offersCount: seed.offers.length,
      slotsCount: seed.slots.length,
      reservationsCount: seed.reservations.length,
      interestsCount: seed.interests.length,
    };
  }

  getMeta(): {
    activeScenarioId: V6DemoScenarioId;
    activeDemoServiceDate: string;
    stalls: V6StallCatalog[];
    catalog: V6MenuCatalogEntry[];
  } {
    return {
      activeScenarioId: this.activeScenarioId,
      activeDemoServiceDate: this.activeDemoServiceDate,
      stalls: V6_STALLS,
      catalog: V6_MENU_CATALOG,
    };
  }

  getStallById(stallId: string): V6StallCatalog {
    const found = V6_STALLS.find((s) => s.stallId === stallId);
    if (!found) {
      throw new V6DomainError(404, `ไม่พบข้อมูลร้านค้า (${stallId})`, 'STALL_NOT_FOUND');
    }
    return found;
  }

  getCatalogForStall(stallId: string): V6MenuCatalogEntry[] {
    this.getStallById(stallId);
    return V6_MENU_CATALOG.filter((m) => m.stallId === stallId);
  }

  private assertAuthorizedVendor(params: {
    stallId: string;
    actorRole?: 'vendor' | 'admin' | 'student';
    authorizedStallId?: string;
  }) {
    if (params.actorRole === 'student') {
      throw new V6DomainError(403, 'บัญชีนักศึกษาไม่มีสิทธิ์แก้ไขข้อมูลร้านค้า', 'FORBIDDEN');
    }
    if (params.authorizedStallId && params.authorizedStallId !== params.stallId && params.actorRole !== 'admin') {
      throw new V6DomainError(
        403,
        'ไม่มีสิทธิ์เข้าถึงหรือแก้ไขเมนูของร้านอื่น',
        'CROSS_STALL_FORBIDDEN'
      );
    }
  }

  async createOrPublishOfferAndSlot(input: {
    stallId: string;
    menuItemId?: string | null;
    menuName: string;
    description?: string;
    priceSatang: number;
    serviceDate: string;
    startTime: string;
    endTime: string;
    quota: number;
    offerStatus?: OfferStatus;
    dietary?: DietaryMeta;
    datasetMode?: V6DatasetMode;
    actorRole?: 'vendor' | 'admin' | 'student';
    authorizedStallId?: string;
  }): Promise<{ offer: ReservationOffer; slot: V6PickupSlot }> {
    this.assertAuthorizedVendor({
      stallId: input.stallId,
      actorRole: input.actorRole,
      authorizedStallId: input.authorizedStallId,
    });
    const stall = this.getStallById(input.stallId);
    const datasetMode: V6DatasetMode = input.datasetMode === 'live_pilot' ? 'live_pilot' : 'synthetic_demo';

    const check = validateOfferAndSlotInputs({
      menuName: input.menuName,
      priceSatang: input.priceSatang,
      serviceDate: input.serviceDate,
      startTime: input.startTime,
      endTime: input.endTime,
      quota: input.quota,
    });
    if (check.ok === false) {
      throw new V6DomainError(400, check.message, 'INVALID_OFFER_INPUT');
    }

    const cleanMenuName = input.menuName.trim().slice(0, 180);
    const catalogMatch =
      (input.menuItemId
        ? V6_MENU_CATALOG.find(
            (m) => m.stallId === input.stallId && m.menuItemId === input.menuItemId
          )
        : undefined) ??
      V6_MENU_CATALOG.find(
        (m) => m.stallId === input.stallId && m.menuName === cleanMenuName
      );

    if (input.menuItemId && !catalogMatch) {
      // Check if menuItemId belongs to another stall
      const foreign = V6_MENU_CATALOG.find((m) => m.menuItemId === input.menuItemId);
      if (foreign && foreign.stallId !== input.stallId) {
        throw new V6DomainError(
          403,
          'ไม่สามารถเลือกเมนูของร้านอื่นมาเผยแพร่ในร้านนี้ได้',
          'CROSS_STALL_MENU'
        );
      }
    }

    const resolvedMenuItemId =
      catalogMatch?.menuItemId ||
      `custom_${input.stallId}_${Date.now().toString(36)}`;

    const nowIso = new Date().toISOString();
    const lockKey = `offer_${datasetMode}_${input.stallId}_${cleanMenuName}_${input.serviceDate}`;

    return this.withLock(lockKey, () => {
      // Reuse existing offer for same stall + menuName + serviceDate + datasetMode if present
      let offer = Array.from(this.offers.values()).find(
        (o) =>
          o.datasetMode === datasetMode &&
          o.stallId === input.stallId &&
          o.serviceDate === input.serviceDate &&
          o.menuName === cleanMenuName
      );

      const nextOfferStatus: OfferStatus = input.offerStatus || 'published';
      if (!offer) {
        const offerId = `offer_${input.stallId}_${Date.now().toString(36)}_${Math.random()
          .toString(36)
          .slice(2, 6)}`;
        offer = {
          id: offerId,
          stallId: stall.stallId,
          stallName: stall.stallName,
          menuItemId: resolvedMenuItemId,
          menuName: cleanMenuName,
          description:
            input.description?.trim() ||
            catalogMatch?.description ||
            `เปิดรับจองรอบเวลา ${input.startTime} - ${input.endTime} น.`,
          priceSatang: input.priceSatang,
          serviceDate: input.serviceDate,
          status: nextOfferStatus,
          dietary:
            input.dietary ||
            catalogMatch?.dietary || {
              spicyLevel: 'unknown',
              dietaryTags: [],
              allergensKnown: false,
              allergenNote: 'ร้านยังไม่ระบุระดับความเผ็ดและสารก่อภูมิแพ้',
            },
          datasetMode,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      } else {
        offer = {
          ...offer,
          priceSatang: input.priceSatang,
          status: nextOfferStatus,
          updatedAt: nowIso,
        };
      }
      this.offers.set(offer.id, offer);

      // Check duplicate slot window for same offer
      const duplicateSlot = Array.from(this.slots.values()).find(
        (s) =>
          s.offerId === offer!.id &&
          s.startTime === input.startTime &&
          s.endTime === input.endTime
      );
      if (duplicateSlot) {
        const quotaCheck = validateQuotaReduction(duplicateSlot, input.quota);
        if (quotaCheck.ok === false) {
          throw new V6DomainError(409, quotaCheck.message, 'QUOTA_BELOW_BOOKED');
        }
        const prevQuota = duplicateSlot.quota;
        const updatedSlot = hydrateV6Slot({
          ...duplicateSlot,
          quota: input.quota,
          status: 'open',
          version: duplicateSlot.version + 1,
          updatedAt: nowIso,
        });
        this.slots.set(updatedSlot.id, updatedSlot);
        if (input.quota > prevQuota) {
          this.emitWaitlistQuotaIncreaseNotifications(offer, updatedSlot, input.quota - prevQuota);
        }
        return { offer, slot: updatedSlot };
      }

      const slotId = `slot_${input.stallId}_${input.serviceDate.replace(/-/g, '')}_${input.startTime.replace(':', '')}_${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const slot = hydrateV6Slot({
        id: slotId,
        offerId: offer.id,
        stallId: stall.stallId,
        serviceDate: input.serviceDate,
        startTime: input.startTime,
        endTime: input.endTime,
        startAt: toBangkokTimestampIso(input.serviceDate, input.startTime),
        endAt: toBangkokTimestampIso(input.serviceDate, input.endTime),
        label: `${input.startTime} - ${input.endTime}`,
        quota: input.quota,
        bookedQty: 0,
        status: 'open',
        cutoffAt: toBangkokTimestampIso(input.serviceDate, input.startTime),
        version: 1,
        updatedAt: nowIso,
      });
      this.slots.set(slot.id, slot);
      return { offer, slot };
    });
  }

  async updateSlotQuotaAndStatus(input: {
    slotId: string;
    stallId: string;
    quota?: number;
    status?: SlotStatus;
    actorRole?: 'vendor' | 'admin' | 'student';
    authorizedStallId?: string;
  }): Promise<{ slot: V6PickupSlot; notifiedWaitlistCount: number }> {
    this.assertAuthorizedVendor({
      stallId: input.stallId,
      actorRole: input.actorRole,
      authorizedStallId: input.authorizedStallId,
    });

    return this.withLock(`slot::${input.slotId}`, () => {
      const slot = this.slots.get(input.slotId);
      if (!slot) {
        throw new V6DomainError(404, 'ไม่พบช่วงเวลารับอาหารที่ระบุ', 'SLOT_NOT_FOUND');
      }
      if (slot.stallId !== input.stallId) {
        throw new V6DomainError(
          403,
          'ไม่มีสิทธิ์แก้ไขช่วงเวลารับอาหารของร้านอื่น',
          'CROSS_STALL_FORBIDDEN'
        );
      }

      const nextQuota =
        input.quota !== undefined ? Math.floor(Number(input.quota)) : slot.quota;
      const quotaCheck = validateQuotaReduction(slot, nextQuota);
      if (quotaCheck.ok === false) {
        throw new V6DomainError(409, quotaCheck.message, 'QUOTA_BELOW_BOOKED');
      }

      const nextStatus: SlotStatus = input.status ?? slot.status;
      if (nextStatus !== 'open' && nextStatus !== 'closed') {
        throw new V6DomainError(400, 'สถานะช่วงเวลาไม่ถูกต้อง', 'INVALID_SLOT_STATUS');
      }

      const prevQuota = slot.quota;
      const updated = hydrateV6Slot({
        ...slot,
        quota: nextQuota,
        status: nextStatus,
        version: slot.version + 1,
        updatedAt: new Date().toISOString(),
      });
      this.slots.set(updated.id, updated);

      let notifiedWaitlistCount = 0;
      const offer = this.offers.get(updated.offerId);
      if (offer && nextQuota > prevQuota && nextStatus === 'open') {
        notifiedWaitlistCount = this.emitWaitlistQuotaIncreaseNotifications(
          offer,
          updated,
          nextQuota - prevQuota
        );
      }

      return { slot: updated, notifiedWaitlistCount };
    });
  }

  async updateOfferStatus(input: {
    offerId: string;
    stallId: string;
    status: OfferStatus;
    actorRole?: 'vendor' | 'admin' | 'student';
    authorizedStallId?: string;
  }): Promise<ReservationOffer> {
    this.assertAuthorizedVendor({
      stallId: input.stallId,
      actorRole: input.actorRole,
      authorizedStallId: input.authorizedStallId,
    });

    const offer = this.offers.get(input.offerId);
    if (!offer) {
      throw new V6DomainError(404, 'ไม่พบรายการอาหารที่เปิดรับจอง', 'OFFER_NOT_FOUND');
    }
    if (offer.stallId !== input.stallId) {
      throw new V6DomainError(403, 'ไม่มีสิทธิ์แก้ไขเมนูของร้านอื่น', 'CROSS_STALL_FORBIDDEN');
    }

    const updated: ReservationOffer = {
      ...offer,
      status: input.status,
      updatedAt: new Date().toISOString(),
    };
    this.offers.set(updated.id, updated);
    return updated;
  }

  private emitWaitlistQuotaIncreaseNotifications(
    offer: ReservationOffer,
    slot: V6PickupSlot,
    addedQty: number
  ): number {
    const activeBookedUsers = new Set(
      Array.from(this.reservations.values())
        .filter(
          (r) =>
            r.datasetMode === offer.datasetMode &&
            r.slotId === slot.id &&
            r.status !== 'cancelled'
        )
        .map((r) => r.userId)
    );

    let count = 0;
    const nowIso = new Date().toISOString();
    for (const intr of this.interests.values()) {
      if (
        intr.datasetMode === offer.datasetMode &&
        intr.slotId === slot.id &&
        intr.status === 'active' &&
        !activeBookedUsers.has(intr.userId)
      ) {
        this.notifications.unshift({
          id: `notif_waitlist_${Date.now()}_${count}`,
          userId: intr.userId,
          stallId: offer.stallId,
          slotId: slot.id,
          offerId: offer.id,
          title: `เปิดจองเพิ่มแล้ว: ${offer.menuName}`,
          message: `ร้าน ${offer.stallName} เพิ่มโควตาช่วง ${slot.label} น. อีก +${addedQty} ที่ (เหลือ ${slot.availableQty} ที่) กดจองได้ทันที`,
          createdAt: nowIso,
          read: false,
        });
        count += 1;
      }
    }
    return count;
  }

  async createReservation(input: {
    userId: string;
    offerId: string;
    slotId: string;
    quantity: number;
    clientRequestId?: string;
    note?: string;
    datasetMode?: V6DatasetMode;
    nowMs?: number;
  }): Promise<{
    reservation: V6Reservation;
    slot: V6PickupSlot;
    offer: ReservationOffer;
    idempotentReplay: boolean;
  }> {
    if (!input.userId || !input.userId.trim()) {
      throw new V6DomainError(401, 'กรุณาระบุผู้ใช้งานก่อนทำการจอง', 'UNAUTHENTICATED');
    }
    if (!input.offerId || !input.slotId) {
      throw new V6DomainError(400, 'กรุณาเลือกรายการอาหารและช่วงเวลารับให้ครบถ้วน', 'MISSING_IDS');
    }

    const userId = input.userId.trim();
    const datasetMode: V6DatasetMode =
      input.datasetMode === 'live_pilot' ? 'live_pilot' : 'synthetic_demo';
    const clientRequestId =
      input.clientRequestId?.trim() ||
      `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const idemKey = `${datasetMode}::${userId}::${clientRequestId}`;

    return this.withLock(`slot::${input.slotId}`, () => {
      const existingId = this.idempotencyIndex.get(idemKey);
      if (existingId) {
        const existingRes = this.reservations.get(existingId);
        const existingSlot = this.slots.get(input.slotId);
        const existingOffer = this.offers.get(input.offerId);
        if (existingRes && existingSlot && existingOffer) {
          return {
            reservation: existingRes,
            slot: existingSlot,
            offer: existingOffer,
            idempotentReplay: true,
          };
        }
      }

      const offer = this.offers.get(input.offerId);
      const slot = this.slots.get(input.slotId);
      if (!offer || !slot) {
        throw new V6DomainError(404, 'ไม่พบรายการเปิดจองหรือช่วงเวลาที่เลือก', 'NOT_FOUND');
      }
      if (offer.datasetMode !== datasetMode) {
        throw new V6DomainError(409, 'ข้อมูลคนละโหมด (Demo / Live)', 'DATASET_MISMATCH');
      }

      const eligibility = validateSlotBookingEligibility({
        offer,
        slot,
        quantity: input.quantity,
        nowMs: input.nowMs,
      });
      if (eligibility.ok === false) {
        const code =
          computeSlotAvailableQty(slot.quota, slot.bookedQty) < input.quantity ||
          slot.status !== 'open'
            ? 409
            : 400;
        throw new V6DomainError(code, eligibility.message, 'BOOKING_REJECTED');
      }

      const nowIso = new Date().toISOString();
      const updatedSlot = hydrateV6Slot({
        ...slot,
        bookedQty: slot.bookedQty + input.quantity,
        version: slot.version + 1,
        updatedAt: nowIso,
      });
      this.slots.set(updatedSlot.id, updatedSlot);

      this.refCounter += 1;
      const reservationId = `res_${Date.now().toString(36)}_${this.refCounter}_${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const reservation: V6Reservation = {
        id: reservationId,
        referenceCode: `KR-${this.refCounter}`,
        userId,
        stallId: offer.stallId,
        stallName: offer.stallName,
        offerId: offer.id,
        slotId: updatedSlot.id,
        serviceDate: offer.serviceDate,
        slotLabel: updatedSlot.label,
        menuNameSnapshot: offer.menuName,
        priceSatangSnapshot: offer.priceSatang,
        quantity: input.quantity,
        totalSatang: offer.priceSatang * input.quantity,
        status: 'confirmed',
        paymentMode: 'pay_at_pickup',
        datasetMode,
        createdAt: nowIso,
        updatedAt: nowIso,
        clientRequestId,
        note: input.note?.trim().slice(0, 200) || undefined,
      };

      this.reservations.set(reservation.id, reservation);
      this.idempotencyIndex.set(idemKey, reservation.id);

      // Convert any active waitlist interest held by this same user on this slot
      const intrKey = `${datasetMode}::${userId}__${updatedSlot.id}`;
      const existingIntr = this.interests.get(intrKey);
      if (existingIntr && existingIntr.status === 'active') {
        this.interests.set(intrKey, {
          ...existingIntr,
          status: 'converted',
          updatedAt: nowIso,
        });
      }

      return {
        reservation,
        slot: updatedSlot,
        offer,
        idempotentReplay: false,
      };
    });
  }

  async cancelReservation(input: {
    reservationId: string;
    actorUserId: string;
    actorRole?: 'student' | 'vendor' | 'admin';
    nowMs?: number;
  }): Promise<{ reservation: V6Reservation; slot: V6PickupSlot }> {
    const existing = this.reservations.get(input.reservationId);
    if (!existing) {
      throw new V6DomainError(404, 'ไม่พบรายการจองที่ต้องการยกเลิก', 'RESERVATION_NOT_FOUND');
    }

    if (
      input.actorRole !== 'admin' &&
      existing.userId !== input.actorUserId
    ) {
      throw new V6DomainError(
        403,
        'คุณไม่มีสิทธิ์ยกเลิกรายการจองของผู้อื่น',
        'UNAUTHORIZED_CANCEL'
      );
    }

    return this.withLock(`slot::${existing.slotId}`, () => {
      const current = this.reservations.get(input.reservationId)!;
      if (current.status === 'cancelled') {
        throw new V6DomainError(409, 'รายการจองนี้ถูกยกเลิกไปแล้ว', 'ALREADY_CANCELLED');
      }
      if (current.status !== 'confirmed') {
        throw new V6DomainError(
          409,
          `ไม่สามารถยกเลิกได้เนื่องจากสถานะปัจจุบันคือ ${current.status}`,
          'INVALID_CANCEL_STATE'
        );
      }

      const slot = this.slots.get(current.slotId);
      if (!slot) {
        throw new V6DomainError(404, 'ไม่พบข้อมูลช่วงเวลารับอาหาร', 'SLOT_NOT_FOUND');
      }

      const nowMs = input.nowMs ?? Date.now();
      const cutoffMs = Date.parse(slot.cutoffAt);
      if (!Number.isNaN(cutoffMs) && nowMs > cutoffMs) {
        throw new V6DomainError(
          409,
          `เลยเวลาที่อนุญาตให้ยกเลิกสำหรับช่วง ${slot.label} แล้ว`,
          'CANCEL_PAST_CUTOFF'
        );
      }

      const nowIso = new Date().toISOString();
      const updatedRes: V6Reservation = {
        ...current,
        status: 'cancelled',
        updatedAt: nowIso,
      };
      this.reservations.set(updatedRes.id, updatedRes);

      const updatedSlot = hydrateV6Slot({
        ...slot,
        bookedQty: Math.max(0, slot.bookedQty - current.quantity),
        version: slot.version + 1,
        updatedAt: nowIso,
      });
      this.slots.set(updatedSlot.id, updatedSlot);

      return { reservation: updatedRes, slot: updatedSlot };
    });
  }

  async updateReservationStatus(input: {
    reservationId: string;
    stallId: string;
    nextStatus: V6ReservationStatus;
    actorRole?: 'vendor' | 'admin' | 'student';
    authorizedStallId?: string;
  }): Promise<V6Reservation> {
    if (input.actorRole === 'student') {
      throw new V6DomainError(
        403,
        'นักศึกษาไม่มีสิทธิ์เปลี่ยนสถานะเตรียมอาหารของร้านค้า',
        'FORBIDDEN_STATUS_UPDATE'
      );
    }

    const existing = this.reservations.get(input.reservationId);
    if (!existing) {
      throw new V6DomainError(404, 'ไม่พบรายการจอง', 'RESERVATION_NOT_FOUND');
    }

    this.assertAuthorizedVendor({
      stallId: input.stallId,
      actorRole: input.actorRole,
      authorizedStallId: input.authorizedStallId,
    });

    if (existing.stallId !== input.stallId && input.actorRole !== 'admin') {
      throw new V6DomainError(
        403,
        'ไม่สามารถอัปเดตสถานะรายการจองของร้านอื่นได้',
        'CROSS_STALL_FORBIDDEN'
      );
    }

    return this.withLock(`slot::${existing.slotId}`, () => {
      const current = this.reservations.get(input.reservationId)!;
      const validNext: Record<V6ReservationStatus, V6ReservationStatus[]> = {
        confirmed: ['ready', 'no_show'],
        ready: ['collected', 'no_show'],
        collected: [],
        cancelled: [],
        no_show: [],
      };

      if (!validNext[current.status].includes(input.nextStatus)) {
        throw new V6DomainError(
          409,
          `ไม่สามารถเปลี่ยนสถานะจาก ${current.status} เป็น ${input.nextStatus} ได้`,
          'INVALID_STATUS_TRANSITION'
        );
      }

      const updated: V6Reservation = {
        ...current,
        status: input.nextStatus,
        updatedAt: new Date().toISOString(),
      };
      this.reservations.set(updated.id, updated);
      return updated;
    });
  }

  async toggleWaitlistInterest(input: {
    userId: string;
    slotId: string;
    action: 'opt_in' | 'withdraw';
    datasetMode?: V6DatasetMode;
  }): Promise<{
    interest: DemandInterest;
    created: boolean;
    activeInterestedUsers: number;
  }> {
    if (!input.userId || !input.userId.trim()) {
      throw new V6DomainError(401, 'กรุณาเข้าสู่ระบบก่อนกดแจ้งเตือนเมื่อเปิดจองเพิ่ม', 'UNAUTHENTICATED');
    }

    const userId = input.userId.trim();
    const datasetMode: V6DatasetMode =
      input.datasetMode === 'live_pilot' ? 'live_pilot' : 'synthetic_demo';

    return this.withLock(`slot::${input.slotId}`, () => {
      const slot = this.slots.get(input.slotId);
      if (!slot) {
        throw new V6DomainError(404, 'ไม่พบช่วงเวลารับอาหาร', 'SLOT_NOT_FOUND');
      }
      const offer = this.offers.get(slot.offerId);
      if (!offer || offer.datasetMode !== datasetMode) {
        throw new V6DomainError(404, 'ไม่พบรายการอาหารที่เปิดรับจอง', 'OFFER_NOT_FOUND');
      }

      const intrId = `${userId}__${slot.id}`;
      const intrKey = `${datasetMode}::${intrId}`;
      const nowIso = new Date().toISOString();

      if (input.action === 'opt_in') {
        if (offer.status !== 'published') {
          throw new V6DomainError(409, 'รายการนี้ไม่ได้เปิดรับจองอยู่', 'OFFER_NOT_PUBLISHED');
        }
        const available = computeSlotAvailableQty(slot.quota, slot.bookedQty);
        if (available > 0 && slot.status === 'open') {
          throw new V6DomainError(
            400,
            `ช่วงเวลา ${slot.label} ยังมีที่ว่าง ${available} ที่ สามารถกดจองได้โดยตรง`,
            'SLOT_STILL_AVAILABLE'
          );
        }

        const alreadyBooked = Array.from(this.reservations.values()).some(
          (r) =>
            r.datasetMode === datasetMode &&
            r.slotId === slot.id &&
            r.userId === userId &&
            r.status !== 'cancelled'
        );
        if (alreadyBooked) {
          throw new V6DomainError(
            409,
            'คุณมีการจองในช่วงเวลานี้อยู่แล้ว จึงไม่นับซ้ำในรายชื่อรอแจ้งเตือน',
            'ALREADY_BOOKED'
          );
        }

        const existing = this.interests.get(intrKey);
        if (existing && existing.status === 'active') {
          const activeCount = this.countActiveWaitlistForSlot(slot.id, datasetMode);
          return {
            interest: existing,
            created: false,
            activeInterestedUsers: activeCount,
          };
        }

        const nextInterest: DemandInterest = {
          id: intrId,
          userId,
          stallId: offer.stallId,
          offerId: offer.id,
          slotId: slot.id,
          status: 'active',
          datasetMode,
          createdAt: existing?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        this.interests.set(intrKey, nextInterest);
        return {
          interest: nextInterest,
          created: !existing,
          activeInterestedUsers: this.countActiveWaitlistForSlot(slot.id, datasetMode),
        };
      }

      const existing = this.interests.get(intrKey);
      if (!existing) {
        throw new V6DomainError(404, 'ไม่พบการลงทะเบียนแจ้งเตือนของคุณสำหรับช่วงเวลานี้', 'NOT_FOUND');
      }
      const withdrawn: DemandInterest = {
        ...existing,
        status: 'withdrawn',
        updatedAt: nowIso,
      };
      this.interests.set(intrKey, withdrawn);
      return {
        interest: withdrawn,
        created: false,
        activeInterestedUsers: this.countActiveWaitlistForSlot(slot.id, datasetMode),
      };
    });
  }

  private countActiveWaitlistForSlot(slotId: string, datasetMode: V6DatasetMode): number {
    const activeBookedUsers = new Set(
      Array.from(this.reservations.values())
        .filter(
          (r) =>
            r.datasetMode === datasetMode &&
            r.slotId === slotId &&
            r.status !== 'cancelled'
        )
        .map((r) => r.userId)
    );
    const activeUsers = new Set<string>();
    for (const intr of this.interests.values()) {
      if (
        intr.datasetMode === datasetMode &&
        intr.slotId === slotId &&
        intr.status === 'active' &&
        !activeBookedUsers.has(intr.userId)
      ) {
        activeUsers.add(intr.userId);
      }
    }
    return activeUsers.size;
  }

  getStudentOffers(params?: {
    serviceDate?: string;
    stallId?: string;
    datasetMode?: V6DatasetMode;
    userId?: string;
    includeClosedOffers?: boolean;
  }): EnrichedOfferWithSlots[] {
    const serviceDate = params?.serviceDate || this.activeDemoServiceDate;
    const datasetMode: V6DatasetMode =
      params?.datasetMode === 'live_pilot' ? 'live_pilot' : 'synthetic_demo';

    const offers = Array.from(this.offers.values()).filter((o) => {
      if (o.datasetMode !== datasetMode) return false;
      if (o.serviceDate !== serviceDate) return false;
      if (!params?.includeClosedOffers && o.status !== 'published') return false;
      if (params?.stallId && o.stallId !== params.stallId) return false;
      return true;
    });

    const allSlots = Array.from(this.slots.values());
    return offers
      .map((offer) => {
        const offerSlots = allSlots
          .filter((s) => s.offerId === offer.id)
          .sort((a, b) => a.startTime.localeCompare(b.startTime))
          .map((s) => hydrateV6Slot(s));

        const activeWaitlistBySlot: Record<string, number> = {};
        const userWaitlistedSlots: Record<string, boolean> = {};

        for (const s of offerSlots) {
          activeWaitlistBySlot[s.id] = this.countActiveWaitlistForSlot(s.id, datasetMode);
          if (params?.userId) {
            const intr = this.interests.get(`${datasetMode}::${params.userId}__${s.id}`);
            userWaitlistedSlots[s.id] = Boolean(intr && intr.status === 'active');
          }
        }

        return {
          offer,
          slots: offerSlots,
          totalQuota: offerSlots.reduce((acc, s) => acc + s.quota, 0),
          totalBooked: offerSlots.reduce((acc, s) => acc + s.bookedQty, 0),
          totalAvailable: offerSlots.reduce((acc, s) => acc + s.availableQty, 0),
          activeWaitlistBySlot,
          userWaitlistedSlots,
        };
      })
      .sort((a, b) => a.offer.menuName.localeCompare(b.offer.menuName, 'th'));
  }

  getVendorSummary(params: {
    stallId: string;
    serviceDate?: string;
    datasetMode?: V6DatasetMode;
  }): VendorDashboardSummary {
    const stall = this.getStallById(params.stallId);
    const serviceDate = params.serviceDate || this.activeDemoServiceDate;
    const datasetMode: V6DatasetMode =
      params.datasetMode === 'live_pilot' ? 'live_pilot' : 'synthetic_demo';

    return buildVendorDashboardSummary({
      stallId: stall.stallId,
      stallName: stall.stallName,
      serviceDate,
      datasetMode,
      offers: Array.from(this.offers.values()),
      slots: Array.from(this.slots.values()),
      reservations: Array.from(this.reservations.values()),
      interests: Array.from(this.interests.values()),
    });
  }

  getBusinessInsightFacts(params: {
    stallId: string;
    slotId: string;
    vendorMaxTrialIncrease?: number;
    nowMs?: number;
  }): BusinessInsightFactSheet {
    const stall = this.getStallById(params.stallId);
    const slot = this.slots.get(params.slotId);
    if (!slot) {
      throw new V6DomainError(404, 'ไม่พบช่วงเวลาที่ต้องการวิเคราะห์', 'SLOT_NOT_FOUND');
    }
    if (slot.stallId !== stall.stallId) {
      throw new V6DomainError(403, 'ไม่สามารถดูข้อมูลเชิงลึกของร้านอื่นได้', 'CROSS_STALL_FORBIDDEN');
    }
    const offer = this.offers.get(slot.offerId);
    if (!offer) {
      throw new V6DomainError(404, 'ไม่พบข้อมูลรายการเปิดจอง', 'OFFER_NOT_FOUND');
    }

    return buildBusinessInsightFacts({
      stallId: stall.stallId,
      stallName: stall.stallName,
      offer,
      slot,
      reservations: Array.from(this.reservations.values()),
      interests: Array.from(this.interests.values()),
      vendorMaxTrialIncrease: params.vendorMaxTrialIncrease,
      nowMs: params.nowMs,
    });
  }

  listUserReservations(
    userId: string,
    datasetMode: V6DatasetMode = 'synthetic_demo'
  ): V6Reservation[] {
    return Array.from(this.reservations.values())
      .filter((r) => r.datasetMode === datasetMode && r.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  listUserNotifications(userId: string): VendorNotificationEvent[] {
    return this.notifications.filter((n) => n.userId === userId);
  }

  // ==========================================================================
  // V6.3 Customer Intent Capture & Demand Discovery (Zero PII, Idempotent)
  // ==========================================================================

  recordDemandIntentEvent(params: {
    requestId: string;
    serviceDate?: string;
    datasetMode?: V6DatasetMode;
    assistantResponse: StudentAssistantResponse;
    explicitInterestStatus?: ExplicitInterestStatus;
    isSeededDemo?: boolean;
  }): { event: DemandIntentEvent; deduplicated: boolean } {
    const datasetMode: V6DatasetMode =
      params.datasetMode === 'live_pilot' ? 'live_pilot' : 'synthetic_demo';
    const requestId = params.requestId.trim().slice(0, 120);
    if (!requestId) {
      throw new V6DomainError(400, 'requestId ไม่ถูกต้อง', 'INVALID_REQUEST_ID');
    }

    const dedupeKey = `${datasetMode}::${requestId}`;
    const existingEventId = this.intentRequestIndex.get(dedupeKey);
    if (existingEventId) {
      const existing = this.demandIntentEvents.get(existingEventId);
      if (existing) {
        return { event: existing, deduplicated: true };
      }
    }

    const res = params.assistantResponse;
    const pc = res.parsedConstraints;
    const requestedPickupTime =
      pc.requestedPickupTimeStart && pc.requestedPickupTimeEnd
        ? `${pc.requestedPickupTimeStart}-${pc.requestedPickupTimeEnd}`
        : pc.latestPickupTime || null;

    const nonSensitivePreferences = Array.from(
      new Set([
        ...(pc.preferredSpicyLevel !== 'any' ? [pc.preferredSpicyLevel] : []),
        ...(pc.supportedPreferences || []),
        ...(pc.otherConstraints || []),
      ])
    ).slice(0, 8);

    const matchedOfferIds = res.isExactMatch
      ? Array.from(new Set(res.matches.map((m) => m.offerId)))
      : [];

    const eventId = `intent_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 7)}`;

    const event: DemandIntentEvent = {
      eventId,
      requestId,
      timestamp: new Date().toISOString(),
      serviceDate: params.serviceDate || this.activeDemoServiceDate,
      normalizedMenu: pc.normalizedMenuName || res.requestedMenuDisplay || null,
      requestedCategory: pc.requestedCategory || null,
      maxBudgetSatang: pc.maxBudgetSatang,
      requestedPickupTime,
      nonSensitivePreferences,
      matchOutcome: res.matchOutcome,
      mismatchReasons: res.mismatchReasons,
      primaryMismatchReason: res.primaryMismatchReason,
      matchedOfferIds,
      explicitInterestStatus: params.explicitInterestStatus ?? 'none',
      attributedStallId: res.attributedStallId ?? null,
      isSeededDemo: Boolean(params.isSeededDemo),
      datasetMode,
    };

    this.demandIntentEvents.set(event.eventId, event);
    this.intentRequestIndex.set(dedupeKey, event.eventId);

    return { event, deduplicated: false };
  }

  expressIntentInterest(params: {
    eventId?: string;
    requestId?: string;
    serviceDate?: string;
    datasetMode?: V6DatasetMode;
    normalizedMenu?: string | null;
    maxBudgetSatang?: number | null;
    requestedPickupTime?: string | null;
    primaryMismatchReason?: DemandIntentEvent['primaryMismatchReason'];
    attributedStallId?: string | null;
  }): { event: DemandIntentEvent; alreadyExpressed: boolean } {
    const datasetMode: V6DatasetMode =
      params.datasetMode === 'live_pilot' ? 'live_pilot' : 'synthetic_demo';

    let target: DemandIntentEvent | undefined;
    if (params.eventId) {
      target = this.demandIntentEvents.get(params.eventId);
    } else if (params.requestId) {
      const mappedId = this.intentRequestIndex.get(`${datasetMode}::${params.requestId}`);
      if (mappedId) target = this.demandIntentEvents.get(mappedId);
    }

    if (!target) {
      // Allow explicit opt-in even if student previously disabled passive search analytics
      const reqId = (params.requestId || `explicit_${Date.now()}`).trim().slice(0, 120);
      const existingId = this.intentRequestIndex.get(`${datasetMode}::${reqId}`);
      if (existingId && this.demandIntentEvents.get(existingId)) {
        target = this.demandIntentEvents.get(existingId)!;
      } else {
        const eventId = `intent_exp_${Date.now().toString(36)}_${Math.random()
          .toString(36)
          .slice(2, 6)}`;
        const reason = params.primaryMismatchReason || 'NO_MENU';
        const created: DemandIntentEvent = {
          eventId,
          requestId: reqId,
          timestamp: new Date().toISOString(),
          serviceDate: params.serviceDate || this.activeDemoServiceDate,
          normalizedMenu: params.normalizedMenu || null,
          requestedCategory: null,
          maxBudgetSatang:
            typeof params.maxBudgetSatang === 'number' && params.maxBudgetSatang > 0
              ? Math.round(params.maxBudgetSatang)
              : null,
          requestedPickupTime: params.requestedPickupTime || null,
          nonSensitivePreferences: [],
          matchOutcome: reason,
          mismatchReasons: [reason],
          primaryMismatchReason: reason,
          matchedOfferIds: [],
          explicitInterestStatus: 'expressed',
          attributedStallId: params.attributedStallId ?? null,
          isSeededDemo: false,
          datasetMode,
        };
        this.demandIntentEvents.set(created.eventId, created);
        this.intentRequestIndex.set(`${datasetMode}::${reqId}`, created.eventId);
        return { event: created, alreadyExpressed: false };
      }
    }

    if (target.datasetMode !== datasetMode) {
      throw new V6DomainError(409, 'ข้อมูลคนละโหมด (Demo / Live)', 'DATASET_MISMATCH');
    }

    if (target.explicitInterestStatus === 'expressed') {
      return { event: target, alreadyExpressed: true };
    }

    const updated: DemandIntentEvent = {
      ...target,
      explicitInterestStatus: 'expressed',
    };
    this.demandIntentEvents.set(updated.eventId, updated);
    return { event: updated, alreadyExpressed: false };
  }

  listDemandIntentEvents(datasetMode: V6DatasetMode = 'synthetic_demo'): DemandIntentEvent[] {
    return Array.from(this.demandIntentEvents.values()).filter(
      (ev) => ev.datasetMode === datasetMode
    );
  }

  getVendorDemandDiscoverySummary(params: {
    stallId: string;
    serviceDate?: string;
    filterServiceDate?: string | 'all';
    datasetMode?: V6DatasetMode;
  }): VendorDemandDiscoverySummary {
    const stall = this.getStallById(params.stallId);
    const serviceDate = params.serviceDate || this.activeDemoServiceDate;
    const datasetMode: V6DatasetMode =
      params.datasetMode === 'live_pilot' ? 'live_pilot' : 'synthetic_demo';

    return buildVendorDemandDiscoverySummary({
      stallId: stall.stallId,
      stallName: stall.stallName,
      serviceDate,
      datasetMode,
      events: Array.from(this.demandIntentEvents.values()),
      filterServiceDate: params.filterServiceDate ?? serviceDate,
    });
  }

  getBusinessOpportunityFacts(params: {
    stallId: string;
    menuKey: string;
    serviceDate?: string;
    filterServiceDate?: string | 'all';
    datasetMode?: V6DatasetMode;
  }): BusinessOpportunityFactSheet {
    const stall = this.getStallById(params.stallId);
    const summary = this.getVendorDemandDiscoverySummary(params);
    const isInStallCatalog = V6_MENU_CATALOG.some(
      (m) => m.stallId === stall.stallId && m.menuName === params.menuKey
    );
    const facts = buildBusinessOpportunityFacts({
      summary,
      menuKey: params.menuKey,
      isInStallCatalog,
    });
    if (!facts) {
      throw new V6DomainError(
        404,
        'ยังไม่มีข้อมูลความต้องการเมนูที่ยังไม่ได้รับการตอบสนองสำหรับวิเคราะห์',
        'OPPORTUNITY_NOT_FOUND'
      );
    }
    return facts;
  }
}

export const v6Repo = new V6ReservationRepository('scenario_a');
