import {
  ApprovedPlanRecord,
  CloseDayRecord,
  DatasetMode,
  ForecastRunResult,
  PickupSlot,
  PlanExplanation,
  PlanningRecommendation,
  ReservationStatus,
  SlotReservation,
  StockSnapshot,
} from '../domain/types';
import { DEFAULT_CUTOFF_TIME, DEFAULT_DEMO_SERVICE_DATE } from '../domain/date';
import {
  buildAiHeaders,
  createClientRequestId,
  safeParseApiResponse,
} from './aiRequestHelper';

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  return safeParseApiResponse<T>(response, `Request failed (${response.status})`);
}

export async function fetchPickupSlots(
  stallId: string = 'stall_1',
  serviceDate: string = DEFAULT_DEMO_SERVICE_DATE
): Promise<{ stallId: string; serviceDate: string; datasetMode: DatasetMode; slots: PickupSlot[] }> {
  const params = new URLSearchParams({ stallId, serviceDate });
  const res = await fetch(`/api/planning/slots?${params.toString()}`);
  return parseJsonOrThrow(res);
}

export async function fetchDemoMenus(
  stallId?: string
): Promise<{ menus: StockSnapshot[] }> {
  const params = stallId ? `?${new URLSearchParams({ stallId }).toString()}` : '';
  const res = await fetch(`/api/planning/menus${params}`);
  return parseJsonOrThrow(res);
}

export async function fetchPlanningRecommendation(params: {
  stallId: string;
  serviceDate?: string;
  cutoffTime?: string;
  datasetMode?: DatasetMode;
}): Promise<PlanningRecommendation> {
  const res = await fetch('/api/planning/recommend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      stallId: params.stallId,
      serviceDate: params.serviceDate || DEFAULT_DEMO_SERVICE_DATE,
      cutoffTime: params.cutoffTime || DEFAULT_CUTOFF_TIME,
      datasetMode: params.datasetMode || 'synthetic_demo',
    }),
  });
  return parseJsonOrThrow<PlanningRecommendation>(res);
}

export async function fetchDeterministicForecast(params: {
  stallId: string;
  serviceDate?: string;
  cutoffTime?: string;
  datasetMode?: DatasetMode;
}): Promise<ForecastRunResult> {
  const res = await fetch('/api/planning/forecast', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      stallId: params.stallId,
      serviceDate: params.serviceDate || DEFAULT_DEMO_SERVICE_DATE,
      cutoffTime: params.cutoffTime || DEFAULT_CUTOFF_TIME,
      datasetMode: params.datasetMode || 'synthetic_demo',
    }),
  });
  return parseJsonOrThrow<ForecastRunResult>(res);
}

export async function fetchPlanExplanation(
  params: {
    stallId: string;
    serviceDate?: string;
    cutoffTime?: string;
    vendorNote?: string;
    language?: string;
    clientRequestId?: string;
  },
  options?: { signal?: AbortSignal }
): Promise<{ explanation: PlanExplanation; recommendation: PlanningRecommendation }> {
  const reqId = params.clientRequestId || createClientRequestId('explain');
  const res = await fetch('/api/planning/explain', {
    method: 'POST',
    headers: buildAiHeaders(reqId),
    body: JSON.stringify({
      stallId: params.stallId,
      serviceDate: params.serviceDate || DEFAULT_DEMO_SERVICE_DATE,
      cutoffTime: params.cutoffTime || DEFAULT_CUTOFF_TIME,
      vendorNote: params.vendorNote,
      language: params.language || 'th',
      clientRequestId: reqId,
    }),
    signal: options?.signal,
  });
  return parseJsonOrThrow(res);
}

export async function approveVendorPlan(params: {
  stallId: string;
  serviceDate?: string;
  forecastRunId: string;
  menuOverrides?: Record<string, number>;
  approvedBy?: string;
  notes?: string;
}): Promise<{ approvedPlan: ApprovedPlanRecord }> {
  const res = await fetch('/api/planning/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      stallId: params.stallId,
      serviceDate: params.serviceDate || DEFAULT_DEMO_SERVICE_DATE,
      forecastRunId: params.forecastRunId,
      menuOverrides: params.menuOverrides,
      approvedBy: params.approvedBy || 'vendor_demo',
      notes: params.notes,
    }),
  });
  return parseJsonOrThrow(res);
}

