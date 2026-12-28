import {
  BusinessInsightResponse,
  BusinessOpportunityResponse,
  DemandIntentEvent,
  DemandInterest,
  EnrichedOfferWithSlots,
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
  VendorDraftAssistantResponse,
  VendorNotificationEvent,
} from '../domain/v6Types';

import {
  buildAiHeaders,
  createClientRequestId,
  safeParseApiResponse,
} from './aiRequestHelper';

export interface V6StallInfo {
  stallId: string;
  stallName: string;
  ownerUid: string;
  description: string;
}

export interface V6CatalogMenuInfo {
  menuItemId: string;
  stallId: string;
  stallName: string;
  menuName: string;
  defaultPriceSatang: number;
  description: string;
}

export interface V6MetaResponse {
  activeScenarioId: V6DemoScenarioId;
  activeDemoServiceDate: string;
  stalls: V6StallInfo[];
  catalog: V6CatalogMenuInfo[];
}

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  return safeParseApiResponse<T>(
    response,
    `เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ (${response.status})`
  );
}

export async function fetchV6Meta(): Promise<V6MetaResponse> {
  const res = await fetch('/api/v6/meta');
  return parseJsonOrThrow<V6MetaResponse>(res);
}

export async function fetchV6StudentOffers(params?: {
  serviceDate?: string;
  stallId?: string;
  userId?: string;
  datasetMode?: V6DatasetMode;
}): Promise<{
  serviceDate: string;
  datasetMode: V6DatasetMode;
  activeScenarioId: V6DemoScenarioId;
  offers: EnrichedOfferWithSlots[];
}> {
  const query = new URLSearchParams();
  if (params?.serviceDate) query.set('serviceDate', params.serviceDate);
  if (params?.stallId) query.set('stallId', params.stallId);
  if (params?.userId) query.set('userId', params.userId);
  if (params?.datasetMode) query.set('datasetMode', params.datasetMode);
  const qs = query.toString();
  const res = await fetch(`/api/v6/offers${qs ? `?${qs}` : ''}`);
  return parseJsonOrThrow(res);
}

export async function fetchV6VendorSummary(params: {
  stallId: string;
  serviceDate?: string;
  datasetMode?: V6DatasetMode;
}): Promise<{
  activeScenarioId: V6DemoScenarioId;
  summary: VendorDashboardSummary;
}> {
  const query = new URLSearchParams({ stallId: params.stallId });
  if (params.serviceDate) query.set('serviceDate', params.serviceDate);
  if (params.datasetMode) query.set('datasetMode', params.datasetMode);
  const res = await fetch(`/api/v6/vendor/summary?${query.toString()}`);
  return parseJsonOrThrow(res);
}

export async function publishV6OfferAndSlot(input: {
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
  datasetMode?: V6DatasetMode;
}): Promise<{ offer: ReservationOffer; slot: V6PickupSlot }> {
  const res = await fetch('/api/v6/vendor/offers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function updateV6SlotQuotaStatus(input: {
  slotId: string;
  stallId: string;
  quota?: number;
  status?: SlotStatus;
}): Promise<{ slot: V6PickupSlot; notifiedWaitlistCount: number }> {
  const res = await fetch(`/api/v6/vendor/slots/${encodeURIComponent(input.slotId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      stallId: input.stallId,
      quota: input.quota,
      status: input.status,
    }),
  });
  return parseJsonOrThrow(res);
}

export async function updateV6OfferStatusApi(input: {
  offerId: string;
  stallId: string;
  status: OfferStatus;
}): Promise<{ offer: ReservationOffer }> {
  const res = await fetch(`/api/v6/vendor/offers/${encodeURIComponent(input.offerId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stallId: input.stallId, status: input.status }),
  });
  return parseJsonOrThrow(res);
}

export async function fetchV6UserReservations(params: {
  userId: string;
  datasetMode?: V6DatasetMode;
}): Promise<{ reservations: V6Reservation[] }> {
  const query = new URLSearchParams({ userId: params.userId });
  if (params.datasetMode) query.set('datasetMode', params.datasetMode);
  const res = await fetch(`/api/v6/reservations?${query.toString()}`);
  return parseJsonOrThrow(res);
}

export async function createV6Reservation(input: {
  userId: string;
  offerId: string;
  slotId: string;
  quantity: number;
  clientRequestId: string;
  note?: string;
  datasetMode?: V6DatasetMode;
}): Promise<{
  reservation: V6Reservation;
  slot: V6PickupSlot;
  offer: ReservationOffer;
  idempotentReplay: boolean;
}> {
  const res = await fetch('/api/v6/reservations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function cancelV6Reservation(input: {
  reservationId: string;
  actorUserId: string;
}): Promise<{ reservation: V6Reservation; slot: V6PickupSlot }> {
  const res = await fetch(
    `/api/v6/reservations/${encodeURIComponent(input.reservationId)}/cancel`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorUserId: input.actorUserId, actorRole: 'student' }),
    }
  );
  return parseJsonOrThrow(res);
}

