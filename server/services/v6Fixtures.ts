import { getBangkokServiceDate } from '../../src/domain/date.ts';
import {
  getBangkokCurrentTimeHHMM,
  hydrateV6Slot,
  timeToMinutes,
  toBangkokTimestampIso,
} from '../../src/domain/v6Reservation.ts';
import type {
  DemandIntentEvent,
  DemandInterest,
  DietaryMeta,
  ReservationOffer,
  V6DemoScenarioId,
  V6PickupSlot,
  V6Reservation,
} from '../../src/domain/v6Types.ts';

export interface V6StallCatalog {
  stallId: string;
  stallName: string;
  ownerUid: string;
  description: string;
}

export interface V6MenuCatalogEntry {
  menuItemId: string;
  stallId: string;
  stallName: string;
  menuName: string;
  defaultPriceSatang: number;
  description: string;
  dietary: DietaryMeta;
}

export const V6_STALLS: V6StallCatalog[] = [
  {
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    ownerUid: 'vendor_stall_1',
    description: 'อาหารตามสั่งปรุงร้อน เปิดรับจองเป็นรอบเวลา 10 นาที',
  },
  {
    stallId: 'stall_2',
    stallName: 'ร้านข้าวมันไก่ VU',
    ownerUid: 'vendor_stall_2',
    description: 'ข้าวมันไก่ต้มและไก่ทอดสูตรไหหลำ',
  },
  {
    stallId: 'stall_3',
    stallName: 'ก๋วยเตี๋ยวเรือมิตรภาพ',
    ownerUid: 'vendor_stall_3',
    description: 'ก๋วยเตี๋ยวเรือน้ำตกและต้มยำ',
  },
  {
    stallId: 'stall_4',
    stallName: 'เย็นใจ ชงดี & เบเกอรี่',
    ownerUid: 'vendor_stall_4',
    description: 'เครื่องดื่มชา กาแฟ และขนมปังอบ',
  },
  {
    stallId: 'stall_5',
    stallName: 'ร้านข้าวแกงปักษ์ใต้ เมืองคอน',
    ownerUid: 'vendor_stall_5',
    description: 'ข้าวแกงใต้ราด 2 อย่าง',
  },
];