export async function updateSlotCapacity(params: {
  stallId: string;
  serviceDate?: string;
  slotId: string;
  capacity: number;
  walkInReserve: number;
  buffer: number;
}): Promise<{ slot: PickupSlot; warning: string | null }> {
  const res = await fetch('/api/planning/capacity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      stallId: params.stallId,
      serviceDate: params.serviceDate || DEFAULT_DEMO_SERVICE_DATE,
      slotId: params.slotId,
      capacity: params.capacity,
      walkInReserve: params.walkInReserve,
      buffer: params.buffer,
    }),
  });
  return parseJsonOrThrow(res);
}

export async function fetchSlotReservations(params?: {
  stallId?: string;
  serviceDate?: string;
  datasetMode?: DatasetMode;
}): Promise<{ reservations: SlotReservation[] }> {
  const query = new URLSearchParams();
  if (params?.stallId) query.set('stallId', params.stallId);
  if (params?.serviceDate) query.set('serviceDate', params.serviceDate);
  if (params?.datasetMode) query.set('datasetMode', params.datasetMode);
  const qs = query.toString();
  const res = await fetch(`/api/reservations${qs ? `?${qs}` : ''}`);
  return parseJsonOrThrow(res);
}

export async function createSlotReservation(params: {
  ownerUid: string;
  stallId: string;
  serviceDate?: string;
  slotId: string;
  items: Array<{ menuId: string; quantity: number; notes?: string }>;
  idempotencyKey: string;
  confirmedAt?: string;
  note?: string;
}): Promise<{ reservation: SlotReservation; slot: PickupSlot; idempotentReplay: boolean }> {
  const res = await fetch('/api/reservations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ownerUid: params.ownerUid,
      stallId: params.stallId,
      serviceDate: params.serviceDate || DEFAULT_DEMO_SERVICE_DATE,
      slotId: params.slotId,
      items: params.items,
      idempotencyKey: params.idempotencyKey,
      confirmedAt: params.confirmedAt,
      note: params.note,
    }),
  });
  return parseJsonOrThrow(res);
}

export async function cancelSlotReservation(
  reservationId: string
): Promise<{ reservation: SlotReservation; slot: PickupSlot }> {
  const res = await fetch(`/api/reservations/${encodeURIComponent(reservationId)}/cancel`, {
    method: 'POST',
  });
  return parseJsonOrThrow(res);
}

export async function updateSlotReservationStatus(
  reservationId: string,
  status: ReservationStatus
): Promise<{ reservation: SlotReservation }> {
  const res = await fetch(`/api/reservations/${encodeURIComponent(reservationId)}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return parseJsonOrThrow(res);
}

export async function fetchCloseDayRecord(
  stallId: string,
  serviceDate: string = DEFAULT_DEMO_SERVICE_DATE
): Promise<{ record: CloseDayRecord | null }> {
  const params = new URLSearchParams({ stallId, serviceDate });
  const res = await fetch(`/api/observations/close-day?${params.toString()}`);
  return parseJsonOrThrow(res);
}

export async function submitCloseDayRecord(input: {
  stallId: string;
  serviceDate?: string;
  actualPreorderFulfilled: number;
  actualWalkInServed: number;
  wastePortions: number;
  stockoutOccurred: boolean;
  unmetRequests: number;
  avoidableCostPerPortion: number;
  notes?: string;
  datasetMode?: DatasetMode;
}): Promise<{ record: CloseDayRecord }> {
  const res = await fetch('/api/observations/close-day', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...input,
      serviceDate: input.serviceDate || DEFAULT_DEMO_SERVICE_DATE,
    }),
  });
  return parseJsonOrThrow(res);
}

export async function resetDemoScenarioApi(): Promise<{
  ok: boolean;
  serviceDate: string;
  slots: PickupSlot[];
  reservations: SlotReservation[];
}> {
  const res = await fetch('/api/demo/reset', { method: 'POST' });
  return parseJsonOrThrow(res);
}
