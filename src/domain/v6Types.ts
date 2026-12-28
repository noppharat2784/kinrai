export type OfferStatus = 'draft' | 'published' | 'closed';

export type SlotStatus = 'open' | 'closed';

export type V6ReservationStatus =
  | 'confirmed'
  | 'ready'
  | 'collected'
  | 'cancelled'
  | 'no_show';

export type DemandInterestStatus = 'active' | 'withdrawn' | 'converted';

export type V6DemoScenarioId = 'scenario_a' | 'scenario_b' | 'scenario_c';

export type V6DatasetMode = 'synthetic_demo' | 'live_pilot';

export type SpicyLevelTag = 'non_spicy' | 'mild' | 'spicy' | 'unknown';

export interface DietaryMeta {
  spicyLevel: SpicyLevelTag;
  dietaryTags: string[]; // e.g., ['halal', 'no_pork', 'verified_non_spicy']
  allergensKnown: boolean;
  allergenNote: string;
}

export interface ReservationOffer {
  id: string;
  stallId: string;
  stallName: string;
  menuItemId: string;
  menuName: string;
  description?: string;
  priceSatang: number; // integer satang, e.g. 4500 = 45 THB
  serviceDate: string; // YYYY-MM-DD in Asia/Bangkok
  status: OfferStatus;
  dietary: DietaryMeta;
  datasetMode: V6DatasetMode;
  createdAt: string;
  updatedAt: string;
}

export interface V6PickupSlot {
  id: string;
  offerId: string;
  stallId: string;
  serviceDate: string; // YYYY-MM-DD in Asia/Bangkok
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  startAt: string; // ISO-8601 +07:00
  endAt: string; // ISO-8601 +07:00
  label: string; // e.g. "12:00 - 12:10"
  quota: number; // vendor-defined reservation quota (independent of physical stock)
  bookedQty: number; // allocated (confirmed + ready + collected + no_show); excludes valid cancelled releases
  availableQty: number; // derived: max(0, quota - bookedQty)
  status: SlotStatus;
  cutoffAt: string; // ISO-8601 +07:00
  version: number;
  updatedAt: string;
}

export interface V6Reservation {
  id: string;
  referenceCode: string; // e.g. "KR-101"
  userId: string;
  stallId: string;
  stallName: string;
  offerId: string;
  slotId: string;
  serviceDate: string;
  slotLabel: string;
  menuNameSnapshot: string;
  priceSatangSnapshot: number;
  quantity: number;
  totalSatang: number;
  status: V6ReservationStatus;
  paymentMode: 'pay_at_pickup';
  datasetMode: V6DatasetMode;
  createdAt: string;
  updatedAt: string;
  clientRequestId: string;
  note?: string;
}

export interface DemandInterest {
  id: string; // deterministic: `${userId}__${slotId}`
  userId: string;
  stallId: string;
  offerId: string;
  slotId: string;
  status: DemandInterestStatus;
  datasetMode: V6DatasetMode;
  createdAt: string;
  updatedAt: string;
}

