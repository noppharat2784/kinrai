import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Calendar,
  Check,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  RotateCcw,
  Sliders,
  TrendingUp,
  ChefHat,
  CheckCircle2,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import {
  CloseDayRecord,
  DatasetMode,
  PickupSlot,
  PlanExplanation,
  PlanningRecommendation,
  ReservationStatus,
  SlotReservation,
} from '../domain/types';
import {
  DEFAULT_CUTOFF_TIME,
  DEFAULT_DEMO_SERVICE_DATE,
  formatThaiServiceDate,
  getBangkokServiceDate,
} from '../domain/date';
import {
  computeMae,
  computeScenarioEconomics,
  computeWape,
  summarizeTodayFulfilledSales,
} from '../domain/metrics';
import {
  approveVendorPlan,
  fetchCloseDayRecord,
  fetchPlanExplanation,
  fetchPlanningRecommendation,
  fetchSlotReservations,
  resetDemoScenarioApi,
  submitCloseDayRecord,
  updateSlotCapacity,
  updateSlotReservationStatus,
} from '../utils/planningClient';
import {
  createClientRequestId,
  formatAiRecoveryErrorMessage,
  isAbortError,
} from '../utils/aiRequestHelper';

export type VendorPlanningSection = 'today' | 'plan' | 'capacity' | 'insights';

interface VendorPlanningPanelProps {
  section: VendorPlanningSection;
  stallId: string;
  stallName: string;
  serviceDate?: string;
  language?: string;
  onDemoStateChanged?: () => void;
}

