import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Loader2,
  AlertCircle,
  Check,
  UtensilsCrossed,
  Users,
  ArrowRight,
  SlidersHorizontal,
} from 'lucide-react';
import { formatThaiServiceDate } from '../domain/date';
import { satangToBaht } from '../domain/v6Reservation';
import type {
  BusinessInsightResponse,
  MenuSlotSummaryRow,
} from '../domain/v6Types';
import { requestBusinessInsight, updateV6SlotQuotaStatus } from '../utils/v6Client';
import {
  createClientRequestId,
  formatAiRecoveryErrorMessage,
  isAbortError,
} from '../utils/aiRequestHelper';
import {
  computeMenuReservationRanking,
  getRowOperationalState,
} from './vendor/vendorMetrics';
import VendorDemandDiscoverySection from './vendor/VendorDemandDiscoverySection';

interface VendorPhase2InsightPanelProps {
  stallId: string;
  rows: MenuSlotSummaryRow[];
  totalActiveInterestedUsers?: number;
  serviceDate?: string;
  demoEpoch?: number;
  onQuotaUpdated: () => Promise<void> | void;
  onTryCreateReservationDraft?: (menuName: string) => void;
}

export default function VendorPhase2InsightPanel({
  stallId,
  rows,
  totalActiveInterestedUsers,
  serviceDate,
  demoEpoch = 0,
  onQuotaUpdated,
  onTryCreateReservationDraft,
}: VendorPhase2InsightPanelProps) {
  const candidateRow =
    rows.find((r) => r.activeInterestedUsers > 0 && r.availableQty === 0) ||
    rows.find((r) => r.activeInterestedUsers > 0) ||
    rows[0] ||
    null;

  const [selectedSlotId, setSelectedSlotId] = useState<string>(candidateRow?.slotId || '');
  const [insight, setInsight] = useState<BusinessInsightResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewQuota, setPreviewQuota] = useState<number>(0);
  const [isApplyingQuota, setIsApplyingQuota] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const insightAbortRef = useRef<AbortController | null>(null);
  const latestInsightSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      insightAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!rows.some((r) => r.slotId === selectedSlotId)) {
      const next =
        rows.find((r) => r.activeInterestedUsers > 0 && r.availableQty === 0) ||
        rows.find((r) => r.activeInterestedUsers > 0) ||
        rows[0];
      latestInsightSeqRef.current += 1;
      insightAbortRef.current?.abort();
      insightAbortRef.current = null;
      setIsLoading(false);
      setSelectedSlotId(next?.slotId || '');
      setInsight(null);
    }
  }, [rows, selectedSlotId]);

  const activeRow = rows.find((r) => r.slotId === selectedSlotId) || null;

  const defaultSuggestedIncrease =
    activeRow && activeRow.availableQty === 0 && activeRow.activeInterestedUsers > 0
      ? Math.min(activeRow.activeInterestedUsers, 5)
      : 0;
  const defaultSuggestedQuota = activeRow
    ? activeRow.quota + defaultSuggestedIncrease
    : 0;

  const suggestedQuota = insight
    ? insight.facts.proposedTrialQuota
    : defaultSuggestedQuota;
  const suggestedIncrease = insight
    ? insight.facts.recommendedTrialIncrease
    : defaultSuggestedIncrease;

  useEffect(() => {
    if (activeRow) {
      const initialPreview =
        suggestedIncrease > 0 ? suggestedQuota : activeRow.quota;
      setPreviewQuota(Math.max(activeRow.bookedQty, initialPreview));
    }
  }, [activeRow?.slotId, activeRow?.quota, activeRow?.bookedQty, suggestedQuota, suggestedIncrease]);

  const menuRanking = useMemo(() => computeMenuReservationRanking(rows), [rows]);
  const maxMenuBooked = Math.max(1, ...menuRanking.map((m) => m.bookedQty));
  const maxSignalValue = Math.max(
    1,
    ...rows.map((r) => Math.max(r.quota, r.bookedQty, r.activeInterestedUsers))
  );

  const handleSelectSlot = (slotId: string) => {
    latestInsightSeqRef.current += 1;
    insightAbortRef.current?.abort();
    insightAbortRef.current = null;
    setIsLoading(false);
    setSelectedSlotId(slotId);
    setInsight(null);
    setActionNotice(null);
    setErrorMsg(null);
  };

  const handleFetchInsight = async () => {
    if (!activeRow) return;
    insightAbortRef.current?.abort();
    const controller = new AbortController();
    insightAbortRef.current = controller;
    const reqSeq = ++latestInsightSeqRef.current;

    setIsLoading(true);
    setErrorMsg(null);
    setActionNotice(null);
    try {
      const res = await requestBusinessInsight(
        {
          stallId,
          slotId: activeRow.slotId,
          vendorMaxTrialIncrease: 5,
          clientRequestId: createClientRequestId('insight'),
        },
        { signal: controller.signal }
      );
      if (reqSeq !== latestInsightSeqRef.current) return;
      setInsight(res);
      setPreviewQuota(Math.max(activeRow.bookedQty, res.facts.proposedTrialQuota));
    } catch (err) {
      if (reqSeq !== latestInsightSeqRef.current || isAbortError(err)) return;
      setErrorMsg(
        formatAiRecoveryErrorMessage(
          err,
          'AI ไม่พร้อมใช้งานชั่วคราว คุณยังสามารถใช้งานระบบจองได้ตามปกติ'
        )
      );
    } finally {
      if (insightAbortRef.current === controller) {
        insightAbortRef.current = null;
      }
      if (reqSeq === latestInsightSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleApplyQuota = async (targetQuota: number) => {
    if (!activeRow || isApplyingQuota) return;
    const clamped = Math.max(
      activeRow.bookedQty,
      Math.min(2000, Math.floor(targetQuota))
    );
    setIsApplyingQuota(true);
    setErrorMsg(null);
    setActionNotice(null);
    try {
      const res = await updateV6SlotQuotaStatus({
        slotId: activeRow.slotId,
        stallId,
        quota: clamped,
        status: 'open',
      });
      setActionNotice(
        `บันทึกโควตาเปิดรับจองเป็น ${res.slot.quota} จานเรียบร้อยแล้ว` +
          (res.notifiedWaitlistCount > 0
            ? ` และส่งแจ้งเตือนถึงผู้รอในคิว ${res.notifiedWaitlistCount} คนแล้ว`
            : '')
      );
      await onQuotaUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถบันทึกจำนวนเปิดรับจองได้');
    } finally {
      setIsApplyingQuota(false);
    }
  };

  const demandDiscoverySection = (
    <VendorDemandDiscoverySection
      stallId={stallId}
      serviceDate={serviceDate || ''}
      demoEpoch={demoEpoch}
      onTryCreateReservationDraft={(menuName) => {
        onTryCreateReservationDraft?.(menuName);
      }}
    />
  );

  if (!activeRow) {
    return (
      <div id="vendor-phase2-insight-panel" className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <p className="text-base font-bold text-[#0B1729]">
            ยังไม่มีข้อมูลเมนูเปิดรับจองสำหรับวิเคราะห์
          </p>
          <p className="text-sm text-[#64748B]">
            เมื่อร้านเปิดรับจองอาหาร ข้อมูลยอดจองและความสนใจเพิ่มเติมจากช่องทาง KINRAI จะแสดงที่นี่
          </p>
        </section>
        {demandDiscoverySection}
      </div>
    );
  }

  const sliderMin = activeRow.bookedQty;
  const sliderMax = Math.min(
    2000,
    Math.max(activeRow.quota + 20, activeRow.bookedQty + 20, suggestedQuota + 10, 15)
  );
  const safePreviewQuota = Math.max(
    sliderMin,
    Math.min(2000, Number.isFinite(previewQuota) ? Math.floor(previewQuota) : activeRow.quota)
  );
  const previewDelta = safePreviewQuota - activeRow.quota;
  const additionalTrialQty = Math.max(0, previewDelta);
  const unitPriceBaht = satangToBaht(activeRow.priceSatang);
  const hypotheticalAdditionalBaht = additionalTrialQty * unitPriceBaht;
  const previewRemainingQty = Math.max(0, safePreviewQuota - activeRow.bookedQty);
  const previewBarDenom = Math.max(
    1,
    safePreviewQuota,
    activeRow.quota,
    activeRow.bookedQty
  );

  const bookedPreviewPct = Math.round((activeRow.bookedQty / previewBarDenom) * 100);
  const baseAvailablePreviewPct =
    safePreviewQuota >= activeRow.quota
      ? Math.round((activeRow.availableQty / previewBarDenom) * 100)
      : Math.round((previewRemainingQty / previewBarDenom) * 100);
  const trialExpansionPct =
    additionalTrialQty > 0
      ? Math.max(0, 100 - bookedPreviewPct - baseAvailablePreviewPct)
      : 0;

  const totalSignalDenom = Math.max(
    1,
    activeRow.bookedQty,
    activeRow.activeInterestedUsers,
    activeRow.quota
  );
  const bookedSignalWidthPct = Math.round((activeRow.bookedQty / totalSignalDenom) * 100);
  const interestSignalWidthPct = Math.round(
    (activeRow.activeInterestedUsers / totalSignalDenom) * 100
  );

  const highlightedFullSlots = rows.filter(
    (r) => r.availableQty === 0 && r.quota > 0 && r.activeInterestedUsers > 0
  );

  return (
    <div id="vendor-phase2-insight-panel" className="space-y-6">
      {/* Section A: All-Slot Demand Opportunity + Menu Reservation Ranking */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Demand Opportunity Across Pickup Slots */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#0B1729]">
                โอกาสทางความต้องการแยกตามเมนูและรอบรับอาหาร
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                เฉพาะช่องทางจองผ่าน KINRAI{serviceDate ? ` (${formatThaiServiceDate(serviceDate)})` : ''} · แยกหน่วย “จานที่จองแล้ว” ออกจาก “ผู้สนใจเพิ่มเติม” เสมอ
              </p>
            </div>

            {typeof totalActiveInterestedUsers === 'number' && (
              <div className="text-right tabular-nums">
                <p className="text-xs font-medium text-[#64748B]">
                  ผู้สนใจเพิ่มเติมทั้งร้าน (ไม่ซ้ำรายคน)
                </p>
                <p className="text-base font-bold text-[#0B1729]">
                  {totalActiveInterestedUsers} คน
                </p>
              </div>
            )}
          </div>

          {/* Separate Legend (Never stacked or summed) */}
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#64748B] pb-2 border-b border-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#F97316]" />
              จองแล้ว / ยืนยันแล้ว (จาน)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#64748B]" />
              สนใจเพิ่มเติม (คน — ยังไม่ยืนยันซื้อ)
            </span>
            {highlightedFullSlots.length > 0 && (
              <span className="text-[#F97316]">
                พบ {highlightedFullSlots.length} รอบที่เต็มและมีผู้รอคิว
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {rows.map((row) => {
              const state = getRowOperationalState(row);
              const isFullWithInterest =
                row.availableQty === 0 &&
                row.quota > 0 &&
                row.activeInterestedUsers > 0;
              const isSelected = row.slotId === activeRow.slotId;
              const bookedBarW = Math.round((row.bookedQty / maxSignalValue) * 100);
              const interestBarW = Math.round(
                (row.activeInterestedUsers / maxSignalValue) * 100
              );

              return (
                <button
                  key={row.slotId}
                  type="button"
                  onClick={() => handleSelectSlot(row.slotId)}
                  className={`w-full text-left py-3.5 px-3 -mx-3 rounded-xl transition-colors cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-[#FFCC99]/20'
                      : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-bold text-[#0B1729]">
                        {row.menuName}{' '}
                        <span className="font-medium text-[#64748B] tabular-nums">
                          · {row.slotLabel}
                        </span>
                      </p>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        โควตาปัจจุบัน {row.quota} จาน · คงเหลือ {row.availableQty} จาน
                        {state === 'closed'
                          ? ' · ปิดรับชั่วคราว'
                          : state === 'expired'
                          ? ' · หมดเวลาจอง'
                          : ''}
                      </p>
                    </div>

                    {isFullWithInterest && (
                      <span className="text-xs font-bold text-[#F97316] whitespace-nowrap">
                        เต็มแล้ว + มีผู้สนใจเพิ่มเติม
                      </span>
                    )}
                  </div>

                  {/* Two strictly separate horizontal bars (never stacked/summed) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-20 text-xs font-medium text-[#0B1729] shrink-0">
                        จองแล้ว
                      </span>
                      <div className="flex-1 h-2.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#F97316] rounded-full"
                          style={{
                            width: `${row.bookedQty > 0 ? Math.max(3, bookedBarW) : 0}%`,
                          }}
                        />
                      </div>
                      <span className="w-16 text-right text-xs font-bold text-[#F97316] tabular-nums shrink-0">
                        {row.bookedQty} จาน
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="w-20 text-xs font-medium text-[#64748B] shrink-0">
                        สนใจเพิ่ม
                      </span>
                      <div className="flex-1 h-2.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#64748B] rounded-full"
                          style={{
                            width: `${
                              row.activeInterestedUsers > 0
                                ? Math.max(3, interestBarW)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                      <span className="w-16 text-right text-xs font-bold text-[#64748B] tabular-nums shrink-0">
                        {row.activeInterestedUsers} คน
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Menu Reservation Ranking (KINRAI channel only) */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#0B1729]">
                อันดับจำนวนจองแยกตามเมนู
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                ยอดจองจากช่องทาง KINRAI เท่านั้น ไม่ใช่ยอดขายรวมทั้งร้าน
              </p>
            </div>

            {menuRanking.length === 0 ? (
              <p className="text-sm text-[#64748B]">ยังไม่มีข้อมูลเมนู</p>
            ) : (
              <div className="space-y-3.5">
                {menuRanking.map((item, idx) => {
                  const pctOfMax = Math.round((item.bookedQty / maxMenuBooked) * 100);
                  const quotaPct =
                    item.quota > 0
                      ? Math.min(100, Math.round((item.bookedQty / item.quota) * 100))
                      : null;
                  return (
                    <div key={item.offerId} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#64748B] tabular-nums mr-1.5">
                            #{idx + 1}
                          </span>
                          <span className="text-sm sm:text-base font-bold text-[#0B1729]">
                            {item.menuName}
                          </span>
                          <span className="text-xs text-[#64748B] tabular-nums ml-1.5">
                            ({satangToBaht(item.priceSatang)} บาท)
                          </span>
                        </div>
                        <span className="text-sm font-bold text-[#0B1729] tabular-nums whitespace-nowrap shrink-0">
                          {item.bookedQty} จาน
                        </span>
                      </div>

                      <div className="h-2.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0B1729] rounded-full"
                          style={{
                            width: `${item.bookedQty > 0 ? Math.max(4, pctOfMax) : 0}%`,
                          }}
                        />
                      </div>

                      <p className="text-xs text-[#64748B] tabular-nums">
                        {item.slotCount} รอบ · โควตารวม {item.quota} จาน
                        {quotaPct !== null ? ` · ใช้โควตา ${quotaPct}%` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <p className="text-xs text-[#64748B] border-t border-slate-100 pt-3">
            ตัวเลขนี้สะท้อนเฉพาะรายการจองล่วงหน้าในระบบ ไม่รวมลูกค้าหน้าร้าน (Walk-in)
          </p>
        </div>
      </section>

      {/* Section B: Interactive AI Decision Support Panel */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6">
        {/* Header & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xl font-bold text-[#0B1729]">
              เครื่องมือช่วยตัดสินใจปรับโควตา (AI Decision Support)
            </h3>
            <p className="text-sm text-[#64748B] mt-0.5">
              ตรวจสอบความสมดุลระหว่างยอดจองจริงกับผู้สนใจเพิ่มเติม และทดลองปรับตัวเลขก่อนบันทึกจริง
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {rows.length > 1 && (
              <select
                id="select-insight-slot"
                value={selectedSlotId}
                onChange={(e) => handleSelectSlot(e.target.value)}
                className="min-h-[42px] px-3.5 py-2 bg-[#F8FAFC] border border-slate-200 rounded-xl text-sm font-semibold text-[#0B1729]"
              >
                {rows.map((r) => (
                  <option key={r.slotId} value={r.slotId}>
                    {r.menuName} · {r.slotLabel}
                  </option>
                ))}
              </select>
            )}

            <button
              id="btn-request-business-insight"
              type="button"
              disabled={isLoading}
              onClick={() => void handleFetchInsight()}
              className="min-h-[42px] px-4 py-2 bg-[#0B1729] hover:bg-slate-800 disabled:opacity-50 text-white font-semibold rounded-xl text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#FFCC99]" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#FFCC99]" />
              )}
              <span>ขอคำอธิบายจาก AI</span>
            </button>
          </div>
        </div>

        {/* Selected Slot Context + Source Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <span className="text-base font-bold text-[#0B1729] tabular-nums">
            {activeRow.menuName} · รับอาหาร {activeRow.slotLabel} · ราคา {unitPriceBaht} บาท/จาน
          </span>
          <span
            id="insight-source-badge"
            className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
              insight?.source === 'gemini'
                ? 'bg-[#FFCC99]/35 border-[#F97316] text-[#0B1729]'
                : insight?.source === 'gemini_cached'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-[#F8FAFC] border-slate-300 text-[#64748B]'
            }`}
          >
            {insight
              ? insight.source === 'gemini'
                ? 'คำอธิบายจาก Gemini AI (สร้างใหม่)'
                : insight.source === 'gemini_cached'
                ? 'คำอธิบายจาก Gemini AI (จากแคช — ประหยัดโควตา)'
                : 'คำแนะนำตามเกณฑ์ระบบ (Rule-based)'
              : 'คำแนะนำเบื้องต้นตามเกณฑ์ระบบ (Rule-based)'}
          </span>
        </div>

        {/* Visual Signal Comparison + Quota Transition */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left: Strictly Separate Confirmed Dishes vs Additional Interested Users */}
          <div className="lg:col-span-7 bg-[#F8FAFC] border border-slate-200 rounded-2xl p-5 space-y-4 flex flex-col justify-between">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FFCC99]/45 text-[#F97316] flex items-center justify-center shrink-0">
                  <UtensilsCrossed className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-3xl font-bold text-[#F97316] tabular-nums leading-none">
                    {activeRow.bookedQty}{' '}
                    <span className="text-base font-semibold">จาน</span>
                  </p>
                  <p className="text-sm font-bold text-[#0B1729] mt-1">จองแล้ว</p>
                  <p className="text-xs text-[#64748B]">
                    คำสั่งจองที่ยืนยันแล้ว (จากโควตา {activeRow.quota} จาน)
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-200/80 text-[#64748B] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-3xl font-bold text-[#64748B] tabular-nums leading-none">
                    {activeRow.activeInterestedUsers}{' '}
                    <span className="text-base font-semibold">คน</span>
                  </p>
                  <p className="text-sm font-bold text-[#0B1729] mt-1">สนใจเพิ่มเติม</p>
                  <p className="text-xs text-[#64748B]">
                    {activeRow.activeInterestedUsers > 0
                      ? 'กดรอแจ้งเตือน (ยังไม่ยืนยันซื้อ)'
                      : 'ยังไม่มีผู้กดรอแจ้งเตือนในรอบนี้'}
                  </p>
                </div>
              </div>
            </div>

            {/* Separate Visual Scale Bars (NEVER summed together) */}
            <div className="space-y-2 pt-2 border-t border-slate-200/80">
              <div className="flex items-center gap-3">
                <span className="w-24 text-xs font-semibold text-[#0B1729] shrink-0">
                  จานที่จองแล้ว
                </span>
                <div className="flex-1 h-3 bg-white border border-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#F97316] rounded-full"
                    style={{
                      width: `${activeRow.bookedQty > 0 ? Math.max(4, bookedSignalWidthPct) : 0}%`,
                    }}
                  />
                </div>
                <span className="w-14 text-right text-xs font-bold text-[#F97316] tabular-nums shrink-0">
                  {activeRow.bookedQty} จาน
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="w-24 text-xs font-semibold text-[#64748B] shrink-0">
                  ผู้รอแจ้งเตือน
                </span>
                <div className="flex-1 h-3 bg-white border border-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#64748B] rounded-full"
                    style={{
                      width: `${
                        activeRow.activeInterestedUsers > 0
                          ? Math.max(4, interestSignalWidthPct)
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <span className="w-14 text-right text-xs font-bold text-[#64748B] tabular-nums shrink-0">
                  {activeRow.activeInterestedUsers} คน
                </span>
              </div>
            </div>
          </div>

          {/* Right: Current Quota -> Recommended Trial Quota Transition */}
          <div className="lg:col-span-5 bg-[#FFCC99]/25 border border-[#F97316]/45 rounded-2xl p-5 flex flex-col justify-center space-y-3">
            <p className="text-xs font-bold text-[#F97316]">
              ข้อเสนอปรับจำนวนเปิดรับจองแบบทดลอง
            </p>
            {suggestedIncrease > 0 ? (
              <div className="flex items-center gap-3 flex-wrap">
                <div>
                  <span className="text-xs font-medium text-[#64748B] block">
                    โควตาปัจจุบัน
                  </span>
                  <span className="text-3xl sm:text-4xl font-bold text-[#64748B] tabular-nums">
                    {activeRow.quota}
                  </span>
                </div>
                <ArrowRight className="w-7 h-7 text-[#F97316] shrink-0 mt-3" />
                <div>
                  <span className="text-xs font-bold text-[#0B1729] block">
                    โควตาแนะนำ
                  </span>
                  <span className="text-3xl sm:text-4xl font-bold text-[#0B1729] tabular-nums">
                    {suggestedQuota} จาน
                  </span>
                </div>
              </div>
            ) : (
              <div>
                <span className="text-xs font-medium text-[#64748B] block">
                  โควตาปัจจุบัน
                </span>
                <span className="text-3xl font-bold text-[#0B1729] tabular-nums">
                  {activeRow.quota} จาน
                </span>
              </div>
            )}
            <p className="text-sm text-[#0B1729] font-medium leading-relaxed">
              {suggestedIncrease > 0
                ? `ทดลองเพิ่ม +${suggestedIncrease} จาน เฉพาะเมื่อร้านพร้อมทำเพิ่มได้จริง`
                : `โควตาปัจจุบัน (${activeRow.quota} จาน) ยังเพียงพอต่อยอดจองและผู้สนใจในรอบนี้`}
            </p>
          </div>
        </div>

        {/* Interactive What-If Quota Preview Slider (Zero DB mutations, Zero Gemini calls) */}
        <div className="bg-[#F8FAFC] border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#F97316]" />
              <h4 className="text-sm sm:text-base font-bold text-[#0B1729]">
                ทดลองปรับจำนวนเปิดรับจอง (ตัวอย่างล่วงหน้า — ยังไม่บันทึกลงระบบ)
              </h4>
            </div>
            <span className="text-xs font-medium text-[#64748B] tabular-nums">
              ขั้นต่ำที่อนุญาต {sliderMin} จาน (ตามยอดที่จองแล้ว)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-8 space-y-2">
              <input
                id="slider-trial-quota-preview"
                type="range"
                min={sliderMin}
                max={sliderMax}
                step={1}
                value={Math.min(sliderMax, safePreviewQuota)}
                onChange={(e) => {
                  const val = Math.max(sliderMin, Number(e.target.value));
                  setPreviewQuota(val);
                }}
                aria-label="ทดลองปรับจำนวนเปิดรับจอง"
                className="w-full accent-[#F97316] cursor-pointer"
              />
              <div className="flex justify-between text-xs text-[#64748B] tabular-nums">
                <span>จองแล้ว {sliderMin} จาน</span>
                <span>ปัจจุบัน {activeRow.quota} จาน</span>
                <span>สูงสุดในแถบเลื่อน {sliderMax} จาน</span>
              </div>
            </div>

            <div className="md:col-span-4 flex items-center justify-end gap-2">
              <label
                htmlFor="input-trial-quota-confirm"
                className="text-sm font-semibold text-[#64748B] whitespace-nowrap"
              >
                ทดลองตั้งเป็น:
              </label>
              <input
                id="input-trial-quota-confirm"
                type="number"
                min={sliderMin}
                max={2000}
                value={safePreviewQuota}
                onChange={(e) => {
                  const raw = Math.floor(Number(e.target.value));
                  if (Number.isNaN(raw)) {
                    setPreviewQuota(sliderMin);
                  } else {
                    setPreviewQuota(Math.max(sliderMin, Math.min(2000, raw)));
                  }
                }}
                className="w-24 min-h-[42px] px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-base font-bold text-[#0B1729] tabular-nums text-right"
              />
              <span className="text-sm font-semibold text-[#0B1729]">จาน</span>
            </div>
          </div>

          {/* Live Preview Bar + Hypothetical Value */}
          <div className="space-y-2 pt-2 border-t border-slate-200/80">
            <div className="h-3.5 w-full rounded-full bg-white border border-slate-200 overflow-hidden flex">
              {bookedPreviewPct > 0 && (
                <div
                  className="h-full bg-[#F97316]"
                  style={{ width: `${bookedPreviewPct}%` }}
                  title={`จองแล้ว ${activeRow.bookedQty} จาน`}
                />
              )}
              {baseAvailablePreviewPct > 0 && (
                <div
                  className="h-full bg-[#CBD5E1]"
                  style={{ width: `${baseAvailablePreviewPct}%` }}
                  title="โควตาคงเหลือเดิม"
                />
              )}
              {trialExpansionPct > 0 && (
                <div
                  className="h-full bg-[#FFCC99]"
                  style={{ width: `${trialExpansionPct}%` }}
                  title={`ทดลองเพิ่ม +${additionalTrialQty} จาน`}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="font-semibold text-[#0B1729] tabular-nums">
                ผลลัพธ์จำลอง: โควตา {safePreviewQuota} จาน (จองแล้ว {activeRow.bookedQty} จาน · จะเปิดรับเพิ่มได้อีก {previewRemainingQty} จาน)
              </span>
              {previewDelta < 0 && (
                <span className="font-medium text-[#64748B] tabular-nums">
                  ลดลง {Math.abs(previewDelta)} จานจากโควตาเดิม
                </span>
              )}
            </div>

            {additionalTrialQty > 0 && (
              <p className="text-xs sm:text-sm text-[#0B1729] tabular-nums pt-1">
                มูลค่าการจองเพิ่มสูงสุดตามสมมติฐาน (หากจองเต็มจำนวนที่เพิ่ม):{' '}
                <strong className="font-bold text-[#F97316]">
                  +฿{hypotheticalAdditionalBaht.toLocaleString('th-TH')}
                </strong>{' '}
                <span className="text-[#64748B]">
                  (+{additionalTrialQty} จาน × ฿{unitPriceBaht}) — ตัวเลขสมมติสูงสุดเท่านั้น ไม่ใช่รายได้จริงหรือกำไรสุทธิ
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Grounded Explanation Text */}
        <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-1.5">
          <p className="text-sm sm:text-base text-[#0B1729] leading-relaxed">
            {insight
              ? insight.insightText
              : suggestedIncrease > 0
              ? `รอบ ${activeRow.slotLabel} มียอดจองแล้ว ${activeRow.bookedQty}/${activeRow.quota} จาน และมีผู้สนใจเพิ่มเติม ${activeRow.activeInterestedUsers} คน หากร้านพร้อมทำเพิ่ม สามารถทดลองปรับเป็น ${suggestedQuota} จานได้`
              : `รอบเวลานี้ยังมียอดเปิดรับจองคงเหลือ ${activeRow.availableQty} จาน และมีผู้รอแจ้งเตือน ${activeRow.activeInterestedUsers} คน`}
          </p>
          {insight?.validationNote && (
            <p className="text-xs font-medium text-[#64748B]">{insight.validationNote}</p>
          )}
          <p className="text-xs text-[#64748B]">
            ขอบเขตข้อมูล: วัดเฉพาะช่องทางจองผ่าน KINRAI เท่านั้น ไม่ใช่ยอดขายรวมทั้งร้านและไม่รวมยอด Walk-in
          </p>
        </div>

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 text-sm text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {actionNotice && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-sm font-semibold text-emerald-800 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* Explicit Vendor Confirmation Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {suggestedIncrease > 0 && (
            <button
              id="btn-accept-trial-quota"
              type="button"
              disabled={isApplyingQuota}
              onClick={() => void handleApplyQuota(suggestedQuota)}
              className="min-h-[44px] px-5 py-2.5 bg-[#F97316] hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap"
            >
              {isApplyingQuota ? 'กำลังบันทึก...' : `ใช้คำแนะนำ (${suggestedQuota} จาน)`}
            </button>
          )}

          <button
            id="btn-confirm-preview-quota"
            type="button"
            disabled={isApplyingQuota || safePreviewQuota === activeRow.quota}
            onClick={() => void handleApplyQuota(safePreviewQuota)}
            className="min-h-[44px] px-5 py-2.5 bg-[#0B1729] hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap"
          >
            {isApplyingQuota
              ? 'กำลังบันทึก...'
              : `ยืนยันบันทึกโควตา (${safePreviewQuota} จาน)`}
          </button>

          <button
            type="button"
            onClick={() => {
              setPreviewQuota(activeRow.quota);
              setActionNotice(`คงจำนวนเปิดรับจองเดิมไว้ที่ ${activeRow.quota} จาน`);
            }}
            className="min-h-[44px] px-5 py-2.5 bg-[#F1F5F9] hover:bg-slate-200 text-[#0B1729] text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap"
          >
            คงจำนวนเดิม ({activeRow.quota} จาน)
          </button>
        </div>
      </section>

      {demandDiscoverySection}
    </div>
  );
}