export async function updateV6ReservationStatusApi(input: {
  reservationId: string;
  stallId: string;
  status: V6ReservationStatus;
}): Promise<{ reservation: V6Reservation }> {
  const res = await fetch(
    `/api/v6/vendor/reservations/${encodeURIComponent(input.reservationId)}/status`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stallId: input.stallId, status: input.status }),
    }
  );
  return parseJsonOrThrow(res);
}

export async function toggleV6Waitlist(input: {
  userId: string;
  slotId: string;
  action: 'opt_in' | 'withdraw';
  datasetMode?: V6DatasetMode;
}): Promise<{
  interest: DemandInterest;
  created: boolean;
  activeInterestedUsers: number;
}> {
  const res = await fetch('/api/v6/waitlist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function fetchV6Notifications(
  userId: string
): Promise<{ notifications: VendorNotificationEvent[] }> {
  const res = await fetch(`/api/v6/notifications?userId=${encodeURIComponent(userId)}`);
  return parseJsonOrThrow(res);
}

export async function resetV6DemoScenario(
  scenarioId: V6DemoScenarioId,
  serviceDate?: string
): Promise<{ ok: boolean; scenarioId: V6DemoScenarioId; serviceDate: string }> {
  const res = await fetch('/api/v6/demo/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenarioId, serviceDate }),
  });
  return parseJsonOrThrow(res);
}

export async function requestVendorAiDraft(
  input: {
    instruction: string;
    stallId: string;
    clientRequestId?: string;
  },
  options?: { signal?: AbortSignal }
): Promise<VendorDraftAssistantResponse> {
  const reqId = input.clientRequestId || createClientRequestId('vdraft');
  const res = await fetch('/api/ai/reservation-draft', {
    method: 'POST',
    headers: buildAiHeaders(reqId),
    body: JSON.stringify({ ...input, clientRequestId: reqId }),
    signal: options?.signal,
  });
  return parseJsonOrThrow(res);
}

export async function requestStudentAiAssistant(
  input: {
    query: string;
    serviceDate?: string;
    datasetMode?: V6DatasetMode;
    language?: string;
    clientRequestId?: string;
    allowDemandAnalytics?: boolean;
  },
  options?: { signal?: AbortSignal }
): Promise<StudentAssistantResponse> {
  const reqId = input.clientRequestId || createClientRequestId('search');
  const res = await fetch('/api/ai/student-assistant', {
    method: 'POST',
    headers: buildAiHeaders(reqId),
    body: JSON.stringify({ ...input, clientRequestId: reqId }),
    signal: options?.signal,
  });
  return parseJsonOrThrow(res);
}

export async function expressV6IntentInterest(input: {
  eventId?: string | null;
  requestId?: string;
  serviceDate?: string;
  datasetMode?: V6DatasetMode;
  normalizedMenu?: string | null;
  maxBudgetSatang?: number | null;
  requestedPickupTime?: string | null;
  primaryMismatchReason?: DemandIntentEvent['primaryMismatchReason'];
  attributedStallId?: string | null;
}): Promise<{ event: DemandIntentEvent; alreadyExpressed: boolean }> {
  const res = await fetch('/api/v6/intent-interest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res);
}

export async function fetchV6DemandDiscovery(params: {
  stallId: string;
  serviceDate?: string;
  filterServiceDate?: string | 'all';
  datasetMode?: V6DatasetMode;
}): Promise<{
  activeScenarioId: V6DemoScenarioId;
  summary: VendorDemandDiscoverySummary;
}> {
  const query = new URLSearchParams({ stallId: params.stallId });
  if (params.serviceDate) query.set('serviceDate', params.serviceDate);
  if (params.filterServiceDate) query.set('filterServiceDate', params.filterServiceDate);
  if (params.datasetMode) query.set('datasetMode', params.datasetMode);
  const res = await fetch(`/api/v6/vendor/demand-discovery?${query.toString()}`);
  return parseJsonOrThrow(res);
}

export async function requestBusinessInsight(
  input: {
    stallId: string;
    slotId: string;
    vendorMaxTrialIncrease?: number;
    clientRequestId?: string;
  },
  options?: { signal?: AbortSignal }
): Promise<BusinessInsightResponse> {
  const reqId = input.clientRequestId || createClientRequestId('insight');
  const res = await fetch('/api/ai/business-insight', {
    method: 'POST',
    headers: buildAiHeaders(reqId),
    body: JSON.stringify({ ...input, clientRequestId: reqId }),
    signal: options?.signal,
  });
  return parseJsonOrThrow(res);
}

export async function requestBusinessOpportunity(
  input: {
    stallId: string;
    menuKey: string;
    serviceDate?: string;
    filterServiceDate?: string | 'all';
    datasetMode?: V6DatasetMode;
    clientRequestId?: string;
  },
  options?: { signal?: AbortSignal }
): Promise<BusinessOpportunityResponse> {
  const reqId = input.clientRequestId || createClientRequestId('opp');
  const res = await fetch('/api/ai/business-opportunity', {
    method: 'POST',
    headers: buildAiHeaders(reqId),
    body: JSON.stringify({ ...input, clientRequestId: reqId }),
    signal: options?.signal,
  });
  return parseJsonOrThrow(res);
}
