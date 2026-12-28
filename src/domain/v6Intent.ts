import { isValidTimeHHMM, satangToBaht, timeToMinutes } from './v6Reservation.ts';
import type {
  BudgetBucketSummary,
  BusinessOpportunityFactSheet,
  DemandIntentEvent,
  EnrichedOfferWithSlots,
  FullOfferWaitlistHint,
  MatchOutcome,
  MismatchReason,
  MismatchReasonBreakdownItem,
  PickupWindowDemandSummary,
  SpicyLevelTag,
  StudentConstraintParse,
  UnavailableMenuDemandSummary,
  V6DatasetMode,
  VendorDemandDiscoverySummary,
} from './v6Types.ts';

export const GENERIC_FOOD_TOKENS = new Set([
  'ข้าว',
  'อาหาร',
  'เมนู',
  'จาน',
  'กล่อง',
  'ชาม',
  'กิน',
  'ทาน',
  'ของกิน',
  'มื้อเที่ยง',
  'มื้อกลางวัน',
  'อะไรก็ได้',
  'แนะนำ',
]);

const DISH_CANONICAL_RULES: Array<{ canonical: string; patterns: string[] }> = [
  { canonical: 'สุกี้น้ำ', patterns: ['สุกี้น้ำ', 'สุกี้น้ำหมู', 'สุกี้น้ำไก่', 'สุกี้น้ำทะเล'] },
  { canonical: 'สุกี้แห้ง', patterns: ['สุกี้แห้ง', 'สุกี้ผัดแห้ง'] },
  { canonical: 'สุกี้', patterns: ['สุกี้'] },
  { canonical: 'ราดหน้าทะเล', patterns: ['ราดหน้าทะเล'] },
  { canonical: 'ราดหน้า', patterns: ['ราดหน้า'] },
  { canonical: 'ผัดซีอิ๊ว', patterns: ['ผัดซีอิ๊ว', 'เส้นใหญ่ผัดซีอิ๊ว'] },
  { canonical: 'กะเพราไก่', patterns: ['กะเพราไก่', 'กระเพราไก่', 'ข้าวกะเพราไก่', 'ข้าวกระเพราไก่'] },
  { canonical: 'ข้าวราดกะเพราหมูสับ', patterns: ['กะเพราหมู', 'กระเพราหมู'] },
  { canonical: 'ข้าวไก่กระเทียม', patterns: ['ไก่กระเทียม', 'ข้าวไก่กระเทียม'] },
  { canonical: 'ข้าวมันไก่', patterns: ['ข้าวมันไก่'] },
  { canonical: 'ข้าวผัดต้มยำทะเลแห้ง', patterns: ['ผัดต้มยำ', 'ข้าวผัดต้มยำ'] },
  { canonical: 'ก๋วยเตี๋ยวเรือ', patterns: ['ก๋วยเตี๋ยวเรือ', 'เตี๋ยวเรือ'] },
  { canonical: 'ก๋วยเตี๋ยวต้มยำ', patterns: ['ก๋วยเตี๋ยวต้มยำ', 'บะหมี่ต้มยำ'] },
  { canonical: 'ส้มตำไทย', patterns: ['ส้มตำไทย', 'ส้มตำ'] },
  { canonical: 'ข้าวไข่เจียว', patterns: ['ข้าวไข่เจียว', 'ไข่เจียว'] },
  { canonical: 'ข้าวหมูแดง', patterns: ['ข้าวหมูแดง'] },
  { canonical: 'ยำมาม่า', patterns: ['ยำมาม่า', 'ยำวุ้นเส้น'] },
  { canonical: 'ชาไทย', patterns: ['ชาไทย', 'ชาเย็น'] },
];

export const MISMATCH_REASON_LABELS_TH: Record<MismatchReason, string> = {
  NO_MENU: 'ยังไม่มีเมนูที่ต้องการเปิดรับจอง',
  FULLY_BOOKED: 'เมนูเปิดจองเต็มโควตาแล้ว',
  BUDGET_MISMATCH: 'ราคาสูงกว่างบประมาณที่ระบุ',
  PICKUP_TIME_MISMATCH: 'ช่วงเวลารับไม่ตรงตามที่ต้องการ',
  PREFERENCE_MISMATCH: 'เงื่อนไขความชอบ/อาหารไม่ตรง',
  UNKNOWN: 'ข้อมูลยังไม่พอระบุสาเหตุชัดเจน',
};

const MISMATCH_PRIORITY: MismatchReason[] = [
  'NO_MENU',
  'FULLY_BOOKED',
  'BUDGET_MISMATCH',
  'PICKUP_TIME_MISMATCH',
  'PREFERENCE_MISMATCH',
  'UNKNOWN',
];