export default function VendorPlanningPanel({
  section,
  stallId,
  stallName,
  serviceDate = DEFAULT_DEMO_SERVICE_DATE,
  language = 'th',
  onDemoStateChanged,
}: VendorPlanningPanelProps) {
  const [cutoffTime, setCutoffTime] = useState<string>(DEFAULT_CUTOFF_TIME);
  const [datasetMode, setDatasetMode] = useState<DatasetMode>('synthetic_demo');

  const [recommendation, setRecommendation] = useState<PlanningRecommendation | null>(null);
  const [reservations, setReservations] = useState<SlotReservation[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // V02 Plan overrides & Gemini Explanation
  const [menuOverrides, setMenuOverrides] = useState<Record<string, number>>({});
  const [planNotes, setPlanNotes] = useState<string>('');
  const [isApproving, setIsApproving] = useState<boolean>(false);

  const [vendorContextNote, setVendorContextNote] = useState<string>('วันเรียนปกติ');
  const [explanation, setExplanation] = useState<PlanExplanation | null>(null);
  const [isExplaining, setIsExplaining] = useState<boolean>(false);
  const explainAbortRef = useRef<AbortController | null>(null);
  const latestExplainSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      explainAbortRef.current?.abort();
    };
  }, []);

  // V01 Queue filter & updating ID
  const [queueStatusFilter, setQueueStatusFilter] = useState<'all' | ReservationStatus>('all');
  const [updatingResId, setUpdatingResId] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState<boolean>(false);

  // V03 Slot capacity draft edits
  const [slotDrafts, setSlotDrafts] = useState<
    Record<string, { capacity: number; walkInReserve: number; buffer: number }>
  >({});
  const [savingSlotId, setSavingSlotId] = useState<string | null>(null);
  const [capacityWarning, setCapacityWarning] = useState<string | null>(null);

  // V04 Close-day state
  const [closeDayRecord, setCloseDayRecord] = useState<CloseDayRecord | null>(null);
  const [closeForm, setCloseForm] = useState({
    actualPreorderFulfilled: 34,
    actualWalkInServed: 54,
    wastePortions: 3,
    stockoutOccurred: false,
    unmetRequests: 1,
    avoidableCostPerPortion: 28,
    notes: '',
  });
  const [isSavingCloseDay, setIsSavingCloseDay] = useState<boolean>(false);

  // V05 Scenario Economics inputs (explicitly SCENARIO_ONLY)
  const [scenarioInput, setScenarioInput] = useState({
    avoidedWastePortionsPerDay: 5,
    avoidableCostPerPortion: 28,
    serviceDaysPerMonth: 22,
    subscriptionFeePerMonth: 499,
  });

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [rec, resData, closeRes] = await Promise.all([
        fetchPlanningRecommendation({
          stallId,
          serviceDate,
          cutoffTime,
          datasetMode,
        }),
        fetchSlotReservations({
          stallId,
          serviceDate,
          datasetMode,
        }),
        fetchCloseDayRecord(stallId, serviceDate),
      ]);

      setRecommendation(rec);
      setReservations(resData.reservations);
      setCloseDayRecord(closeRes.record);

      const nextOverrides: Record<string, number> = {};
      rec.forecastRun.menuBreakdown.forEach((m) => {
        nextOverrides[m.menuId] =
          rec.approvedPlan?.menuOverrides?.[m.menuId] ?? m.recommendedPrepQty;
      });
      setMenuOverrides(nextOverrides);

      const nextDrafts: Record<
        string,
        { capacity: number; walkInReserve: number; buffer: number }
      > = {};
      rec.slots.forEach((slot) => {
        nextDrafts[slot.slotId] = {
          capacity: slot.capacity,
          walkInReserve: slot.walkInReserve,
          buffer: slot.buffer,
        };
      });
      setSlotDrafts(nextDrafts);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลแผนร้านค้าได้');
    } finally {
      setIsLoading(false);
    }
  }, [stallId, serviceDate, cutoffTime, datasetMode]);

  useEffect(() => {
    latestExplainSeqRef.current += 1;
    explainAbortRef.current?.abort();
    explainAbortRef.current = null;
    setIsExplaining(false);
    void loadData();
    setExplanation(null);
    setCapacityWarning(null);
  }, [loadData]);

  const handleExplainPlan = async (overrideNote?: string) => {
    const noteToUse = overrideNote !== undefined ? overrideNote : vendorContextNote;
    if (overrideNote !== undefined) setVendorContextNote(overrideNote);

    explainAbortRef.current?.abort();
    const controller = new AbortController();
    explainAbortRef.current = controller;
    const reqSeq = ++latestExplainSeqRef.current;

    setIsExplaining(true);
    setErrorMsg(null);
    try {
      const res = await fetchPlanExplanation(
        {
          stallId,
          serviceDate,
          cutoffTime,
          vendorNote: noteToUse,
          language,
          clientRequestId: createClientRequestId('explain'),
        },
        { signal: controller.signal }
      );
      if (reqSeq !== latestExplainSeqRef.current) return;
      setExplanation(res.explanation);
      setRecommendation(res.recommendation);
    } catch (err) {
      if (reqSeq !== latestExplainSeqRef.current || isAbortError(err)) return;
      setErrorMsg(formatAiRecoveryErrorMessage(err, 'ไม่สามารถสรุปคำอธิบายได้'));
    } finally {
      if (explainAbortRef.current === controller) {
        explainAbortRef.current = null;
      }
      if (reqSeq === latestExplainSeqRef.current) {
        setIsExplaining(false);
      }
    }
  };

  const handleApprovePlan = async () => {
    if (!recommendation) return;
    setIsApproving(true);
    setErrorMsg(null);
    try {
      const { approvedPlan } = await approveVendorPlan({
        stallId,
        serviceDate,
        forecastRunId: recommendation.forecastRun.runId,
        menuOverrides,
        approvedBy: 'vendor_demo',
        notes: planNotes,
      });
      setRecommendation((prev) => (prev ? { ...prev, approvedPlan } : prev));
      setFeedbackMsg(`อนุมัติแผนเตรียมอาหารเรียบร้อยแล้ว (${approvedPlan.planId})`);
      if (onDemoStateChanged) onDemoStateChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถอนุมัติแผนได้');
    } finally {
      setIsApproving(false);
    }
  };

  const handleSaveSlotCapacity = async (slot: PickupSlot) => {
    const draft = slotDrafts[slot.slotId];
    if (!draft) return;

    setSavingSlotId(slot.slotId);
    setErrorMsg(null);
    setCapacityWarning(null);
    try {
      const result = await updateSlotCapacity({
        stallId,
        serviceDate,
        slotId: slot.slotId,
        capacity: draft.capacity,
        walkInReserve: draft.walkInReserve,
        buffer: draft.buffer,
      });
      if (result.warning) {
        setCapacityWarning(result.warning);
      } else {
        setFeedbackMsg(`อัปเดตกำลังผลิตรอบ ${result.slot.label} แล้ว (เปิดรับจอง ${result.slot.preorderLimit} จาน)`);
      }
      await loadData();
      if (onDemoStateChanged) onDemoStateChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถอัปเดตโควตาช่วงเวลาได้');
    } finally {
      setSavingSlotId(null);
    }
  };

  const handleAdvanceReservationStatus = async (
    reservationId: string,
    nextStatus: ReservationStatus
  ) => {
    setUpdatingResId(reservationId);
    setErrorMsg(null);
    try {
      await updateSlotReservationStatus(reservationId, nextStatus);
      await loadData();
      if (onDemoStateChanged) onDemoStateChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะคิวได้');
    } finally {
      setUpdatingResId(null);
    }
  };

  const handleResetDemo = async () => {
    setIsResetting(true);
    setErrorMsg(null);
    setCapacityWarning(null);
    setExplanation(null);
    try {
      await resetDemoScenarioApi();
      await loadData();
      setFeedbackMsg('รีเซ็ตข้อมูลจำลอง National Final กลับสู่ค่าตั้งต้นแล้ว (C=35, R=57, D=92)');
      if (onDemoStateChanged) onDemoStateChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถรีเซ็ตข้อมูลจำลองได้');
    } finally {
      setIsResetting(false);
    }
  };

  const handleSubmitCloseDay = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingCloseDay(true);
    setErrorMsg(null);
    try {
      const { record } = await submitCloseDayRecord({
        stallId,
        serviceDate,
        ...closeForm,
        datasetMode,
      });
      setCloseDayRecord(record);
      setFeedbackMsg(`บันทึกข้อมูลปิดยอดวัน ${formatThaiServiceDate(serviceDate)} เรียบร้อยแล้ว`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลปิดยอดวันได้');
    } finally {
      setIsSavingCloseDay(false);
    }
  };

  const forecast = recommendation?.forecastRun;
  const slots = recommendation?.slots || [];
  const todayStr = getBangkokServiceDate();
  const todayFulfilled = summarizeTodayFulfilledSales(reservations, todayStr, datasetMode);
  const serviceDateFulfilled = summarizeTodayFulfilledSales(reservations, serviceDate, datasetMode);

  const scenarioEco = computeScenarioEconomics({
    avoidedWastePortionsPerDay: scenarioInput.avoidedWastePortionsPerDay,
    avoidableCostPerPortion: scenarioInput.avoidableCostPerPortion,
    serviceDaysPerMonth: scenarioInput.serviceDaysPerMonth,
    subscriptionFeePerMonth: scenarioInput.subscriptionFeePerMonth,
  });

  const observedActualTotal = closeDayRecord
    ? closeDayRecord.actualPreorderFulfilled + closeDayRecord.actualWalkInServed
    : null;
  const sessionMae =
    observedActualTotal !== null && forecast
      ? computeMae([observedActualTotal], [forecast.estimatedTotalPortions])
      : null;
  const sessionWape =
    observedActualTotal !== null && forecast
      ? computeWape([observedActualTotal], [forecast.estimatedTotalPortions])
      : null;

  return (
    <div id="vendor-planning-panel" className="space-y-4">
      {/* Shared Top Operational Status Strip (No pill clutter, uses · separators) */}
      <div className="bg-slate-900 text-white rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-orange-300 uppercase tracking-wider flex-wrap">
            <span>{datasetMode === 'synthetic_demo' ? 'DEMO DATA · SYNTHETIC' : 'LIVE PILOT'}</span>
            <span>·</span>
            <span>{formatThaiServiceDate(serviceDate)}</span>
            <span>·</span>
            <span>Cutoff {cutoffTime} น. (+07:00)</span>
          </div>
          <p className="text-xs font-extrabold text-white truncate">{stallName}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            id="btn-vendor-refresh-planning"
            type="button"
            disabled={isLoading}
            onClick={() => void loadData()}
            className="min-h-[36px] px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>รีเฟรช</span>
          </button>
          <button
            id="btn-reset-demo-scenario"
            type="button"
            disabled={isResetting}
            onClick={() => void handleResetDemo()}
            className="min-h-[36px] px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
            <span>Reset Demo Scenario</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-xs font-semibold flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedbackMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-[11px] font-bold text-emerald-700 underline cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 1: TODAY QUEUE & LIVE SLOT WORKLOAD (V01)                   */}
      {/* =================================================================== */}
      {section === 'today' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <p className="text-[10px] font-bold text-slate-500 uppercase">ยอดจองยืนยัน (C)</p>
              <p className="text-2xl font-black text-slate-900 tabular-nums mt-0.5">
                {forecast?.confirmedPortions ?? 0}
              </p>
              <p className="text-[10px] text-slate-400">จาน (รอบ {formatThaiServiceDate(serviceDate)})</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <p className="text-[10px] font-bold text-slate-500 uppercase">โควตาที่ยังว่างรวม</p>
              <p className="text-2xl font-black text-orange-600 tabular-nums mt-0.5">
                {recommendation?.totalRemainingPreorderCapacity ?? 0}
              </p>
              <p className="text-[10px] text-slate-400 tabular-nums">
                จากเปิดรับ {recommendation?.totalPreorderLimit ?? 0} จาน
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <p className="text-[10px] font-bold text-slate-500 uppercase">รอบเต็ม / Overflow</p>
              <p className="text-2xl font-black text-slate-900 tabular-nums mt-0.5">
                {slots.filter((s) => s.available === 0).length} / {recommendation?.overflowSlotIds.length ?? 0}
              </p>
              <p className="text-[10px] text-slate-400">จำนวนรอบจาก 8 รอบ</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <p className="text-[10px] font-bold text-slate-500 uppercase">ส่งมอบแล้ว ({serviceDate})</p>
              <p className="text-2xl font-black text-emerald-700 tabular-nums mt-0.5">
                ฿{serviceDateFulfilled.totalAmount.toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-400 tabular-nums">
                วันนี้จริง ({todayStr}): ฿{todayFulfilled.totalAmount}
              </p>
            </div>
          </div>

          {/* Slot Workload Matrix */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                ภาระงานตามรอบเวลา 10 นาที (11:30 - 12:50 น.)
              </h4>
              <span className="text-[10px] text-slate-500 font-semibold">
                Walk-in reserve + Buffer กันชนคิวแยกชัดเจน
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {slots.map((slot) => {
                const ratio =
                  slot.preorderLimit > 0
                    ? Math.min(100, Math.round((slot.reservedWorkload / slot.preorderLimit) * 100))
                    : 100;
                return (
                  <div
                    key={slot.slotId}
                    className={`p-2.5 rounded-xl border ${
                      slot.isOverflow
                        ? 'bg-red-50 border-red-200'
                        : slot.available === 0
                        ? 'bg-amber-50/70 border-amber-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold tabular-nums">
                      <span className="text-slate-900">{slot.startTime}</span>
                      <span
                        className={
                          slot.isOverflow
                            ? 'text-red-600'
                            : slot.available === 0
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }
                      >
                        {slot.isOverflow
                          ? `เกิน ${slot.overflowAmount}`
                          : slot.available === 0
                          ? 'เต็ม'
                          : `ว่าง ${slot.available}`}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-white rounded-full overflow-hidden mt-1.5 border border-slate-200/70">
                      <div
                        className={`h-full ${
                          slot.isOverflow
                            ? 'bg-red-500'
                            : slot.available === 0
                            ? 'bg-amber-500'
                            : 'bg-orange-500'
                        }`}
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-slate-500 tabular-nums mt-1">
                      จอง {slot.reservedWorkload}/{slot.preorderLimit} · Cap {slot.capacity}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Slot Reservations Kitchen Queue */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <ChefHat className="w-4 h-4 text-orange-500" />
                <span>คิวอาหารแยกตามรอบเวลารับ ({reservations.length} รายการ)</span>
              </h4>
              <div className="flex flex-wrap gap-1">
                {(['all', 'confirmed', 'cooking', 'ready', 'fulfilled', 'cancelled'] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setQueueStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                        queueStatusFilter === st
                          ? 'bg-orange-500 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st === 'all' ? 'ทั้งหมด' : st}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
              {reservations
                .filter((r) => queueStatusFilter === 'all' || r.status === queueStatusFilter)
                .map((res) => (
                  <div
                    key={res.reservationId}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 text-xs flex-wrap">
                        <span className="font-black text-slate-900 tabular-nums">{res.queueNumber}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-bold text-orange-600 tabular-nums">{res.slotLabel}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-bold text-slate-500 uppercase text-[10px]">{res.status}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-[11px] font-bold text-slate-700 tabular-nums">
                          {res.totalPortions} จาน (฿{res.totalAmount})
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {res.items.map((it) => `${it.menuName} ×${it.quantity}`).join(', ')}
                      </p>
                      {res.note && (
                        <p className="text-[11px] text-orange-600 font-medium">หมายเหตุ: {res.note}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {res.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={updatingResId === res.reservationId}
                          onClick={() => void handleAdvanceReservationStatus(res.reservationId, 'cooking')}
                          className="min-h-[36px] px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          เริ่มปรุง
                        </button>
                      )}
                      {res.status === 'cooking' && (
                        <button
                          type="button"
                          disabled={updatingResId === res.reservationId}
                          onClick={() => void handleAdvanceReservationStatus(res.reservationId, 'ready')}
                          className="min-h-[36px] px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          พร้อมรับ
                        </button>
                      )}
                      {res.status === 'ready' && (
                        <button
                          type="button"
                          disabled={updatingResId === res.reservationId}
                          onClick={() => void handleAdvanceReservationStatus(res.reservationId, 'fulfilled')}
                          className="min-h-[36px] px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          ส่งมอบแล้ว
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 2: PLAN TOMORROW HERO (V02)                                 */}
      {/* =================================================================== */}
      {section === 'plan' && forecast && (
        <div className="space-y-4">
          {/* Controls bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap text-xs">
              <label className="flex items-center gap-1.5 font-bold text-slate-700">
                <Calendar className="w-3.5 h-3.5 text-orange-500" />
                <span>เวลาตัดรอบ:</span>
                <select
                  id="select-forecast-cutoff"
                  value={cutoffTime}
                  onChange={(e) => setCutoffTime(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold tabular-nums"
                >
                  <option value="09:00">09:00 (+07:00)</option>
                  <option value="10:00">10:00 (+07:00)</option>
                  <option value="11:00">11:00 (+07:00)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 font-bold text-slate-700">
                <span>ชุดข้อมูล:</span>
                <select
                  id="select-dataset-mode"
                  value={datasetMode}
                  onChange={(e) => setDatasetMode(e.target.value as DatasetMode)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold"
                >
                  <option value="synthetic_demo">synthetic_demo (Demo แข่ง)</option>
                  <option value="live_pilot">live_pilot (แยกฐานข้อมูล)</option>
                </select>
              </label>
            </div>

            <span className="text-[11px] font-semibold text-slate-500">
              Method: <strong className="text-slate-900">{forecast.method}</strong> · {forecast.modelVersion}
            </span>
          </div>

          {/* Hero Equation C + R = D */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="text-sm sm:text-base font-black text-slate-900">
                ประมาณการความต้องการแบบ Deterministic (C + R = D)
              </h4>
              <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg">
                Uncertainty: {forecast.uncertaintyStatus} (ยังไม่ Calibrate ช่วงความเชื่อมั่น)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-orange-50/70 border border-orange-200 rounded-xl p-3.5">
                <p className="text-[11px] font-bold text-slate-600">
                  1. ยอดจองยืนยันแล้ว C({forecast.cutoffTime})
                </p>
                <p id="hero-confirmed-portions" className="text-3xl font-black text-orange-600 tabular-nums mt-1">
                  {forecast.confirmedPortions}
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">จาน (ไม่รวมยกเลิก/หมดอายุ/โหวต)</p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <p className="text-[11px] font-bold text-slate-600">
                  2. คาดการณ์ส่วนที่เหลือ R({forecast.cutoffTime})
                </p>
                <p id="hero-predicted-remaining" className="text-3xl font-black text-slate-900 tabular-nums mt-1">
                  +{forecast.predictedRemainingPortions}
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  ฐานประวัติ {forecast.historyDaysUsed} วัน (วันเดียวกันที่ร้านเปิด)
                </p>
              </div>

              <div className="bg-slate-900 text-white rounded-xl p-3.5">
                <p className="text-[11px] font-bold text-slate-300">
                  3. ประมาณการรวม D = C + R
                </p>
                <p id="hero-estimated-total" className="text-3xl font-black text-amber-400 tabular-nums mt-1">
                  {forecast.estimatedTotalPortions}
                </p>
                <p className="text-[10px] text-slate-300 mt-0.5">
                  จานที่ควรวางแผนเตรียมสำหรับ {formatThaiServiceDate(forecast.serviceDate)}
                </p>
              </div>
            </div>

            {forecast.warnings.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1">
                {forecast.warnings.map((w, idx) => (
                  <p key={idx} className="text-xs font-semibold text-amber-900 flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Per-Menu Prep Table & Approve Button */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                ตารางแผนการเตรียมอาหารรายเมนู (แก้ไขจำนวนได้ก่อนอนุมัติ)
              </h4>
              {recommendation?.approvedPlan && (
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                  ✓ อนุมัติแผนแล้ว ({new Date(recommendation.approvedPlan.approvedAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.)
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-[11px]">
                    <th className="py-2 pr-3 font-bold">เมนู</th>
                    <th className="py-2 px-2 font-bold text-right">C(t)</th>
                    <th className="py-2 px-2 font-bold text-right">R(t)</th>
                    <th className="py-2 px-2 font-bold text-right">รวม D</th>
                    <th className="py-2 px-2 font-bold text-right">สต็อกตั้งต้น</th>
                    <th className="py-2 px-2 font-bold text-right">เตรียมจริง</th>
                    <th className="py-2 pl-2 font-bold">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {forecast.menuBreakdown.map((row) => (
                    <tr key={row.menuId}>
                      <td className="py-2.5 pr-3 font-bold text-slate-800">{row.menuName}</td>
                      <td className="py-2.5 px-2 text-right font-bold text-orange-600">{row.confirmedPortions}</td>
                      <td className="py-2.5 px-2 text-right text-slate-600">{row.predictedRemainingPortions}</td>
                      <td className="py-2.5 px-2 text-right font-black text-slate-900">{row.estimatedTotalPortions}</td>
                      <td className="py-2.5 px-2 text-right text-slate-600">{row.openingStock}</td>
                      <td className="py-2.5 px-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={menuOverrides[row.menuId] ?? row.recommendedPrepQty}
                          onChange={(e) =>
                            setMenuOverrides((prev) => ({
                              ...prev,
                              [row.menuId]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-16 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-right font-bold text-slate-900"
                        />
                      </td>
                      <td className="py-2.5 pl-2">
                        {row.shortfallVsStock > 0 ? (
                          <span className="text-[11px] font-bold text-red-600">
                            ขาดสต็อก {row.shortfallVsStock}
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-emerald-700">เพียงพอ</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <input
                type="text"
                value={planNotes}
                onChange={(e) => setPlanNotes(e.target.value)}
                placeholder="บันทึกหมายเหตุแผนของร้าน (ไม่บังคับ)..."
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800"
              />
              <button
                id="btn-approve-vendor-plan"
                type="button"
                disabled={isApproving}
                onClick={() => void handleApprovePlan()}
                className="min-h-[44px] px-5 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {isApproving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>อนุมัติแผนเตรียมอาหาร (Approve Plan)</span>
              </button>
            </div>
          </div>

          {/* Gemini Read-Only Explanation Card */}
          <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-black flex items-center gap-1.5 text-white">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>คำอธิบายแผนและคำแนะนำเชิงปฏิบัติ (Gemini Read-Only)</span>
                </h4>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  อ่านตัวเลขที่คำนวณแล้วเท่านั้น — ไม่เปลี่ยนค่าพยากรณ์ ไม่มี PII และมีตัวสำรอง Deterministic อัตโนมัติ
                </p>
              </div>
              <button
                id="btn-explain-vendor-plan"
                type="button"
                disabled={isExplaining}
                onClick={() => void handleExplainPlan()}
                className="min-h-[42px] px-4 py-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {isExplaining ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isExplaining ? 'กำลังวิเคราะห์...' : 'สรุปคำอธิบายแผน'}</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={vendorContextNote}
                onChange={(e) => setVendorContextNote(e.target.value)}
                placeholder="บริบทเพิ่มเติม เช่น ช่วงสอบ, พยากรณ์ฝนตก, มีงานมหาวิทยาลัย..."
                className="flex-1 px-3 py-2 bg-slate-950 border border-white/15 rounded-xl text-xs text-white placeholder-slate-400"
              />
              <div className="flex flex-wrap gap-1.5">
                {['วันเรียนปกติ', 'ช่วงสอบ', 'ฝนตก', 'มีกิจกรรม'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => void handleExplainPlan(preset)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      vendorContextNote === preset
                        ? 'bg-orange-500 border-orange-400 text-white'
                        : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {explanation && (
              <div id="plan-explanation-result" className="bg-white text-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
                  <span className="font-extrabold text-orange-600">
                    แหล่งคำอธิบาย: {explanation.source === 'gemini' ? `Gemini (${explanation.modelUsed})` : `Deterministic Fallback (${explanation.modelUsed})`}
                  </span>
                  <span className="text-slate-500 font-semibold">
                    บริบท: {explanation.detectedContext}
                  </span>
                </div>
                {explanation.fallbackReason && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    หมายเหตุระบบสำรอง: {explanation.fallbackReason}
                  </p>
                )}
                <p className="text-xs font-bold text-slate-900 leading-relaxed">{explanation.summary}</p>
                <div className="space-y-1">
                  <p className="text-[11px] font-extrabold text-slate-500 uppercase">ปัจจัยหลักของตัวเลข</p>
                  <ul className="list-disc pl-4 text-xs text-slate-700 space-y-1">
                    {explanation.keyDrivers.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <strong>การจัดการกำลังผลิต:</strong> {explanation.capacityTradeoff}
                </p>
                <div className="space-y-1">
                  <p className="text-[11px] font-extrabold text-slate-500 uppercase">เช็กลิสต์เตรียมหน้าร้าน</p>
                  <ul className="list-disc pl-4 text-xs text-slate-700 space-y-1">
                    {explanation.actionChecklist.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 3: CAPACITY & SLOT GUARDRAILS (V03)                         */}
      {/* =================================================================== */}
      {section === 'capacity' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div>
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-orange-500" />
              <span>ตั้งค่ากำลังการผลิตราย 10 นาที (Guardrail & Walk-in Reserve)</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              สูตรคำนวณ: Preorder Limit = max(0, Capacity − Walk-in Reserve − Buffer) · ยอดจองที่ยืนยันแล้วจะถูกรักษาไว้เสมอแม้ปรับลดโควตา
            </p>
          </div>

          {capacityWarning && (
            <div
              id="vendor-capacity-overflow-warning"
              className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs font-bold text-amber-900 flex items-start gap-2"
            >
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{capacityWarning}</span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-[11px]">
                  <th className="py-2 pr-2 font-bold">รอบเวลา</th>
                  <th className="py-2 px-2 font-bold text-center">Capacity</th>
                  <th className="py-2 px-2 font-bold text-center">Walk-in</th>
                  <th className="py-2 px-2 font-bold text-center">Buffer</th>
                  <th className="py-2 px-2 font-bold text-right">เปิดรับจอง</th>
                  <th className="py-2 px-2 font-bold text-right">จองแล้ว</th>
                  <th className="py-2 px-2 font-bold text-right">ว่าง</th>
                  <th className="py-2 pl-2 font-bold text-right">บันทึก</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {slots.map((slot) => {
                  const draft = slotDrafts[slot.slotId] || {
                    capacity: slot.capacity,
                    walkInReserve: slot.walkInReserve,
                    buffer: slot.buffer,
                  };
                  const previewLimit = Math.max(
                    0,
                    draft.capacity - draft.walkInReserve - draft.buffer
                  );
                  const previewAvailable = Math.max(0, previewLimit - slot.reservedWorkload);
                  const willOverflow = slot.reservedWorkload > previewLimit;

                  return (
                    <tr key={slot.slotId} className={slot.isOverflow ? 'bg-red-50/40' : ''}>
                      <td className="py-2.5 pr-2 font-extrabold text-slate-900 whitespace-nowrap">
                        {slot.label}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          id={`cap-input-${slot.startTime.replace(':', '')}`}
                          type="number"
                          min={0}
                          max={200}
                          value={draft.capacity}
                          onChange={(e) =>
                            setSlotDrafts((prev) => ({
                              ...prev,
                              [slot.slotId]: { ...draft, capacity: Math.max(0, Number(e.target.value) || 0) },
                            }))
                          }
                          className="w-14 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          id={`walkin-input-${slot.startTime.replace(':', '')}`}
                          type="number"
                          min={0}
                          max={200}
                          value={draft.walkInReserve}
                          onChange={(e) =>
                            setSlotDrafts((prev) => ({
                              ...prev,
                              [slot.slotId]: {
                                ...draft,
                                walkInReserve: Math.max(0, Number(e.target.value) || 0),
                              },
                            }))
                          }
                          className="w-14 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          id={`buffer-input-${slot.startTime.replace(':', '')}`}
                          type="number"
                          min={0}
                          max={200}
                          value={draft.buffer}
                          onChange={(e) =>
                            setSlotDrafts((prev) => ({
                              ...prev,
                              [slot.slotId]: { ...draft, buffer: Math.max(0, Number(e.target.value) || 0) },
                            }))
                          }
                          className="w-14 px-1.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-slate-800">{previewLimit}</td>
                      <td className="py-2.5 px-2 text-right font-bold text-orange-600">
                        {slot.reservedWorkload}
                      </td>
                      <td className="py-2.5 px-2 text-right font-black">
                        {willOverflow ? (
                          <span className="text-red-600">
                            Overflow ({slot.reservedWorkload - previewLimit})
                          </span>
                        ) : (
                          <span className="text-emerald-700">{previewAvailable}</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        <button
                          id={`btn-save-slot-${slot.startTime.replace(':', '')}`}
                          type="button"
                          disabled={savingSlotId === slot.slotId}
                          onClick={() => void handleSaveSlotCapacity(slot)}
                          className="min-h-[34px] px-3 py-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          {savingSlotId === slot.slotId ? '...' : 'บันทึก'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 4: CLOSE-DAY EVIDENCE (V04) & SCENARIO ECONOMICS (V05)      */}
      {/* =================================================================== */}
      {section === 'insights' && (
        <div className="space-y-4">
          {/* Honest Accuracy Status */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-orange-500" />
              <span>ตัวชี้วัดความแม่นยำ (MAE / WAPE) & สถานะการทดสอบภาคสนาม</span>
            </h4>
            {sessionMae !== null ? (
              <div className="grid grid-cols-3 gap-3 pt-1 tabular-nums">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[10px] font-bold text-slate-500">ยอดรวมที่บันทึกปิดวัน</p>
                  <p className="text-xl font-black text-slate-900">{observedActualTotal} จาน</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[10px] font-bold text-slate-500">Session MAE</p>
                  <p className="text-xl font-black text-orange-600">{sessionMae} จาน</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[10px] font-bold text-slate-500">Session WAPE</p>
                  <p className="text-xl font-black text-slate-900">
                    {sessionWape !== null ? `${sessionWape}%` : 'ยังไม่นิยาม (Actual = 0)'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <strong>รอข้อมูลจริงจากการทดสอบภาคสนาม 30–90 วัน:</strong> ระบบยังไม่แสดงค่า WAPE/ความแม่นยำถาวรจนกว่าจะบันทึกยอดขายจริงและของเหลือปลายวันครบตามรอบทดสอบ (WAPE คืนค่า null เมื่อยอดจริงรวม ≤ 0 เพื่อป้องกันการหารศูนย์)
              </p>
            )}
          </div>

          {/* V04 Close-Day Observation Form */}
          <form onSubmit={handleSubmitCloseDay} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-black text-slate-900">
                V04 · บันทึกผลปิดยอดประจำวัน ({formatThaiServiceDate(serviceDate)})
              </h4>
              {closeDayRecord && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  บันทึกล่าสุดแล้ว
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1 font-bold text-slate-700">
                <span>Pre-order ที่ส่งมอบจริง (จาน)</span>
                <input
                  type="number"
                  min={0}
                  value={closeForm.actualPreorderFulfilled}
                  onChange={(e) =>
                    setCloseForm((p) => ({ ...p, actualPreorderFulfilled: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl tabular-nums"
                />
              </label>
              <label className="space-y-1 font-bold text-slate-700">
                <span>Walk-in ที่ขายได้จริง (จาน)</span>
                <input
                  type="number"
                  min={0}
                  value={closeForm.actualWalkInServed}
                  onChange={(e) =>
                    setCloseForm((p) => ({ ...p, actualWalkInServed: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl tabular-nums"
                />
              </label>
              <label className="space-y-1 font-bold text-slate-700">
                <span>อาหารเหลือทิ้ง (จาน)</span>
                <input
                  type="number"
                  min={0}
                  value={closeForm.wastePortions}
                  onChange={(e) =>
                    setCloseForm((p) => ({ ...p, wastePortions: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl tabular-nums"
                />
              </label>
              <label className="space-y-1 font-bold text-slate-700">
                <span>คำขอที่พลาดเพราะของหมด</span>
                <input
                  type="number"
                  min={0}
                  value={closeForm.unmetRequests}
                  onChange={(e) =>
                    setCloseForm((p) => ({ ...p, unmetRequests: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl tabular-nums"
                />
              </label>
              <label className="space-y-1 font-bold text-slate-700">
                <span>ต้นทุนวัตถุดิบต่อจาน (฿)</span>
                <input
                  type="number"
                  min={0}
                  value={closeForm.avoidableCostPerPortion}
                  onChange={(e) =>
                    setCloseForm((p) => ({ ...p, avoidableCostPerPortion: Number(e.target.value) || 0 }))
                  }
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl tabular-nums"
                />
              </label>
              <label className="flex items-center gap-2 font-bold text-slate-700 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={closeForm.stockoutOccurred}
                  onChange={(e) =>
                    setCloseForm((p) => ({ ...p, stockoutOccurred: e.target.checked }))
                  }
                  className="w-4 h-4 accent-orange-500"
                />
                <span>เกิดภาวะของหมดระหว่างมื้อ</span>
              </label>
            </div>

            <button
              id="btn-submit-close-day"
              type="submit"
              disabled={isSavingCloseDay}
              className="min-h-[42px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-extrabold cursor-pointer"
            >
              {isSavingCloseDay ? 'กำลังบันทึก...' : 'บันทึกผลปิดยอดวัน (Close Day)'}
            </button>
          </form>

          {/* V05 Scenario Economics (SCENARIO_ONLY) */}
          <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="text-sm font-black text-white">
                V05 · จำลองความคุ้มค่าระดับร้านค้า (Scenario Modeling)
              </h4>
              <span className="text-[10px] font-black text-amber-300 border border-amber-400/50 px-2 py-0.5 rounded uppercase">
                {scenarioEco.label} · ไม่ใช่ผลจริงที่เกิดขึ้นแล้ว
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-300 block">ลดของเสีย (จาน/วัน)</span>
                <input
                  type="number"
                  min={0}
                  value={scenarioInput.avoidedWastePortionsPerDay}
                  onChange={(e) =>
                    setScenarioInput((p) => ({
                      ...p,
                      avoidedWastePortionsPerDay: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-950 border border-white/15 rounded-lg text-white tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-300 block">ต้นทุนที่เลี่ยงได้ (฿/จาน)</span>
                <input
                  type="number"
                  min={0}
                  value={scenarioInput.avoidableCostPerPortion}
                  onChange={(e) =>
                    setScenarioInput((p) => ({
                      ...p,
                      avoidableCostPerPortion: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-950 border border-white/15 rounded-lg text-white tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-300 block">วันเปิดขาย/เดือน</span>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={scenarioInput.serviceDaysPerMonth}
                  onChange={(e) =>
                    setScenarioInput((p) => ({
                      ...p,
                      serviceDaysPerMonth: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-950 border border-white/15 rounded-lg text-white tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-300 block">ค่าบริการสมมติ (฿/เดือน)</span>
                <input
                  type="number"
                  min={0}
                  value={scenarioInput.subscriptionFeePerMonth}
                  onChange={(e) =>
                    setScenarioInput((p) => ({
                      ...p,
                      subscriptionFeePerMonth: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-950 border border-white/15 rounded-lg text-white tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 tabular-nums">
              <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                <p className="text-[10px] text-slate-300">ต้นทุนวัตถุดิบที่ลดได้ (สมมติ)</p>
                <p className="text-xl font-black text-amber-400">
                  ฿{scenarioEco.grossAvoidableCostSavedPerMonth.toLocaleString()}/ด.
                </p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                <p className="text-[10px] text-slate-300">ผลประโยชน์สุทธิหลังหักค่าบริการ</p>
                <p className="text-xl font-black text-emerald-400">
                  ฿{scenarioEco.netVendorBenefitPerMonth.toLocaleString()}/ด.
                </p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                <p className="text-[10px] text-slate-300">อัตราส่วนผลประโยชน์ต่อค่าบริการ</p>
                <p className="text-xl font-black text-white">
                  {scenarioEco.benefitToFeeRatio !== null ? `${scenarioEco.benefitToFeeRatio}x` : '-'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