export const V6_MENU_CATALOG: V6MenuCatalogEntry[] = [
  {
    menuItemId: 'menu_v6_kaprao_kai',
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    menuName: 'กะเพราไก่',
    defaultPriceSatang: 4500,
    description: 'กะเพราไก่สับผัดร้อนราดข้าวสวย',
    dietary: {
      spicyLevel: 'mild',
      dietaryTags: ['no_pork'],
      allergensKnown: true,
      allergenNote: 'มีซอสปรุงรสและซอสหอยนางรม',
    },
  },
  {
    menuItemId: 'menu_v6_kai_krathiam',
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    menuName: 'ข้าวไก่กระเทียม',
    defaultPriceSatang: 4500,
    description: 'ไก่หมักกระเทียมพริกไทยอ่อนราดข้าว (ร้านระบุว่าไม่เผ็ด)',
    dietary: {
      spicyLevel: 'non_spicy',
      dietaryTags: ['verified_non_spicy', 'no_pork'],
      allergensKnown: true,
      allergenNote: 'ไม่ใส่พริก (กระเทียมและซอสปรุงรส)',
    },
  },
  {
    menuItemId: 'menu_1_1',
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    menuName: 'ข้าวราดกะเพราหมูสับ',
    defaultPriceSatang: 4500,
    description: 'กะเพราหมูสับผัดพริกขี้หนูสวน',
    dietary: {
      spicyLevel: 'spicy',
      dietaryTags: [],
      allergensKnown: false,
      allergenNote: 'ยังไม่ระบุข้อมูลสารก่อภูมิแพ้ครบถ้วน',
    },
  },
  {
    menuItemId: 'menu_1_2',
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    menuName: 'ข้าวผัดต้มยำทะเลแห้ง',
    defaultPriceSatang: 5500,
    description: 'ข้าวผัดต้มยำกุ้งและปลาหมึก',
    dietary: {
      spicyLevel: 'mild',
      dietaryTags: ['no_pork'],
      allergensKnown: true,
      allergenNote: 'มีกุ้งและปลาหมึก',
    },
  },
  {
    menuItemId: 'menu_1_3',
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    menuName: 'ข้าวหมูกระเทียมพริกไทย',
    defaultPriceSatang: 4500,
    description: 'หมูกระเทียมพริกไทยอ่อนราดข้าว',
    dietary: {
      spicyLevel: 'non_spicy',
      dietaryTags: ['verified_non_spicy'],
      allergensKnown: false,
      allergenNote: 'ยังไม่ระบุข้อมูลสารก่อภูมิแพ้ครบถ้วน',
    },
  },
  {
    menuItemId: 'menu_2_1',
    stallId: 'stall_2',
    stallName: 'ร้านข้าวมันไก่ VU',
    menuName: 'ข้าวมันไก่ต้มสูตรพิเศษ',
    defaultPriceSatang: 4000,
    description: 'ข้าวมันไก่ต้มเนื้อนุ่มพร้อมน้ำซุป',
    dietary: {
      spicyLevel: 'non_spicy',
      dietaryTags: ['verified_non_spicy', 'no_pork'],
      allergensKnown: false,
      allergenNote: 'น้ำจิ้มอาจมีเต้าเจี้ยวและขิง (ไม่ระบุสารก่อภูมิแพ้อื่น)',
    },
  },
  {
    menuItemId: 'menu_2_3',
    stallId: 'stall_2',
    stallName: 'ร้านข้าวมันไก่ VU',
    menuName: 'ข้าวมันไก่ผสม (ต้ม + ทอด)',
    defaultPriceSatang: 5000,
    description: 'ข้าวมันไก่ต้มและไก่ทอดกรอบ',
    dietary: {
      spicyLevel: 'non_spicy',
      dietaryTags: ['verified_non_spicy', 'no_pork'],
      allergensKnown: false,
      allergenNote: 'แป้งทอดและน้ำจิ้มไม่ระบุสารก่อภูมิแพ้ครบถ้วน',
    },
  },
  {
    menuItemId: 'menu_3_1',
    stallId: 'stall_3',
    stallName: 'ก๋วยเตี๋ยวเรือมิตรภาพ',
    menuName: 'ก๋วยเตี๋ยวเรือหมูน้ำตกเข้มข้น',
    defaultPriceSatang: 4000,
    description: 'ก๋วยเตี๋ยวเรือหมูน้ำตก',
    dietary: {
      spicyLevel: 'unknown',
      dietaryTags: [],
      allergensKnown: false,
      allergenNote: 'ร้านยังไม่ระบุระดับความเผ็ดและสารก่อภูมิแพ้',
    },
  },
  {
    menuItemId: 'menu_4_1',
    stallId: 'stall_4',
    stallName: 'เย็นใจ ชงดี & เบเกอรี่',
    menuName: 'ชาไทยพ่นไฟเฉาก๊วย',
    defaultPriceSatang: 3500,
    description: 'ชาไทยเย็นเฉาก๊วย',
    dietary: {
      spicyLevel: 'non_spicy',
      dietaryTags: ['verified_non_spicy'],
      allergensKnown: true,
      allergenNote: 'มีนมข้นหวาน/นมสด',
    },
  },
  {
    menuItemId: 'menu_5_1',
    stallId: 'stall_5',
    stallName: 'ร้านข้าวแกงปักษ์ใต้ เมืองคอน',
    menuName: 'ข้าวแกงราด 2 อย่าง',
    defaultPriceSatang: 4000,
    description: 'ข้าวราดแกงเลือกกับข้าว 2 อย่าง',
    dietary: {
      spicyLevel: 'unknown',
      dietaryTags: [],
      allergensKnown: false,
      allergenNote: 'ระดับความเผ็ดขึ้นอยู่กับกับข้าวที่เลือก',
    },
  },
];