export function normalizeRequestedMenuName(rawName?: string | null): string | null {
  if (!rawName) return null;
  const cleaned = rawName
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();
  if (GENERIC_FOOD_TOKENS.has(lower)) {
    return null;
  }

  for (const rule of DISH_CANONICAL_RULES) {
    if (rule.patterns.some((p) => lower.includes(p.toLowerCase()))) {
      return rule.canonical;
    }
  }

  const stripped = cleaned
    .replace(/(ครับ|ค่ะ|นะคะ|นะ|หน่อย|สักจาน|ซักจาน)$/g, '')
    .trim();
  if (!stripped || GENERIC_FOOD_TOKENS.has(stripped.toLowerCase())) {
    return null;
  }
  return stripped.slice(0, 80);
}

export function describeSpicyNotice(spicyLevel: SpicyLevelTag, allergenNote: string): string {
  if (spicyLevel === 'non_spicy') {
    return `ร้านระบุว่าไม่เผ็ด · ${allergenNote}`;
  }
  if (spicyLevel === 'mild') {
    return `เผ็ดน้อย/ปานกลาง · ${allergenNote}`;
  }
  if (spicyLevel === 'spicy') {
    return `เผ็ด · ${allergenNote}`;
  }
  return `ไม่ระบุระดับความเผ็ด/สารก่อภูมิแพ้ (unknown) — กรุณาสอบถามร้านก่อนจอง`;
}

export interface ClassifiedCandidate {
  offerId: string;
  slotId: string;
  stallId: string;
  menuName: string;
  stallName: string;
  description: string;
  priceSatang: number;
  startTime: string;
  endTime: string;
  slotLabel: string;
  availableQty: number;
  spicyLevel: SpicyLevelTag;
  dietaryTags: string[];
  dietaryNotice: string;
  satisfiedConditions: string[];
}

export interface IntentClassificationResult {
  normalizedMenu: string | null;
  requestedCategory: string | null;
  requestedPickupWindowLabel: string | null;
  matchOutcome: MatchOutcome;
  mismatchReasons: MismatchReason[];
  primaryMismatchReason: MismatchReason | null;
  isExactMatch: boolean;
  exactCandidates: ClassifiedCandidate[];
  alternativeCandidates: ClassifiedCandidate[];
  matchedOfferIds: string[];
  attributedStallId: string | null;
  waitlistHint: FullOfferWaitlistHint | null;
}

function getSpecificFoodTokens(constraints: StudentConstraintParse, normalizedMenu: string | null): string[] {
  const rawTokens: string[] = [];
  if (normalizedMenu) rawTokens.push(normalizedMenu);
  if (constraints.requestedMenuRaw) {
    const cleanRaw = constraints.requestedMenuRaw.trim();
    if (cleanRaw && !GENERIC_FOOD_TOKENS.has(cleanRaw.toLowerCase())) {
      rawTokens.push(cleanRaw);
    }
  }
  for (const kw of constraints.keywords || []) {
    const clean = kw.trim();
    if (clean && !GENERIC_FOOD_TOKENS.has(clean.toLowerCase())) {
      rawTokens.push(clean);
    }
  }
  return Array.from(new Set(rawTokens));
}

function doesOfferMatchMenuTokens(
  entry: EnrichedOfferWithSlots,
  specificTokens: string[]
): boolean {
  if (specificTokens.length === 0) return true;
  const hay = `${entry.offer.menuName} ${entry.offer.description || ''} ${entry.offer.stallName}`.toLowerCase();
  const normalizedOfferName = normalizeRequestedMenuName(entry.offer.menuName);

  return specificTokens.some((token) => {
    const tLower = token.toLowerCase();
    if (hay.includes(tLower)) return true;
    const normToken = normalizeRequestedMenuName(token);
    if (normToken && normalizedOfferName && normToken === normalizedOfferName) {
      return true;
    }
    return false;
  });
}