export interface VendorNotificationEvent {
  id: string;
  userId: string;
  stallId: string;
  slotId: string;
  offerId: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface EnrichedOfferWithSlots {
  offer: ReservationOffer;
  slots: V6PickupSlot[];
  totalQuota: number;
  totalBooked: number;
  totalAvailable: number;
  activeWaitlistBySlot: Record<string, number>;
  userWaitlistedSlots: Record<string, boolean>;
}

export interface MenuSlotSummaryRow {
  offerId: string;
  slotId: string;
  menuName: string;
  priceSatang: number;
  serviceDate: string;
  slotLabel: string;
  startTime: string;
  endTime: string;
  quota: number;
  bookedQty: number;
  availableQty: number;
  slotStatus: SlotStatus;
  offerStatus: OfferStatus;
  confirmedQty: number;
  readyQty: number;
  collectedQty: number;
  cancelledQty: number;
  noShowQty: number;
  outstandingToPrepareQty: number; // confirmed + ready only (never inflated by collected/cancelled)
  activeInterestedUsers: number;
}

export interface VendorDashboardSummary {
  stallId: string;
  stallName: string;
  serviceDate: string;
  datasetMode: V6DatasetMode;
  totalPublishedQuota: number;
  totalAllocatedQty: number;
  totalAvailableQty: number;
  outstandingConfirmedAndReadyQty: number;
  collectedQty: number;
  cancelledQty: number;
  totalActiveInterestedUsers: number;
  rows: MenuSlotSummaryRow[];
  reservations: V6Reservation[];
}

export interface VendorDraftSuggestion {
  menuItemId: string | null;
  menuName: string | null;
  isNewMenu: boolean;
  priceSatang: number | null;
  quota: number | null;
  serviceDate: string | null;
  pickupStart: string | null;
  pickupEnd: string | null;
}

export interface VendorDraftAssistantResponse {
  action: 'draft' | 'clarify';
  draft: VendorDraftSuggestion | null;
  missingFields: string[];
  clarificationQuestion: string | null;
  warnings: string[];
  modelUsed: string;
}

export type MatchOutcome =
  | 'EXACT_MATCH'
  | 'PARTIAL_MATCH'
  | 'NO_MENU'
  | 'FULLY_BOOKED'
  | 'BUDGET_MISMATCH'
  | 'PICKUP_TIME_MISMATCH'
  | 'PREFERENCE_MISMATCH'
  | 'UNKNOWN';

export type MismatchReason =
  | 'NO_MENU'
  | 'FULLY_BOOKED'
  | 'BUDGET_MISMATCH'
  | 'PICKUP_TIME_MISMATCH'
  | 'PREFERENCE_MISMATCH'
  | 'UNKNOWN';

export type ExplicitInterestStatus =
  | 'none'
  | 'expressed'
  | 'waitlist_converted';

export interface StudentConstraintParse {
  requestedMenuRaw?: string | null;
  normalizedMenuName?: string | null;
  requestedCategory?: string | null;
  maxBudgetSatang: number | null;
  latestPickupTime: string | null; // HH:mm
  requestedPickupTimeStart?: string | null;
  requestedPickupTimeEnd?: string | null;
  preferredSpicyLevel: 'non_spicy' | 'mild' | 'any';
  supportedPreferences?: string[];
  otherConstraints?: string[];
  keywords: string[];
}

export interface StudentAssistantMatch {
  offerId: string;
  slotId: string;
  menuName: string;
  stallName: string;
  priceSatang: number;
  slotLabel: string;
  availableQty: number;
  spicyLevel: SpicyLevelTag;
  dietaryNotice: string;
  reason: string;
  satisfiedConditions?: string[];
  matchKind?: 'exact' | 'alternative';
}

export interface FullOfferWaitlistHint {
  offerId: string;
  slotId: string;
  menuName: string;
  stallName: string;
  slotLabel: string;
}

export interface StudentAssistantResponse {
  assistantReply: string;
  parsedConstraints: StudentConstraintParse;
  matches: StudentAssistantMatch[];
  alternativeMatches?: StudentAssistantMatch[];
  matchOutcome: MatchOutcome;
  mismatchReasons: MismatchReason[];
  primaryMismatchReason: MismatchReason | null;
  isExactMatch: boolean;
  requestedMenuDisplay: string | null;
  waitlistHint?: FullOfferWaitlistHint | null;
  attributedStallId?: string | null;
  intentEventId?: string | null;
  analyticsRecorded?: boolean;
  explicitInterestStatus?: ExplicitInterestStatus;
  noMatchAlternativeHint: string | null;
  modelUsed: string;
  source?: 'gemini' | 'deterministic_fallback';
}

export interface DemandIntentEvent {
  eventId: string;
  requestId: string;
  timestamp: string;
  serviceDate: string;
  normalizedMenu: string | null;
  requestedCategory: string | null;
  maxBudgetSatang: number | null;
  requestedPickupTime: string | null;
  nonSensitivePreferences: string[];
  matchOutcome: MatchOutcome;
  mismatchReasons: MismatchReason[];
  primaryMismatchReason: MismatchReason | null;
  matchedOfferIds: string[];
  explicitInterestStatus: ExplicitInterestStatus;
  attributedStallId: string | null;
  isSeededDemo: boolean;
  datasetMode: V6DatasetMode;
}

export interface BudgetBucketSummary {
  bucketKey: string;
  labelTh: string;
  count: number;
  pct: number;
}

export interface PickupWindowDemandSummary {
  windowKey: string;
  labelTh: string;
  count: number;
  pct: number;
}

export interface UnavailableMenuDemandSummary {
  menuKey: string;
  menuName: string;
  unmetSearchCount: number;
  explicitInterestCount: number;
  seededCount: number;
  liveCount: number;
  scope: 'campus_level' | 'store_specific';
  attributedStallId: string | null;
  primaryReason: MismatchReason;
  budgetBuckets: BudgetBucketSummary[];
  statedBudgetCount: number;
  unknownBudgetCount: number;
  pickupWindows: PickupWindowDemandSummary[];
  unknownPickupCount: number;
}

export interface MismatchReasonBreakdownItem {
  reason: MismatchReason;
  labelTh: string;
  count: number;
  pct: number;
}

export interface VendorDemandDiscoverySummary {
  stallId: string;
  stallName: string;
  serviceDate: string;
  datasetMode: V6DatasetMode;
  totalProcessedSearches: number;
  exactMatchCount: number;
  unmetSearchCount: number;
  unmetIntentRatePct: number;
  explicitInterestCount: number;
  waitlistConvertedCount: number;
  seededDemoEventCount: number;
  liveEventCount: number;
  campusLevelUnmetCount: number;
  storeSpecificUnmetCount: number;
  topUnavailableMenus: UnavailableMenuDemandSummary[];
  reasonBreakdown: MismatchReasonBreakdownItem[];
  overallBudgetDistribution: BudgetBucketSummary[];
  overallUnknownBudgetCount: number;
  overallPickupDistribution: PickupWindowDemandSummary[];
  overallUnknownPickupCount: number;
}

export interface BusinessOpportunityFactSheet {
  stallId: string;
  stallName: string;
  serviceDate: string;
  menuKey: string;
  menuName: string;
  scope: 'campus_level' | 'store_specific';
  unmetSearchCount: number;
  explicitInterestCount: number;
  statedBudgetCount: number;
  dominantBudgetRangeLabel: string | null;
  dominantBudgetCount: number;
  dominantPickupWindowLabel: string | null;
  dominantPickupCount: number;
  primaryMismatchReason: MismatchReason;
  isInStallCatalog: boolean;
  seededCount: number;
  liveCount: number;
  ruleExplanation: string;
  observationScopeNote: string;
}

export interface BusinessOpportunityResponse {
  facts: BusinessOpportunityFactSheet;
  insightText: string;
  source: 'gemini' | 'gemini_cached' | 'rule_based_fallback';
  modelUsed: string;
  cached?: boolean;
  validationNote?: string;
  requestId?: string;
  errorCategory?: string;
  shortReason?: string;
}

export interface BusinessInsightFactSheet {
  stallId: string;
  stallName: string;
  serviceDate: string;
  offerId: string;
  slotId: string;
  menuName: string;
  slotLabel: string;
  publishedQuota: number;
  confirmedOrAllocatedUnits: number;
  collectedUnits: number;
  cancelledUnits: number;
  activeUniqueInterestedUsers: number;
  isSlotFull: boolean;
  isSlotWindowExpired: boolean;
  recommendedTrialIncrease: number;
  proposedTrialQuota: number;
  ruleExplanation: string;
  observationScopeNote: string;
}

export interface BusinessInsightResponse {
  facts: BusinessInsightFactSheet;
  insightText: string;
  conditionalActionNotice: string;
  source: 'gemini' | 'gemini_cached' | 'rule_based_fallback';
  modelUsed: string;
  cached?: boolean;
  validationNote?: string;
  requestId?: string;
  errorCategory?: string;
  shortReason?: string;
}