export function addDaysToServiceDate(serviceDate: string, days: number): string {
  const base = new Date(`${serviceDate}T12:00:00+07:00`);
  if (Number.isNaN(base.getTime())) return serviceDate;
  base.setUTCDate(base.getUTCDate() + days);
  return getBangkokServiceDate(base);
}

/**
 * Picks a valid active recording date in Asia/Bangkok so 12:00-12:10 demo windows
 * are never pre-expired when recording in the afternoon/evening.
 */
export function getDefaultActiveV6ServiceDate(now: Date = new Date()): string {
  const today = getBangkokServiceDate(now);
  const currentHHMM = getBangkokCurrentTimeHHMM(now);
  if (timeToMinutes(currentHHMM) >= timeToMinutes('11:55')) {
    return addDaysToServiceDate(today, 1);
  }
  return today;
}

export interface V6DemoSeedBundle {
  scenarioId: V6DemoScenarioId;
  serviceDate: string;
  offers: ReservationOffer[];
  slots: V6PickupSlot[];
  reservations: V6Reservation[];
  interests: DemandInterest[];
  demandIntentEvents: DemandIntentEvent[];
}

export function buildV6ScenarioSeed(
  scenarioId: V6DemoScenarioId,
  requestedServiceDate?: string
): V6DemoSeedBundle {
  const serviceDate = requestedServiceDate || getDefaultActiveV6ServiceDate();
  const createdAt = `${serviceDate}T07:30:00+07:00`;

  if (scenarioId === 'scenario_b') {
    const offerKaprao: ReservationOffer = {
      id: `offer_b_kaprao_${serviceDate}`,
      stallId: 'stall_1',
      stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
      menuItemId: 'menu_v6_kaprao_kai',
      menuName: 'กะเพราไก่',
      description: 'กะเพราไก่สับผัดร้อน (Scenario B · ข้อมูลจำลองเต็มโควตา 10/10 + รอแจ้งเตือน 8 คน)',
      priceSatang: 4500,
      serviceDate,
      status: 'published',
      dietary: {
        spicyLevel: 'mild',
        dietaryTags: ['no_pork'],
        allergensKnown: true,
        allergenNote: 'มีซอสปรุงรสและซอสหอยนางรม',
      },
      datasetMode: 'synthetic_demo',
      createdAt,
      updatedAt: createdAt,
    };

    const slotKaprao = hydrateV6Slot({
      id: `slot_b_kaprao_${serviceDate}_1200`,
      offerId: offerKaprao.id,
      stallId: 'stall_1',
      serviceDate,
      startTime: '12:00',
      endTime: '12:10',
      startAt: toBangkokTimestampIso(serviceDate, '12:00'),
      endAt: toBangkokTimestampIso(serviceDate, '12:10'),
      label: '12:00 - 12:10',
      quota: 10,
      bookedQty: 10,
      status: 'open',
      cutoffAt: toBangkokTimestampIso(serviceDate, '12:00'),
      version: 11,
      updatedAt: `${serviceDate}T11:15:00+07:00`,
    });

    const reservations: V6Reservation[] = Array.from({ length: 10 }, (_, idx) => {
      const seq = idx + 1;
      const minuteStr = String(10 + seq * 3).padStart(2, '0');
      const ts = `${serviceDate}T10:${minuteStr}:00+07:00`;
      return {
        id: `res_b_kaprao_${seq}`,
        referenceCode: `KR-${200 + seq}`,
        userId: `demo_booked_student_${seq}`,
        stallId: 'stall_1',
        stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
        offerId: offerKaprao.id,
        slotId: slotKaprao.id,
        serviceDate,
        slotLabel: slotKaprao.label,
        menuNameSnapshot: 'กะเพราไก่',
        priceSatangSnapshot: 4500,
        quantity: 1,
        totalSatang: 4500,
        status: 'confirmed',
        paymentMode: 'pay_at_pickup',
        datasetMode: 'synthetic_demo',
        createdAt: ts,
        updatedAt: ts,
        clientRequestId: `seed_b_res_${seq}`,
      };
    });

    const interests: DemandInterest[] = Array.from({ length: 8 }, (_, idx) => {
      const seq = idx + 1;
      const userId = `demo_waitlist_user_${seq}`;
      const ts = `${serviceDate}T11:${String(20 + seq).padStart(2, '0')}:00+07:00`;
      return {
        id: `${userId}__${slotKaprao.id}`,
        userId,
        stallId: 'stall_1',
        offerId: offerKaprao.id,
        slotId: slotKaprao.id,
        status: 'active',
        datasetMode: 'synthetic_demo',
        createdAt: ts,
        updatedAt: ts,
      };
    });

    return {
      scenarioId,
      serviceDate,
      offers: [offerKaprao],
      slots: [slotKaprao],
      reservations,
      interests,
      demandIntentEvents: [],
    };
  }

  // Scenario A & Scenario C share the core available reservation catalog (สุกี้น้ำ & ราดหน้าทะเล intentionally absent)
  const offerKapraoA: ReservationOffer = {
    id: `offer_a_kaprao_${serviceDate}`,
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    menuItemId: 'menu_v6_kaprao_kai',
    menuName: 'กะเพราไก่',
    description: 'กะเพราไก่สับผัดร้อน (รอบรับ 12:00 - 12:10 · จ่ายเมื่อรับอาหาร)',
    priceSatang: 4500,
    serviceDate,
    status: 'published',
    dietary: {
      spicyLevel: 'mild',
      dietaryTags: ['no_pork'],
      allergensKnown: true,
      allergenNote: 'มีซอสปรุงรสและซอสหอยนางรม',
    },
    datasetMode: 'synthetic_demo',
    createdAt,
    updatedAt: createdAt,
  };

  const slotKapraoA = hydrateV6Slot({
    id: `slot_a_kaprao_${serviceDate}_1200`,
    offerId: offerKapraoA.id,
    stallId: 'stall_1',
    serviceDate,
    startTime: '12:00',
    endTime: '12:10',
    startAt: toBangkokTimestampIso(serviceDate, '12:00'),
    endAt: toBangkokTimestampIso(serviceDate, '12:10'),
    label: '12:00 - 12:10',
    quota: 20,
    bookedQty: scenarioId === 'scenario_c' ? 6 : 0,
    status: 'open',
    cutoffAt: toBangkokTimestampIso(serviceDate, '12:00'),
    version: 1,
    updatedAt: createdAt,
  });

  const offerGarlicChicken: ReservationOffer = {
    id: `offer_a_kai_krathiam_${serviceDate}`,
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    menuItemId: 'menu_v6_kai_krathiam',
    menuName: 'ข้าวไก่กระเทียม',
    description: 'ข้าวไก่กระเทียมพริกไทยอ่อน (ร้านระบุว่าไม่เผ็ด)',
    priceSatang: 4500,
    serviceDate,
    status: 'published',
    dietary: {
      spicyLevel: 'non_spicy',
      dietaryTags: ['verified_non_spicy', 'no_pork'],
      allergensKnown: true,
      allergenNote: 'ไม่ใส่พริก (กระเทียมและซอสปรุงรส)',
    },
    datasetMode: 'synthetic_demo',
    createdAt,
    updatedAt: createdAt,
  };

  const slotGarlicChicken = hydrateV6Slot({
    id: `slot_a_kai_krathiam_${serviceDate}_1200`,
    offerId: offerGarlicChicken.id,
    stallId: 'stall_1',
    serviceDate,
    startTime: '12:00',
    endTime: '12:10',
    startAt: toBangkokTimestampIso(serviceDate, '12:00'),
    endAt: toBangkokTimestampIso(serviceDate, '12:10'),
    label: '12:00 - 12:10',
    quota: 4,
    bookedQty: 0,
    status: 'open',
    cutoffAt: toBangkokTimestampIso(serviceDate, '12:00'),
    version: 1,
    updatedAt: createdAt,
  });

  const offerTomYumSeafood: ReservationOffer = {
    id: `offer_a_tomyum_${serviceDate}`,
    stallId: 'stall_1',
    stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
    menuItemId: 'menu_1_2',
    menuName: 'ข้าวผัดต้มยำทะเลแห้ง',
    description: 'ข้าวผัดต้มยำกุ้ง-ปลาหมึก (55 บาท · ใช้ทดสอบตัวกรองงบ 50 บาท)',
    priceSatang: 5500,
    serviceDate,
    status: 'published',
    dietary: {
      spicyLevel: 'mild',
      dietaryTags: ['no_pork'],
      allergensKnown: true,
      allergenNote: 'มีกุ้งและปลาหมึก',
    },
    datasetMode: 'synthetic_demo',
    createdAt,
    updatedAt: createdAt,
  };

  const slotTomYumSeafood = hydrateV6Slot({
    id: `slot_a_tomyum_${serviceDate}_1220`,
    offerId: offerTomYumSeafood.id,
    stallId: 'stall_1',
    serviceDate,
    startTime: '12:20',
    endTime: '12:30',
    startAt: toBangkokTimestampIso(serviceDate, '12:20'),
    endAt: toBangkokTimestampIso(serviceDate, '12:30'),
    label: '12:20 - 12:30',
    quota: 8,
    bookedQty: 0,
    status: 'open',
    cutoffAt: toBangkokTimestampIso(serviceDate, '12:20'),
    version: 1,
    updatedAt: createdAt,
  });

  const offerChickenRice: ReservationOffer = {
    id: `offer_a_chicken_rice_${serviceDate}`,
    stallId: 'stall_2',
    stallName: 'ร้านข้าวมันไก่ VU',
    menuItemId: 'menu_2_1',
    menuName: 'ข้าวมันไก่ต้มสูตรพิเศษ',
    description: 'ข้าวมันไก่ต้มเนื้อนุ่มพร้อมซุปฟัก',
    priceSatang: 4000,
    serviceDate,
    status: 'published',
    dietary: {
      spicyLevel: 'non_spicy',
      dietaryTags: ['verified_non_spicy', 'no_pork'],
      allergensKnown: false,
      allergenNote: 'น้ำจิ้มมีเต้าเจี้ยวและขิง (ไม่ระบุสารก่อภูมิแพ้อื่น)',
    },
    datasetMode: 'synthetic_demo',
    createdAt,
    updatedAt: createdAt,
  };

  const slotChickenRice = hydrateV6Slot({
    id: `slot_a_chicken_rice_${serviceDate}_1150`,
    offerId: offerChickenRice.id,
    stallId: 'stall_2',
    serviceDate,
    startTime: '11:50',
    endTime: '12:00',
    startAt: toBangkokTimestampIso(serviceDate, '11:50'),
    endAt: toBangkokTimestampIso(serviceDate, '12:00'),
    label: '11:50 - 12:00',
    quota: 6,
    bookedQty: 0,
    status: 'open',
    cutoffAt: toBangkokTimestampIso(serviceDate, '11:50'),
    version: 1,
    updatedAt: createdAt,
  });

  const offerBoatNoodles: ReservationOffer = {
    id: `offer_a_noodles_${serviceDate}`,
    stallId: 'stall_3',
    stallName: 'ก๋วยเตี๋ยวเรือมิตรภาพ',
    menuItemId: 'menu_3_1',
    menuName: 'ก๋วยเตี๋ยวเรือหมูน้ำตกเข้มข้น',
    description: 'ก๋วยเตี๋ยวเรือหมูน้ำตก (ร้านยังไม่ได้แท็กความเผ็ด)',
    priceSatang: 4000,
    serviceDate,
    status: 'published',
    dietary: {
      spicyLevel: 'unknown',
      dietaryTags: [],
      allergensKnown: false,
      allergenNote: 'ร้านยังไม่ระบุระดับความเผ็ดและสารก่อภูมิแพ้',
    },
    datasetMode: 'synthetic_demo',
    createdAt,
    updatedAt: createdAt,
  };

  const slotBoatNoodles = hydrateV6Slot({
    id: `slot_a_noodles_${serviceDate}_1220`,
    offerId: offerBoatNoodles.id,
    stallId: 'stall_3',
    serviceDate,
    startTime: '12:20',
    endTime: '12:30',
    startAt: toBangkokTimestampIso(serviceDate, '12:20'),
    endAt: toBangkokTimestampIso(serviceDate, '12:30'),
    label: '12:20 - 12:30',
    quota: 8,
    bookedQty: 0,
    status: 'open',
    cutoffAt: toBangkokTimestampIso(serviceDate, '12:20'),
    version: 1,
    updatedAt: createdAt,
  });

  if (scenarioId === 'scenario_c') {
    const reservationsC: V6Reservation[] = Array.from({ length: 6 }, (_, idx) => {
      const seq = idx + 1;
      const ts = `${serviceDate}T09:${String(10 + seq * 4).padStart(2, '0')}:00+07:00`;
      return {
        id: `res_c_kaprao_${seq}`,
        referenceCode: `KR-${300 + seq}`,
        userId: `demo_student_c_${seq}`,
        stallId: 'stall_1',
        stallName: 'ครัวเจ๊สมศรี อาหารตามสั่ง',
        offerId: offerKapraoA.id,
        slotId: slotKapraoA.id,
        serviceDate,
        slotLabel: slotKapraoA.label,
        menuNameSnapshot: 'กะเพราไก่',
        priceSatangSnapshot: 4500,
        quantity: 1,
        totalSatang: 4500,
        status: 'confirmed',
        paymentMode: 'pay_at_pickup',
        datasetMode: 'synthetic_demo',
        createdAt: ts,
        updatedAt: ts,
        clientRequestId: `seed_c_res_${seq}`,
      };
    });

    // Reproducible seeded DemandIntentEvent fixtures (zero PII, clearly flagged isSeededDemo: true)
    const demandIntentEvents: DemandIntentEvent[] = [
      // 14 สุกี้น้ำ (NO_MENU, 9 specify 41-50 THB, 3 <= 40 THB, 2 unknown budget; 4 expressed interest)
      ...Array.from({ length: 14 }, (_, idx): DemandIntentEvent => {
        const seq = idx + 1;
        const budget = idx < 9 ? 5000 : idx < 12 ? 4000 : null;
        const pickup = idx < 10 ? '12:30' : idx < 12 ? '12:00' : '11:45';
        return {
          eventId: `seed_intent_suki_${seq}`,
          requestId: `seed_req_suki_${seq}`,
          timestamp: `${serviceDate}T10:${String(10 + seq).padStart(2, '0')}:00+07:00`,
          serviceDate,
          normalizedMenu: 'สุกี้น้ำ',
          requestedCategory: 'ก๋วยเตี๋ยว/เมนูเส้นและน้ำ',
          maxBudgetSatang: budget,
          requestedPickupTime: pickup,
          nonSensitivePreferences: idx % 3 === 0 ? ['ไม่เผ็ด'] : [],
          matchOutcome: 'NO_MENU',
          mismatchReasons: ['NO_MENU'],
          primaryMismatchReason: 'NO_MENU',
          matchedOfferIds: [],
          explicitInterestStatus: idx < 4 ? 'expressed' : 'none',
          attributedStallId: null, // Campus-level opportunity
          isSeededDemo: true,
          datasetMode: 'synthetic_demo',
        };
      }),
      // 5 ราดหน้าทะเล (NO_MENU, 2 expressed interest)
      ...Array.from({ length: 5 }, (_, idx): DemandIntentEvent => {
        const seq = idx + 1;
        return {
          eventId: `seed_intent_radna_${seq}`,
          requestId: `seed_req_radna_${seq}`,
          timestamp: `${serviceDate}T10:${String(30 + seq).padStart(2, '0')}:00+07:00`,
          serviceDate,
          normalizedMenu: 'ราดหน้าทะเล',
          requestedCategory: 'อาหารจานเดียว',
          maxBudgetSatang: idx < 3 ? 6000 : 5000,
          requestedPickupTime: idx < 3 ? '12:20' : '12:45',
          nonSensitivePreferences: [],
          matchOutcome: 'NO_MENU',
          mismatchReasons: ['NO_MENU'],
          primaryMismatchReason: 'NO_MENU',
          matchedOfferIds: [],
          explicitInterestStatus: idx < 2 ? 'expressed' : 'none',
          attributedStallId: null,
          isSeededDemo: true,
          datasetMode: 'synthetic_demo',
        };
      }),
      // 3 ข้าวผัดต้มยำทะเลแห้ง (BUDGET_MISMATCH — menu exists at 55 THB, student asked 45-50 THB)
      ...Array.from({ length: 3 }, (_, idx): DemandIntentEvent => {
        const seq = idx + 1;
        return {
          eventId: `seed_intent_tomyum_${seq}`,
          requestId: `seed_req_tomyum_${seq}`,
          timestamp: `${serviceDate}T10:${String(40 + seq).padStart(2, '0')}:00+07:00`,
          serviceDate,
          normalizedMenu: 'ข้าวผัดต้มยำทะเลแห้ง',
          requestedCategory: 'ข้าวผัด',
          maxBudgetSatang: 5000,
          requestedPickupTime: '12:30',
          nonSensitivePreferences: [],
          matchOutcome: 'BUDGET_MISMATCH',
          mismatchReasons: ['BUDGET_MISMATCH'],
          primaryMismatchReason: 'BUDGET_MISMATCH',
          matchedOfferIds: [],
          explicitInterestStatus: 'none',
          attributedStallId: 'stall_1',
          isSeededDemo: true,
          datasetMode: 'synthetic_demo',
        };
      }),
      // 2 กะเพราไก่ (EXACT_MATCH)
      ...Array.from({ length: 2 }, (_, idx): DemandIntentEvent => {
        const seq = idx + 1;
        return {
          eventId: `seed_intent_kaprao_${seq}`,
          requestId: `seed_req_kaprao_${seq}`,
          timestamp: `${serviceDate}T10:${String(50 + seq).padStart(2, '0')}:00+07:00`,
          serviceDate,
          normalizedMenu: 'กะเพราไก่',
          requestedCategory: 'อาหารตามสั่ง',
          maxBudgetSatang: 5000,
          requestedPickupTime: '12:15',
          nonSensitivePreferences: [],
          matchOutcome: 'EXACT_MATCH',
          mismatchReasons: [],
          primaryMismatchReason: null,
          matchedOfferIds: [offerKapraoA.id],
          explicitInterestStatus: 'none',
          attributedStallId: 'stall_1',
          isSeededDemo: true,
          datasetMode: 'synthetic_demo',
        };
      }),
    ];

    return {
      scenarioId,
      serviceDate,
      offers: [
        offerKapraoA,
        offerGarlicChicken,
        offerTomYumSeafood,
        offerChickenRice,
        offerBoatNoodles,
      ],
      slots: [
        slotKapraoA,
        slotGarlicChicken,
        slotTomYumSeafood,
        slotChickenRice,
        slotBoatNoodles,
      ],
      reservations: reservationsC,
      interests: [],
      demandIntentEvents,
    };
  }

  return {
    scenarioId,
    serviceDate,
    offers: [
      offerKapraoA,
      offerGarlicChicken,
      offerTomYumSeafood,
      offerChickenRice,
      offerBoatNoodles,
    ],
    slots: [
      slotKapraoA,
      slotGarlicChicken,
      slotTomYumSeafood,
      slotChickenRice,
      slotBoatNoodles,
    ],
    reservations: [],
    interests: [],
    demandIntentEvents: [],
  };
}