function doesOfferSatisfyPreferences(
  entry: EnrichedOfferWithSlots,
  constraints: StudentConstraintParse
): boolean {
  if (constraints.preferredSpicyLevel === 'non_spicy') {
    if (entry.offer.dietary.spicyLevel !== 'non_spicy') return false;
  } else if (constraints.preferredSpicyLevel === 'mild') {
    if (
      entry.offer.dietary.spicyLevel === 'spicy' ||
      entry.offer.dietary.spicyLevel === 'unknown'
    ) {
      return false;
    }
  }

  const prefs = (constraints.supportedPreferences || []).map((p) => p.toLowerCase().trim());
  if (prefs.includes('no_pork') || prefs.includes('ไม่ใส่หมู') || prefs.includes('ไม่กินหมู')) {
    const hasNoPorkTag = entry.offer.dietary.dietaryTags.includes('no_pork');
    const mentionsPork = entry.offer.menuName.includes('หมู');
    if (!hasNoPorkTag || mentionsPork) return false;
  }
  if (prefs.includes('halal') || prefs.includes('ฮาลาล')) {
    if (!entry.offer.dietary.dietaryTags.includes('halal')) return false;
  }
  return true;
}

function computeSatisfiedConditions(params: {
  entry: EnrichedOfferWithSlots;
  slotEndTime: string;
  constraints: StudentConstraintParse;
  menuMatched: boolean;
}): string[] {
  const { entry, slotEndTime, constraints, menuMatched } = params;
  const satisfied: string[] = [];

  if (menuMatched) {
    satisfied.push('ตรงเมนูที่ต้องการ');
  }
  if (
    constraints.maxBudgetSatang !== null &&
    entry.offer.priceSatang <= constraints.maxBudgetSatang
  ) {
    satisfied.push(`อยู่ในงบไม่เกิน ${satangToBaht(constraints.maxBudgetSatang)} บาท`);
  }
  if (
    constraints.latestPickupTime &&
    isValidTimeHHMM(constraints.latestPickupTime) &&
    timeToMinutes(slotEndTime) <= timeToMinutes(constraints.latestPickupTime)
  ) {
    satisfied.push(`รับได้ก่อน ${constraints.latestPickupTime} น.`);
  }
  if (
    constraints.preferredSpicyLevel === 'non_spicy' &&
    entry.offer.dietary.spicyLevel === 'non_spicy'
  ) {
    satisfied.push('ร้านยืนยันไม่เผ็ด');
  } else if (
    constraints.preferredSpicyLevel === 'mild' &&
    (entry.offer.dietary.spicyLevel === 'non_spicy' ||
      entry.offer.dietary.spicyLevel === 'mild')
  ) {
    satisfied.push('เผ็ดน้อย/ไม่เผ็ด');
  }
  return satisfied;
}

