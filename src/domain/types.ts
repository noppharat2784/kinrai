export type DatasetMode = 'synthetic_demo' | 'live_pilot';

export type ChannelType = 'preorder' | 'walk_in';

export type ReservationStatus =
  | 'confirmed'
  | 'cooking'
  | 'ready'
  | 'fulfilled'
  | 'cancelled'
  | 'expired';

export type ForecastMethod = 'historical_baseline' | 'insufficient_data';

export type UncertaintyStatus = 'not_calibrated';

export type ServiceContextCode =
  | 'normal_class'
  | 'exam_week'
  | 'rain_forecast'
  | 'friday_early'
  | 'campus_event';

export interface SlotMenuLine {
  menuId: string;
  menuName: string;
  unitPrice: number;
  quantity: number;
  workloadUnits: number;
  notes?: string;
}

export interface SlotReservation {
  reservationId: string;
  ownerUid: string;
  stallId: string;
  stallName: string;
  serviceDate: string; // YYYY-MM-DD in Asia/Bangkok
  slotId: string;
  slotLabel: string;
  items: SlotMenuLine[];
  totalPortions: number;
  totalWorkload: number;
  totalAmount: number;
  status: ReservationStatus;
  confirmedAt: string; // ISO-8601 with +07:00 or Z
  createdAt: string;
  updatedAt: string;
  idempotencyKey: string;
  datasetMode: DatasetMode;
  channel: ChannelType;
  queueNumber: string;
  isDemoPayment: true;
  note?: string;
}

export interface PickupSlot {
  slotId: string;
  stallId: string;
  serviceDate: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  label: string; // e.g. "12:00 - 12:10"
  capacity: number; // total safe portions/workload in this 10-min interval
  walkInReserve: number;
  buffer: number;
  reservedWorkload: number;
  preorderLimit: number;
  available: number;
  isOverflow: boolean;
  overflowAmount: number;
  version: number;
}

export interface HistoricalObservation {
  id: string;
  stallId: string;
  menuId: string;
  menuName: string;
  serviceDate: string;
  weekday: number; // 0 = Sun ... 6 = Sat
  cutoffTime: string; // HH:mm e.g. "09:00"
  shopOpen: boolean;
  confirmedAtCutoff: number;
  postCutoffPreorders: number;
  walkInFulfilled: number;
  totalObservedDemand: number;
  wastePortions: number;
  stockoutFlag: boolean;
  unmetRequests: number;
  datasetMode: DatasetMode;
}

export interface DemandSignalVote {
  signalId: string;
  stallId: string;
  menuId: string;
  menuName: string;
  serviceDate: string;
  signalType: 'vote';
  votesCount: number;
  datasetMode: DatasetMode;
}

export interface StockSnapshot {
  menuId: string;
  menuName: string;
  stallId: string;
  price: number;
  openingStock: number;
  workloadUnits: number;
}

export interface MenuForecastBreakdown {
  menuId: string;
  menuName: string;
  confirmedPortions: number;
  predictedRemainingPortions: number;
  estimatedTotalPortions: number;
  openingStock: number;
  recommendedPrepQty: number;
  shortfallVsStock: number;
  excessVsEstimated: number;
  statusFlag: 'balanced' | 'stock_shortfall' | 'surplus_risk';
}

export interface ForecastRunResult {
  runId: string;
  datasetMode: DatasetMode;
  stallId: string;
  stallName: string;
  serviceDate: string;
  cutoff: string;
  cutoffTime: string;
  method: ForecastMethod;
  modelVersion: string;
  confirmedPortions: number;
  predictedRemainingPortions: number;
  estimatedTotalPortions: number;
  uncertaintyStatus: UncertaintyStatus;
  historyDaysUsed: number;
  warnings: string[];
  menuBreakdown: MenuForecastBreakdown[];
  generatedAt: string;
}

export interface PlanningRecommendation {
  forecastRun: ForecastRunResult;
  slots: PickupSlot[];
  totalSlotCapacity: number;
  totalWalkInReserve: number;
  totalBuffer: number;
  totalPreorderLimit: number;
  totalReservedWorkload: number;
  totalRemainingPreorderCapacity: number;
  overflowSlotIds: string[];
  capacityWarnings: string[];
  approvedPlan?: ApprovedPlanRecord | null;
}

export interface ApprovedPlanRecord {
  planId: string;
  forecastRunId: string;
  stallId: string;
  serviceDate: string;
  menuOverrides: Record<string, number>;
  approvedBy: string;
  approvedAt: string;
  notes?: string;
}

export interface PlanExplanation {
  summary: string;
  keyDrivers: string[];
  capacityTradeoff: string;
  actionChecklist: string[];
  detectedContext: ServiceContextCode;
  source: 'gemini' | 'deterministic_fallback';
  modelUsed: string;
  fallbackReason?: string;
  requestId?: string;
  errorCategory?: string;
  generatedAt: string;
}

export interface CloseDayRecord {
  id: string;
  stallId: string;
  serviceDate: string;
  actualPreorderFulfilled: number;
  actualWalkInServed: number;
  wastePortions: number;
  stockoutOccurred: boolean;
  unmetRequests: number;
  avoidableCostPerPortion: number;
  notes: string;
  datasetMode: DatasetMode;
  recordedAt: string;
}