export function classifyStudentIntentAgainstCatalog(params: {
  constraints: StudentConstraintParse;
  enrichedOffers: EnrichedOfferWithSlots[];
  nowMs?: number;
}): IntentClassificationResult {
  const { constraints, enrichedOffers } = params;
  const nowMs = params.nowMs ?? Date.now();

  const normalizedMenu =
    normalizeRequestedMenuName(constraints.normalizedMenuName) ||
    normalizeRequestedMenuName(constraints.requestedMenuRaw) ||
    constraints.keywords
      .map((k) => normalizeRequestedMenuName(k))
      .find((v): v is string => Boolean(v)) ||
    null;

  const specificTokens = getSpecificFoodTokens(constraints, normalizedMenu);
  const hasSpecificMenuRequest = specificTokens.length > 0;
  const publishedOffers = enrichedOffers.filter((e) => e.offer.status === 'published');

  const isSlotBookableNow = (slot: EnrichedOfferWithSlots['slots'][number]): boolean => {
    if (slot.status !== 'open' || slot.availableQty <= 0) return false;
    const cutoffMs = Date.parse(slot.cutoffAt);
    if (!Number.isNaN(cutoffMs) && nowMs > cutoffMs) return false;
    return true;
  };

  const isWithinRequestedTime = (endTime: string): boolean => {
    if (!constraints.latestPickupTime || !isValidTimeHHMM(constraints.latestPickupTime)) {
      return true;
    }
    return timeToMinutes(endTime) <= timeToMinutes(constraints.latestPickupTime);
  };

  // 1. Strict Exact Matches
  const exactCandidates: ClassifiedCandidate[] = [];
  for (const entry of publishedOffers) {
    if (!doesOfferMatchMenuTokens(entry, specificTokens)) continue;
    if (
      constraints.maxBudgetSatang !== null &&
      entry.offer.priceSatang > constraints.maxBudgetSatang
    ) {
      continue;
    }
    if (!doesOfferSatisfyPreferences(entry, constraints)) continue;

    for (const slot of entry.slots) {
      if (!isSlotBookableNow(slot)) continue;
      if (!isWithinRequestedTime(slot.endTime)) continue;

      exactCandidates.push({
        offerId: entry.offer.id,
        slotId: slot.id,
        stallId: entry.offer.stallId,
        menuName: entry.offer.menuName,
        stallName: entry.offer.stallName,
        description: entry.offer.description || '',
        priceSatang: entry.offer.priceSatang,
        startTime: slot.startTime,
        endTime: slot.endTime,
        slotLabel: slot.label,
        availableQty: slot.availableQty,
        spicyLevel: entry.offer.dietary.spicyLevel,
        dietaryTags: entry.offer.dietary.dietaryTags,
        dietaryNotice: describeSpicyNotice(
          entry.offer.dietary.spicyLevel,
          entry.offer.dietary.allergenNote
        ),
        satisfiedConditions: computeSatisfiedConditions({
          entry,
          slotEndTime: slot.endTime,
          constraints,
          menuMatched: hasSpecificMenuRequest,
        }),
      });
    }
  }

  const requestedPickupWindowLabel = constraints.requestedPickupTimeStart && constraints.requestedPickupTimeEnd
    ? `${constraints.requestedPickupTimeStart}-${constraints.requestedPickupTimeEnd}`
    : constraints.latestPickupTime || null;

  if (exactCandidates.length > 0) {
    const exactStalls = Array.from(new Set(exactCandidates.map((c) => c.stallId)));
    return {
      normalizedMenu,
      requestedCategory: constraints.requestedCategory?.trim() || null,
      requestedPickupWindowLabel,
      matchOutcome: 'EXACT_MATCH',
      mismatchReasons: [],
      primaryMismatchReason: null,
      isExactMatch: true,
      exactCandidates,
      alternativeCandidates: [],
      matchedOfferIds: Array.from(new Set(exactCandidates.map((c) => c.offerId))),
      attributedStallId: exactStalls.length === 1 ? exactStalls[0] : null,
      waitlistHint: null,
    };
  }

  // 2. Deterministic Unmet Reason Classification
  const mismatchSet = new Set<MismatchReason>();
  const menuMatchingOffers = hasSpecificMenuRequest
    ? publishedOffers.filter((e) => doesOfferMatchMenuTokens(e, specificTokens))
    : publishedOffers;

  let waitlistHint: FullOfferWaitlistHint | null = null;
  let attributedStallId: string | null = null;

  if (hasSpecificMenuRequest && menuMatchingOffers.length === 0) {
    mismatchSet.add('NO_MENU');
  } else {
    const targetOffers = menuMatchingOffers.length > 0 ? menuMatchingOffers : publishedOffers;
    const stallIds = Array.from(new Set(targetOffers.map((e) => e.offer.stallId)));
    if (hasSpecificMenuRequest && stallIds.length === 1) {
      attributedStallId = stallIds[0];
    }

    const anySlotBookableInTargets = targetOffers.some((e) =>
      e.slots.some((s) => isSlotBookableNow(s))
    );
    if (targetOffers.length > 0 && !anySlotBookableInTargets) {
      mismatchSet.add('FULLY_BOOKED');
      const fullTarget = targetOffers.find((e) => e.slots.length > 0);
      if (fullTarget) {
        waitlistHint = {
          offerId: fullTarget.offer.id,
          slotId: fullTarget.slots[0].id,
          menuName: fullTarget.offer.menuName,
          stallName: fullTarget.offer.stallName,
          slotLabel: fullTarget.slots[0].label,
        };
      }
    }

    if (
      constraints.maxBudgetSatang !== null &&
      targetOffers.length > 0 &&
      targetOffers.every((e) => e.offer.priceSatang > constraints.maxBudgetSatang!)
    ) {
      mismatchSet.add('BUDGET_MISMATCH');
    }

    if (constraints.latestPickupTime && isValidTimeHHMM(constraints.latestPickupTime)) {
      const hasAnyBookableMatchingTime = targetOffers.some((e) =>
        e.slots.some((s) => isSlotBookableNow(s) && isWithinRequestedTime(s.endTime))
      );
      if (anySlotBookableInTargets && !hasAnyBookableMatchingTime) {
        mismatchSet.add('PICKUP_TIME_MISMATCH');
      }
    }

    const hasPreferenceConstraint =
      constraints.preferredSpicyLevel !== 'any' ||
      (constraints.supportedPreferences && constraints.supportedPreferences.length > 0);
    if (
      hasPreferenceConstraint &&
      targetOffers.length > 0 &&
      targetOffers.every((e) => !doesOfferSatisfyPreferences(e, constraints))
    ) {
      mismatchSet.add('PREFERENCE_MISMATCH');
    }

    const hasAnySignalForMenu = Boolean(
      normalizedMenu ||
        constraints.maxBudgetSatang !== null ||
        constraints.latestPickupTime ||
        constraints.preferredSpicyLevel !== 'any' ||
        (constraints.supportedPreferences && constraints.supportedPreferences.length > 0) ||
        specificTokens.length > 0
    );

    if (hasAnySignalForMenu && mismatchSet.size === 0 && targetOffers.length === 0) {
      mismatchSet.add('NO_MENU');
    }
  }

  const hasAnySignal = Boolean(
    normalizedMenu ||
      constraints.maxBudgetSatang !== null ||
      constraints.latestPickupTime ||
      constraints.preferredSpicyLevel !== 'any' ||
      (constraints.supportedPreferences && constraints.supportedPreferences.length > 0) ||
      specificTokens.length > 0
  );

  if (!hasAnySignal || mismatchSet.size === 0) {
    mismatchSet.add('UNKNOWN');
  }

  const mismatchReasons = MISMATCH_PRIORITY.filter((r) => mismatchSet.has(r));
  const primaryMismatchReason: MismatchReason = mismatchReasons[0] || 'UNKNOWN';

  // 3. Genuine Available Alternatives (never fabricated, never labeled exact match)
  const alternativePool: Array<{ candidate: ClassifiedCandidate; score: number }> = [];
  for (const entry of publishedOffers) {
    const menuMatched = hasSpecificMenuRequest
      ? doesOfferMatchMenuTokens(entry, specificTokens)
      : false;
    const budgetOk =
      constraints.maxBudgetSatang === null ||
      entry.offer.priceSatang <= constraints.maxBudgetSatang;
    const prefOk = doesOfferSatisfyPreferences(entry, constraints);

    for (const slot of entry.slots) {
      if (!isSlotBookableNow(slot)) continue;
      const timeOk = isWithinRequestedTime(slot.endTime);

      let score = 0;
      if (menuMatched) score += 50;
      if (budgetOk) score += 30;
      if (timeOk) score += 25;
      if (prefOk) score += 20;
      // Prefer genuine options matching at least budget or time or menu
      if (score === 0) continue;

      score += Math.max(0, 1440 - timeToMinutes(slot.startTime)) / 200;
      score += Math.min(slot.availableQty, 20) * 0.2;

      const satisfiedConditions = computeSatisfiedConditions({
        entry,
        slotEndTime: slot.endTime,
        constraints,
        menuMatched,
      });

      alternativePool.push({
        score,
        candidate: {
          offerId: entry.offer.id,
          slotId: slot.id,
          stallId: entry.offer.stallId,
          menuName: entry.offer.menuName,
          stallName: entry.offer.stallName,
          description: entry.offer.description || '',
          priceSatang: entry.offer.priceSatang,
          startTime: slot.startTime,
          endTime: slot.endTime,
          slotLabel: slot.label,
          availableQty: slot.availableQty,
          spicyLevel: entry.offer.dietary.spicyLevel,
          dietaryTags: entry.offer.dietary.dietaryTags,
          dietaryNotice: describeSpicyNotice(
            entry.offer.dietary.spicyLevel,
            entry.offer.dietary.allergenNote
          ),
          satisfiedConditions,
        },
      });
    }
  }

  alternativePool.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.001) return b.score - a.score;
    return a.candidate.priceSatang - b.candidate.priceSatang;
  });

  const alternativeCandidates: ClassifiedCandidate[] = [];
  const seenOfferAlt = new Set<string>();
  for (const item of alternativePool) {
    if (!seenOfferAlt.has(item.candidate.offerId)) {
      alternativeCandidates.push(item.candidate);
      seenOfferAlt.add(item.candidate.offerId);
      if (alternativeCandidates.length >= 3) break;
    }
  }

  let matchOutcome: MatchOutcome;
  if (primaryMismatchReason === 'NO_MENU') {
    matchOutcome = 'NO_MENU';
  } else if (primaryMismatchReason === 'FULLY_BOOKED') {
    matchOutcome = 'FULLY_BOOKED';
  } else if (mismatchReasons.length > 1 && alternativeCandidates.length > 0) {
    matchOutcome = 'PARTIAL_MATCH';
  } else {
    matchOutcome = primaryMismatchReason;
  }

  return {
    normalizedMenu,
    requestedCategory: constraints.requestedCategory?.trim() || null,
    requestedPickupWindowLabel,
    matchOutcome,
    mismatchReasons,
    primaryMismatchReason,
    isExactMatch: false,
    exactCandidates: [],
    alternativeCandidates,
    matchedOfferIds: alternativeCandidates.map((c) => c.offerId),
    attributedStallId,
    waitlistHint,
  };
}

function classifyBudgetBucket(maxBudgetSatang: number | null): {
  key: string;
  labelTh: string;
} | null {
  if (maxBudgetSatang === null || !Number.isFinite(maxBudgetSatang) || maxBudgetSatang <= 0) {
    return null;
  }
  const baht = satangToBaht(maxBudgetSatang);
  if (baht <= 40) return { key: 'le_40', labelTh: 'ไม่เกิน 40 บาท' };
  if (baht <= 50) return { key: '41_50', labelTh: '41–50 บาท' };
  if (baht <= 60) return { key: '51_60', labelTh: '51–60 บาท' };
  return { key: 'gt_60', labelTh: 'มากกว่า 60 บาท' };
}

const BUDGET_BUCKET_ORDER = [
  { key: 'le_40', labelTh: 'ไม่เกิน 40 บาท' },
  { key: '41_50', labelTh: '41–50 บาท' },
  { key: '51_60', labelTh: '51–60 บาท' },
  { key: 'gt_60', labelTh: 'มากกว่า 60 บาท' },
];

function classifyPickupBucket(requestedPickupTime: string | null): {
  key: string;
  labelTh: string;
} | null {
  if (!requestedPickupTime) return null;
  const hhmmMatch = requestedPickupTime.match(/(\d{2}:\d{2})/);
  if (!hhmmMatch || !isValidTimeHHMM(hhmmMatch[1])) return null;
  const mins = timeToMinutes(hhmmMatch[1]);
  if (mins < timeToMinutes('11:30')) {
    return { key: 'before_1130', labelTh: 'ก่อน 11:30 น.' };
  }
  if (mins <= timeToMinutes('12:00')) {
    return { key: '1130_1200', labelTh: '11:30–12:00 น.' };
  }
  if (mins <= timeToMinutes('12:30')) {
    return { key: '1201_1230', labelTh: '12:01–12:30 น.' };
  }
  return { key: 'after_1230', labelTh: 'หลัง 12:30 น.' };
}

const PICKUP_BUCKET_ORDER = [
  { key: 'before_1130', labelTh: 'ก่อน 11:30 น.' },
  { key: '1130_1200', labelTh: '11:30–12:00 น.' },
  { key: '1201_1230', labelTh: '12:01–12:30 น.' },
  { key: 'after_1230', labelTh: 'หลัง 12:30 น.' },
];

function buildBudgetDistribution(events: DemandIntentEvent[]): {
  buckets: BudgetBucketSummary[];
  statedCount: number;
  unknownCount: number;
} {
  const counts = new Map<string, number>();
  let statedCount = 0;
  let unknownCount = 0;

  for (const ev of events) {
    const b = classifyBudgetBucket(ev.maxBudgetSatang);
    if (!b) {
      unknownCount += 1;
    } else {
      statedCount += 1;
      counts.set(b.key, (counts.get(b.key) || 0) + 1);
    }
  }

  const buckets: BudgetBucketSummary[] = BUDGET_BUCKET_ORDER.map((meta) => {
    const count = counts.get(meta.key) || 0;
    return {
      bucketKey: meta.key,
      labelTh: meta.labelTh,
      count,
      pct: statedCount > 0 ? Math.round((count / statedCount) * 100) : 0,
    };
  }).filter((b) => b.count > 0);

  return { buckets, statedCount, unknownCount };
}

function buildPickupDistribution(events: DemandIntentEvent[]): {
  windows: PickupWindowDemandSummary[];
  statedCount: number;
  unknownCount: number;
} {
  const counts = new Map<string, number>();
  let statedCount = 0;
  let unknownCount = 0;

  for (const ev of events) {
    const w = classifyPickupBucket(ev.requestedPickupTime);
    if (!w) {
      unknownCount += 1;
    } else {
      statedCount += 1;
      counts.set(w.key, (counts.get(w.key) || 0) + 1);
    }
  }

  const windows: PickupWindowDemandSummary[] = PICKUP_BUCKET_ORDER.map((meta) => {
    const count = counts.get(meta.key) || 0;
    return {
      windowKey: meta.key,
      labelTh: meta.labelTh,
      count,
      pct: statedCount > 0 ? Math.round((count / statedCount) * 100) : 0,
    };
  }).filter((w) => w.count > 0);

  return { windows, statedCount, unknownCount };
}

export function buildVendorDemandDiscoverySummary(params: {
  stallId: string;
  stallName: string;
  serviceDate: string;
  datasetMode: V6DatasetMode;
  events: DemandIntentEvent[];
  filterServiceDate?: string | 'all';
}): VendorDemandDiscoverySummary {
  const { stallId, stallName, serviceDate, datasetMode, events } = params;
  const dateFilter = params.filterServiceDate ?? serviceDate;

  // Include events attributed to this stall OR campus-level (attributedStallId === null)
  const relevantEvents = events.filter((ev) => {
    if (ev.datasetMode !== datasetMode) return false;
    if (dateFilter !== 'all' && ev.serviceDate !== dateFilter) return false;
    return ev.attributedStallId === null || ev.attributedStallId === stallId;
  });

  const totalProcessedSearches = relevantEvents.length;
  const exactMatchCount = relevantEvents.filter(
    (e) => e.matchOutcome === 'EXACT_MATCH'
  ).length;
  const unmetEvents = relevantEvents.filter(
    (e) => e.matchOutcome !== 'EXACT_MATCH'
  );
  const unmetSearchCount = unmetEvents.length;
  const unmetIntentRatePct =
    totalProcessedSearches > 0
      ? Math.round((unmetSearchCount / totalProcessedSearches) * 1000) / 10
      : 0;

  const explicitInterestCount = relevantEvents.filter(
    (e) => e.explicitInterestStatus === 'expressed'
  ).length;
  const waitlistConvertedCount = relevantEvents.filter(
    (e) => e.explicitInterestStatus === 'waitlist_converted'
  ).length;
  const seededDemoEventCount = relevantEvents.filter((e) => e.isSeededDemo).length;
  const liveEventCount = relevantEvents.filter((e) => !e.isSeededDemo).length;

  const campusLevelUnmetCount = unmetEvents.filter(
    (e) => e.attributedStallId === null
  ).length;
  const storeSpecificUnmetCount = unmetEvents.filter(
    (e) => e.attributedStallId === stallId
  ).length;

  // Group unmet events by consistent primaryMismatchReason (MUST sum to unmetSearchCount)
  const reasonCounts = new Map<MismatchReason, number>();
  for (const ev of unmetEvents) {
    const reason: MismatchReason = ev.primaryMismatchReason || 'UNKNOWN';
    reasonCounts.set(reason, (reasonCounts.get(reason) || 0) + 1);
  }
  const reasonBreakdown: MismatchReasonBreakdownItem[] = MISMATCH_PRIORITY.map((reason) => {
    const count = reasonCounts.get(reason) || 0;
    return {
      reason,
      labelTh: MISMATCH_REASON_LABELS_TH[reason],
      count,
      pct: unmetSearchCount > 0 ? Math.round((count / unmetSearchCount) * 100) : 0,
    };
  }).filter((item) => item.count > 0);

  // Group unmet events by normalized requested menu
  const menuGroups = new Map<string, DemandIntentEvent[]>();
  for (const ev of unmetEvents) {
    const key = ev.normalizedMenu || ev.requestedCategory || 'ไม่ระบุชื่อเมนูเฉพาะ';
    const list = menuGroups.get(key) || [];
    list.push(ev);
    menuGroups.set(key, list);
  }

  const topUnavailableMenus: UnavailableMenuDemandSummary[] = Array.from(
    menuGroups.entries()
  )
    .map(([menuKey, groupEvents]) => {
      const reasonFreq = new Map<MismatchReason, number>();
      for (const ev of groupEvents) {
        const r = ev.primaryMismatchReason || 'UNKNOWN';
        reasonFreq.set(r, (reasonFreq.get(r) || 0) + 1);
      }
      const primaryReason =
        Array.from(reasonFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
        'NO_MENU';

      const storeAttributedCount = groupEvents.filter(
        (e) => e.attributedStallId === stallId
      ).length;
      const scope: 'campus_level' | 'store_specific' =
        storeAttributedCount > 0 ? 'store_specific' : 'campus_level';

      const budgetDist = buildBudgetDistribution(groupEvents);
      const pickupDist = buildPickupDistribution(groupEvents);

      return {
        menuKey,
        menuName: menuKey,
        unmetSearchCount: groupEvents.length,
        explicitInterestCount: groupEvents.filter(
          (e) => e.explicitInterestStatus === 'expressed'
        ).length,
        seededCount: groupEvents.filter((e) => e.isSeededDemo).length,
        liveCount: groupEvents.filter((e) => !e.isSeededDemo).length,
        scope,
        attributedStallId: scope === 'store_specific' ? stallId : null,
        primaryReason,
        budgetBuckets: budgetDist.buckets,
        statedBudgetCount: budgetDist.statedCount,
        unknownBudgetCount: budgetDist.unknownCount,
        pickupWindows: pickupDist.windows,
        unknownPickupCount: pickupDist.unknownCount,
      };
    })
    .sort((a, b) => {
      if (b.unmetSearchCount !== a.unmetSearchCount) {
        return b.unmetSearchCount - a.unmetSearchCount;
      }
      return b.explicitInterestCount - a.explicitInterestCount;
    });

  const overallBudget = buildBudgetDistribution(unmetEvents);
  const overallPickup = buildPickupDistribution(unmetEvents);

  return {
    stallId,
    stallName,
    serviceDate: dateFilter === 'all' ? serviceDate : dateFilter,
    datasetMode,
    totalProcessedSearches,
    exactMatchCount,
    unmetSearchCount,
    unmetIntentRatePct,
    explicitInterestCount,
    waitlistConvertedCount,
    seededDemoEventCount,
    liveEventCount,
    campusLevelUnmetCount,
    storeSpecificUnmetCount,
    topUnavailableMenus,
    reasonBreakdown,
    overallBudgetDistribution: overallBudget.buckets,
    overallUnknownBudgetCount: overallBudget.unknownCount,
    overallPickupDistribution: overallPickup.windows,
    overallUnknownPickupCount: overallPickup.unknownCount,
  };
}

export function buildBusinessOpportunityFacts(params: {
  summary: VendorDemandDiscoverySummary;
  menuKey: string;
  isInStallCatalog: boolean;
}): BusinessOpportunityFactSheet | null {
  const { summary, menuKey, isInStallCatalog } = params;
  const target =
    summary.topUnavailableMenus.find((m) => m.menuKey === menuKey) ||
    summary.topUnavailableMenus[0] ||
    null;

  if (!target) return null;

  const dominantBudget =
    [...target.budgetBuckets].sort((a, b) => b.count - a.count)[0] || null;
  const dominantPickup =
    [...target.pickupWindows].sort((a, b) => b.count - a.count)[0] || null;

  const budgetClause =
    dominantBudget && target.statedBudgetCount > 0
      ? ` โดย ${dominantBudget.count} จาก ${target.statedBudgetCount} คำค้นหาที่ระบุงบอยู่ในช่วง ${dominantBudget.labelTh}`
      : '';
  const pickupClause = dominantPickup
    ? ` และช่วงเวลาที่พบบ่อยคือ ${dominantPickup.labelTh} (${dominantPickup.count} ครั้ง)`
    : '';
  const interestClause =
    target.explicitInterestCount > 0
      ? ` พร้อมการกดแจ้งความสนใจเมนูนี้แยกต่างหากอีก ${target.explicitInterestCount} ครั้ง`
      : '';

  const scopeNotice =
    target.scope === 'campus_level'
      ? 'ความต้องการระดับศูนย์อาหาร (ยังไม่ได้ผูกกับร้านใดโดยเฉพาะ)'
      : `ความต้องการที่เกี่ยวข้องกับร้าน ${summary.stallName}`;

  const ruleExplanation =
    `เมนู "${target.menuName}" มีคำค้นหาที่ยังไม่พบรายการเปิดจองตรงเงื่อนไข ${target.unmetSearchCount} ครั้ง${interestClause}${budgetClause}${pickupClause} ` +
    `(${scopeNotice}) — หากร้านพร้อมทำเมนูนี้ได้ สามารถกด "ทดลองสร้างรายการเปิดจอง" เพื่อกำหนดราคา จำนวน และเวลาด้วยตนเองก่อนเปิดรับจองจริง`;

  return {
    stallId: summary.stallId,
    stallName: summary.stallName,
    serviceDate: summary.serviceDate,
    menuKey: target.menuKey,
    menuName: target.menuName,
    scope: target.scope,
    unmetSearchCount: target.unmetSearchCount,
    explicitInterestCount: target.explicitInterestCount,
    statedBudgetCount: target.statedBudgetCount,
    dominantBudgetRangeLabel: dominantBudget?.labelTh ?? null,
    dominantBudgetCount: dominantBudget?.count ?? 0,
    dominantPickupWindowLabel: dominantPickup?.labelTh ?? null,
    dominantPickupCount: dominantPickup?.count ?? 0,
    primaryMismatchReason: target.primaryReason,
    isInStallCatalog,
    seededCount: target.seededCount,
    liveCount: target.liveCount,
    ruleExplanation,
    observationScopeNote:
      'ตัวเลขนี้สะท้อนคำค้นหาและความสนใจของนักศึกษาใน KINRAI เท่านั้น ไม่ใช่ยอดจองยืนยัน กำไร หรือกำลังการผลิตของร้าน',
  };
}
