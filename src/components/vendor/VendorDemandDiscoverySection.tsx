import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { formatThaiServiceDate } from '../../domain/date';
import { MISMATCH_REASON_LABELS_TH } from '../../domain/v6Intent';
import type {
  BusinessOpportunityResponse,
  MismatchReason,
  VendorDemandDiscoverySummary,
} from '../../domain/v6Types';
import {
  fetchV6DemandDiscovery,
  requestBusinessOpportunity,
} from '../../utils/v6Client';
import {
  createClientRequestId,
  formatAiRecoveryErrorMessage,
  isAbortError,
} from '../../utils/aiRequestHelper';

interface VendorDemandDiscoverySectionProps {
  stallId: string;
  serviceDate: string;
  demoEpoch?: number;
  onTryCreateReservationDraft: (menuName: string) => void;
}

const REASON_COLOR_MAP: Record<MismatchReason, string> = {
  NO_MENU: '#F97316',
  BUDGET_MISMATCH: '#0B1729',
  FULLY_BOOKED: '#EA580C',
  PICKUP_TIME_MISMATCH: '#64748B',
  PREFERENCE_MISMATCH: '#94A3B8',
  UNKNOWN: '#CBD5E1',
};

const REASON_SHORT_LABEL_TH: Record<MismatchReason, string> = {
  NO_MENU: 'ยังไม่มีเมนูที่ต้องการ',
  FULLY_BOOKED: 'เมนูเต็มโควตาแล้ว',
  BUDGET_MISMATCH: 'งบประมาณไม่ถึงราคาปัจจุบัน',
  PICKUP_TIME_MISMATCH: 'ช่วงเวลารับไม่ตรง',
  PREFERENCE_MISMATCH: 'ความชอบ/เงื่อนไขไม่ตรง',
  UNKNOWN: 'ไม่ระบุเหตุผลชัดเจน',
};

export default function VendorDemandDiscoverySection({
  stallId,
  serviceDate,
  demoEpoch = 0,
  onTryCreateReservationDraft,
}: VendorDemandDiscoverySectionProps) {
  const [dateFilter, setDateFilter] = useState<'today' | 'all'>('today');
  const [summary, setSummary] = useState<VendorDemandDiscoverySummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedMenuKey, setSelectedMenuKey] = useState<string>('');
  const [opportunity, setOpportunity] = useState<BusinessOpportunityResponse | null>(null);
  const [isAnalyzingOpportunity, setIsAnalyzingOpportunity] = useState<boolean>(false);
  const [opportunityError, setOpportunityError] = useState<string | null>(null);

  const oppAbortRef = useRef<AbortController | null>(null);
  const latestOppSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      oppAbortRef.current?.abort();
    };
  }, []);

  const loadDemandSummary = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchV6DemandDiscovery({
        stallId,
        serviceDate,
        filterServiceDate: dateFilter === 'all' ? 'all' : serviceDate,
        datasetMode: 'synthetic_demo',
      });
      setSummary(res.summary);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลความต้องการที่ยังไม่ได้รับการตอบสนองได้'
      );
    } finally {
      setIsLoading(false);
    }
  }, [stallId, serviceDate, dateFilter]);

  useEffect(() => {
    latestOppSeqRef.current += 1;
    oppAbortRef.current?.abort();
    oppAbortRef.current = null;
    setIsAnalyzingOpportunity(false);
    setOpportunity(null);
    setOpportunityError(null);
    void loadDemandSummary();
  }, [loadDemandSummary, demoEpoch]);

  const topMenus = summary?.topUnavailableMenus || [];

  useEffect(() => {
    if (topMenus.length === 0) {
      setSelectedMenuKey('');
      setOpportunity(null);
      return;
    }
    if (!topMenus.some((m) => m.menuKey === selectedMenuKey)) {
      setSelectedMenuKey(topMenus[0].menuKey);
      setOpportunity(null);
    }
  }, [topMenus, selectedMenuKey]);

  const selectedMenu = useMemo(
    () => topMenus.find((m) => m.menuKey === selectedMenuKey) || topMenus[0] || null,
    [topMenus, selectedMenuKey]
  );

  const handleSelectMenu = (menuKey: string) => {
    latestOppSeqRef.current += 1;
    oppAbortRef.current?.abort();
    oppAbortRef.current = null;
    setIsAnalyzingOpportunity(false);
    setSelectedMenuKey(menuKey);
    setOpportunity(null);
    setOpportunityError(null);
  };

  const handleAnalyzeOpportunity = async () => {
    if (!selectedMenu) return;
    oppAbortRef.current?.abort();
    const controller = new AbortController();
    oppAbortRef.current = controller;
    const reqSeq = ++latestOppSeqRef.current;

    setIsAnalyzingOpportunity(true);
    setOpportunityError(null);
    try {
      const res = await requestBusinessOpportunity(
        {
          stallId,
          menuKey: selectedMenu.menuKey,
          serviceDate,
          filterServiceDate: dateFilter === 'all' ? 'all' : serviceDate,
          datasetMode: 'synthetic_demo',
          clientRequestId: createClientRequestId('opp'),
        },
        { signal: controller.signal }
      );
      if (reqSeq !== latestOppSeqRef.current) return;
      setOpportunity(res);
    } catch (err) {
      if (reqSeq !== latestOppSeqRef.current || isAbortError(err)) return;
      setOpportunityError(
        formatAiRecoveryErrorMessage(
          err,
          'AI วิเคราะห์โอกาสไม่พร้อมใช้งานชั่วคราว สามารถดูตัวเลขจริงและทดลองสร้างรายการเปิดจองได้ตามปกติ'
        )
      );
    } finally {
      if (oppAbortRef.current === controller) {
        oppAbortRef.current = null;
      }
      if (reqSeq === latestOppSeqRef.current) {
        setIsAnalyzingOpportunity(false);
      }
    }
  };

  const reasonBreakdown = summary?.reasonBreakdown || [];
  const unmetSearchCount = summary?.unmetSearchCount ?? 0;

  // Donut geometry for mismatch reasons (strictly sums to unmetSearchCount)
  const donutSize = 160;
  const donutStroke = 20;
  const donutRadius = (donutSize - donutStroke) / 2;
  const donutCircumference = 2 * Math.PI * donutRadius;

  const reasonSegments = useMemo(() => {
    if (unmetSearchCount <= 0) return [];
    let accLen = 0;
    return reasonBreakdown.map((item) => {
      const segLen = (item.count / unmetSearchCount) * donutCircumference;
      const offset = -accLen;
      accLen += segLen;
      return {
        ...item,
        segLen,
        offset,
        color: REASON_COLOR_MAP[item.reason] || '#64748B',
      };
    });
  }, [reasonBreakdown, unmetSearchCount, donutCircumference]);

  const maxUnavailableSearch = Math.max(
    1,
    ...topMenus.map((m) => m.unmetSearchCount)
  );

  // Selected menu budget & pickup if available, otherwise overall unmet distribution
  const activeBudgetBuckets = selectedMenu
    ? selectedMenu.budgetBuckets
    : summary?.overallBudgetDistribution || [];
  const activeStatedBudgetCount = selectedMenu
    ? selectedMenu.statedBudgetCount
    : Math.max(0, unmetSearchCount - (summary?.overallUnknownBudgetCount ?? 0));
  const activeUnknownBudgetCount = selectedMenu
    ? selectedMenu.unknownBudgetCount
    : summary?.overallUnknownBudgetCount ?? 0;

  const activePickupWindows = selectedMenu
    ? selectedMenu.pickupWindows
    : summary?.overallPickupDistribution || [];
  const activeUnknownPickupCount = selectedMenu
    ? selectedMenu.unknownPickupCount
    : summary?.overallUnknownPickupCount ?? 0;

  const dominantBudget =
    [...activeBudgetBuckets].sort((a, b) => b.count - a.count)[0] || null;
  const dominantPickup =
    [...activePickupWindows].sort((a, b) => b.count - a.count)[0] || null;

  return (
    <section
      id="vendor-demand-discovery-section"
      className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6"
    >
      {/* Header + Date Filter + Dataset Scope Disclosure */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Search className="w-5 h-5 text-[#F97316]" />
            <h2 className="text-xl font-bold text-[#0B1729]">
              ความต้องการที่ยังไม่ได้รับการตอบสนอง
            </h2>
          </div>
          <p className="text-sm text-[#64748B]">
            สรุปคำค้นหาจากผู้ช่วย AI นักศึกษาที่ยังไม่พบเมนูหรือเงื่อนไขตรงกับรายการเปิดจองในระบบ (ไม่มีข้อมูลส่วนบุคคล)
          </p>
          {summary && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#64748B] pt-0.5 tabular-nums">
              <span>
                แหล่งข้อมูลสาธิต: ข้อมูลเริ่มต้น {summary.seededDemoEventCount} รายการ · จากการค้นหาจริงในเซสชัน {summary.liveEventCount} รายการ
              </span>
              <span>
                ขอบเขต: ระดับศูนย์อาหาร {summary.campusLevelUnmetCount} · เกี่ยวข้องกับร้านนี้โดยตรง {summary.storeSpecificUnmetCount}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="inline-flex items-center p-1 rounded-xl bg-[#F1F5F9] border border-slate-200"
            role="group"
            aria-label="ตัวกรองช่วงวันที่ค้นหา"
          >
            <button
              id="btn-demand-filter-today"
              type="button"
              onClick={() => setDateFilter('today')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                dateFilter === 'today'
                  ? 'bg-white text-[#0B1729] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0B1729]'
              }`}
            >
              วันนี้ ({formatThaiServiceDate(serviceDate)})
            </button>
            <button
              id="btn-demand-filter-all"
              type="button"
              onClick={() => setDateFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                dateFilter === 'all'
                  ? 'bg-white text-[#0B1729] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0B1729]'
              }`}
            >
              ทั้งหมดที่มี
            </button>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => void loadDemandSummary()}
            className="min-h-[36px] px-3 py-1.5 bg-white hover:bg-[#F8FAFC] border border-slate-200 rounded-xl text-xs font-semibold text-[#0B1729] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#64748B] ${isLoading ? 'animate-spin' : ''}`} />
            <span>อัปเดต</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {isLoading && !summary ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div key={idx} className="h-24 bg-[#F8FAFC] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : !summary || summary.totalProcessedSearches === 0 ? (
        <div className="bg-[#F8FAFC] border border-dashed border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <p className="text-base font-bold text-[#0B1729]">
            ยังไม่มีบันทึกคำค้นหาจากผู้ช่วยนักศึกษาสำหรับช่วงเวลาที่เลือก
          </p>
          <p className="text-sm text-[#64748B]">
            เมื่อนักศึกษาค้นหาอาหารผ่าน AI (หรือเปิด Demo Scenario C ในแถบเครื่องมือสาธิต) ระบบจะสรุปความต้องการที่ยังไม่ถูกตอบสนองที่นี่โดยอัตโนมัติ
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 5 KPI Summary Cards (Never sums search intent with confirmed bookings or waitlist) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-1">
              <p className="text-xs font-semibold text-[#64748B]">คำค้นหาที่ประมวลผล</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#0B1729] tabular-nums">
                {summary.totalProcessedSearches}
              </p>
              <p className="text-[11px] text-[#64748B]">ครั้ง (ไม่รวมรายการจอง)</p>
            </div>

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-1">
              <p className="text-xs font-semibold text-[#64748B]">ค้นหาตรงเมนูที่มี</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#16A34A] tabular-nums">
                {summary.exactMatchCount}
              </p>
              <p className="text-[11px] text-[#64748B]">พบรายการเปิดจองตรงเงื่อนไข</p>
            </div>

            <div className="bg-[#FFCC99]/20 border border-[#F97316]/35 rounded-xl p-4 space-y-1">
              <p className="text-xs font-semibold text-[#0B1729]">ยังไม่ตรงเงื่อนไข</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#F97316] tabular-nums">
                {summary.unmetSearchCount}
              </p>
              <p className="text-[11px] text-[#64748B]">ครั้งที่ยังไม่มีตัวเลือกตรง</p>
            </div>

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-1">
              <p className="text-xs font-semibold text-[#64748B]">สัดส่วนที่ยังไม่ตอบสนอง</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#0B1729] tabular-nums">
                {summary.unmetIntentRatePct}%
              </p>
              <p className="text-[11px] text-[#64748B] tabular-nums">
                {summary.unmetSearchCount}/{summary.totalProcessedSearches} คำค้นหา
              </p>
            </div>

            <div className="col-span-2 sm:col-span-1 bg-[#0B1729] text-white rounded-xl p-4 space-y-1">
              <p className="text-xs font-semibold text-[#FFCC99]">กดแจ้งความสนใจแยกต่างหาก</p>
              <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {summary.explicitInterestCount}
              </p>
              <p className="text-[11px] text-slate-300">
                ยืนยันสนใจเมนู (แยกจากยอดจองและคิวรอ)
              </p>
            </div>
          </div>

          {summary.unmetSearchCount === 0 ? (
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-6 text-center space-y-1">
              <p className="text-base font-bold text-[#16A34A]">
                ทุกคำค้นหาในช่วงเวลานี้พบเมนูเปิดรับจองตรงเงื่อนไขครบถ้วน
              </p>
              <p className="text-sm text-[#64748B]">
                ยังไม่มีความต้องการค้างที่ไม่ตรงกับเมนูเปิดจองในระบบ
              </p>
            </div>
          ) : (
            <>
              {/* Row 1: Chart A (Top Unavailable Menus) + Chart B (Reasons Donut) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Chart A: Top Requested Unavailable Menus */}
                <div className="lg:col-span-7 bg-[#F8FAFC] border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-[#0B1729]">
                        เมนูที่ถูกค้นหาแต่ยังไม่มีเปิดจอง (Top Unavailable Menus)
                      </h3>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        คลิกเลือกเมนูเพื่อดูช่วงงบ เวลารับ และให้ AI สรุปโอกาสเพิ่มเติม (แยกนับคำค้นหากับการกดสนใจ)
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {topMenus.slice(0, 6).map((menu) => {
                      const barWidthPct = Math.round(
                        (menu.unmetSearchCount / maxUnavailableSearch) * 100
                      );
                      const isSelected = selectedMenu?.menuKey === menu.menuKey;
                      return (
                        <button
                          key={menu.menuKey}
                          type="button"
                          onClick={() => handleSelectMenu(menu.menuKey)}
                          className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                            isSelected
                              ? 'bg-white border-[#F97316] shadow-xs'
                              : 'bg-white/70 border-slate-200 hover:bg-white'
                          }`}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-sm sm:text-base font-bold text-[#0B1729]">
                                {menu.menuName}
                              </span>
                              <span className="text-xs text-[#64748B] ml-2">
                                {menu.scope === 'store_specific'
                                  ? '· เกี่ยวข้องกับร้านนี้'
                                  : '· ระดับศูนย์อาหาร'}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-xs font-bold tabular-nums shrink-0">
                              <span className="text-[#F97316]">
                                ค้นหา {menu.unmetSearchCount} ครั้ง
                              </span>
                              {menu.explicitInterestCount > 0 && (
                                <span className="text-[#0B1729]">
                                  · กดสนใจ {menu.explicitInterestCount} ครั้ง
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="h-2.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#F97316] rounded-full"
                              style={{ width: `${Math.max(5, barWidthPct)}%` }}
                            />
                          </div>

                          <p className="text-xs text-[#64748B]">
                            สาเหตุหลัก: {MISMATCH_REASON_LABELS_TH[menu.primaryReason]}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Chart B: Reasons for Unmet Intent Donut (Sums strictly to unmetSearchCount) */}
                <div className="lg:col-span-5 bg-[#F8FAFC] border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-[#0B1729]">
                      สาเหตุที่ยังจับคู่เมนูไม่ได้
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                      จำแนกตามสาเหตุหลัก 1 ข้อต่อ 1 คำค้นหา (รวม {unmetSearchCount} คำค้นหา)
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5">
                    <div className="relative w-[152px] h-[152px] shrink-0 flex items-center justify-center">
                      <svg
                        viewBox={`0 0 ${donutSize} ${donutSize}`}
                        className="w-full h-full -rotate-90"
                        role="img"
                        aria-label={`สัดส่วนสาเหตุที่ไม่พบเมนูตรงเงื่อนไข รวม ${unmetSearchCount} คำค้นหา`}
                      >
                        <circle
                          cx={donutSize / 2}
                          cy={donutSize / 2}
                          r={donutRadius}
                          fill="none"
                          stroke="#E2E8F0"
                          strokeWidth={donutStroke}
                        />
                        {reasonSegments.map((seg) => (
                          <circle
                            key={seg.reason}
                            cx={donutSize / 2}
                            cy={donutSize / 2}
                            r={donutRadius}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth={donutStroke}
                            strokeDasharray={`${seg.segLen} ${donutCircumference}`}
                            strokeDashoffset={seg.offset}
                          />
                        ))}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                        <span className="text-2xl font-bold text-[#0B1729] tabular-nums leading-none">
                          {unmetSearchCount}
                        </span>
                        <span className="text-[11px] font-semibold text-[#64748B] mt-1">
                          คำค้นหา
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 w-full divide-y divide-slate-200/70">
                      {reasonSegments.map((item) => (
                        <div
                          key={item.reason}
                          className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="font-semibold text-[#0B1729] truncate">
                              {REASON_SHORT_LABEL_TH[item.reason]}
                            </span>
                          </div>
                          <span className="font-bold text-[#0B1729] tabular-nums shrink-0">
                            {item.count} ({item.pct}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Chart C (Budget Preferences) + Chart D (Preferred Pickup Windows) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Chart C: Budget Preferences (Explicitly excludes unknown budgets from %) */}
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-[#0B1729]">
                      ช่วงงบประมาณที่นักศึกษาระบุ{' '}
                      {selectedMenu ? `· ${selectedMenu.menuName}` : ''}
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                      คิดสัดส่วนเฉพาะ {activeStatedBudgetCount} คำค้นหาที่ระบุงบประมาณชัดเจน (ไม่รวมคำค้นหาที่ไม่ระบุงบ)
                    </p>
                  </div>

                  {activeBudgetBuckets.length === 0 ? (
                    <p className="text-sm text-[#64748B] py-4">
                      คำค้นหาสำหรับเมนูนี้ยังไม่ได้ระบุช่วงงบประมาณไว้ชัดเจน
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activeBudgetBuckets.map((bucket) => (
                        <div key={bucket.bucketKey} className="space-y-1">
                          <div className="flex items-center justify-between text-xs sm:text-sm">
                            <span className="font-semibold text-[#0B1729]">
                              {bucket.labelTh}
                            </span>
                            <span className="font-bold text-[#0B1729] tabular-nums">
                              {bucket.count} ครั้ง ({bucket.pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0B1729] rounded-full"
                              style={{ width: `${Math.max(5, bucket.pct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-[#64748B] border-t border-slate-200 pt-2.5 tabular-nums">
                    ไม่ระบุงบประมาณแยกต่างหาก: {activeUnknownBudgetCount} คำค้นหา (ไม่นำมาเดาราคา)
                  </p>
                </div>

                {/* Chart D: Preferred Pickup Windows */}
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-[#0B1729]">
                      ช่วงเวลารับอาหารที่ต้องการ{' '}
                      {selectedMenu ? `· ${selectedMenu.menuName}` : ''}
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      แสดงตามข้อมูลเวลาที่นักศึกษาระบุจริงในคำค้นหา
                    </p>
                  </div>

                  {activePickupWindows.length === 0 ? (
                    <p className="text-sm text-[#64748B] py-4">
                      ยังไม่พบการระบุช่วงเวลารับอาหารชัดเจนในคำค้นหาของเมนูนี้
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activePickupWindows.map((win) => (
                        <div key={win.windowKey} className="space-y-1">
                          <div className="flex items-center justify-between text-xs sm:text-sm">
                            <span className="font-semibold text-[#0B1729] tabular-nums">
                              {win.labelTh}
                            </span>
                            <span className="font-bold text-[#F97316] tabular-nums">
                              {win.count} ครั้ง ({win.pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#F97316] rounded-full"
                              style={{ width: `${Math.max(5, win.pct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-[#64748B] border-t border-slate-200 pt-2.5 tabular-nums">
                    ไม่ระบุเวลารับอาหารแยกต่างหาก: {activeUnknownPickupCount} คำค้นหา
                  </p>
                </div>
              </div>

              {/* Opportunity Action Panel: Optional 1 Cached Gemini Call + Try Creating Draft */}
              {selectedMenu && (
                <div
                  id="vendor-business-opportunity-panel"
                  className="bg-[#FFCC99]/20 border border-[#F97316]/45 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-[#F97316]">
                        สรุปโอกาสเมนูใหม่จากความต้องการจริง ·{' '}
                        {selectedMenu.scope === 'store_specific'
                          ? 'เกี่ยวข้องกับร้านนี้'
                          : 'ระดับศูนย์อาหาร'}
                      </p>
                      <h3 className="text-lg font-bold text-[#0B1729] mt-0.5 tabular-nums">
                        {selectedMenu.menuName}: ค้นหาไม่พบ {selectedMenu.unmetSearchCount} ครั้ง
                        {selectedMenu.explicitInterestCount > 0
                          ? ` · กดแจ้งความสนใจ ${selectedMenu.explicitInterestCount} ครั้ง`
                          : ''}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        id="btn-request-business-opportunity"
                        type="button"
                        disabled={isAnalyzingOpportunity}
                        onClick={() => void handleAnalyzeOpportunity()}
                        className="min-h-[42px] px-4 py-2 bg-[#0B1729] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-xl flex items-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        {isAnalyzingOpportunity ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#FFCC99]" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-[#FFCC99]" />
                        )}
                        <span>ให้ AI วิเคราะห์โอกาส</span>
                      </button>

                      <button
                        id="btn-try-create-reservation-draft"
                        type="button"
                        onClick={() => onTryCreateReservationDraft(selectedMenu.menuName)}
                        className="min-h-[42px] px-4 py-2 bg-[#F97316] hover:bg-orange-600 text-white text-sm font-semibold rounded-xl flex items-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>ทดลองสร้างรายการเปิดจอง</span>
                      </button>
                    </div>
                  </div>

                  {/* Grounded Summary Copy (Rule-based immediately, replaced by cached Gemini summary on click) */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0B1729]">
                        {opportunity
                          ? opportunity.source === 'gemini'
                            ? 'สรุปโอกาสโดย Gemini AI (สร้างใหม่)'
                            : opportunity.source === 'gemini_cached'
                            ? 'สรุปโอกาสโดย Gemini AI (จากแคช)'
                            : 'สรุปตามเกณฑ์ตัวเลขจริง (Rule-based Fallback)'
                          : 'สรุปข้อเท็จจริงเบื้องต้นจากคำค้นหา (ไม่ใช้โควตา AI)'}
                      </span>
                    </div>

                    <p id="business-opportunity-insight-text" className="text-sm text-[#0B1729] leading-relaxed tabular-nums">
                      {opportunity
                        ? opportunity.insightText
                        : `เมนู "${selectedMenu.menuName}" มีคำค้นหาที่ยังไม่พบรายการเปิดจอง ${selectedMenu.unmetSearchCount} ครั้ง` +
                          (dominantBudget && selectedMenu.statedBudgetCount > 0
                            ? ` โดย ${dominantBudget.count} จาก ${selectedMenu.statedBudgetCount} คำค้นหาที่ระบุงบอยู่ในช่วง ${dominantBudget.labelTh}`
                            : '') +
                          (dominantPickup
                            ? ` และช่วงเวลาที่พบบ่อยคือ ${dominantPickup.labelTh}`
                            : '') +
                          ` — หากร้านทำเมนูนี้ได้ สามารถกด "ทดลองสร้างรายการเปิดจอง" เพื่อระบุราคา จำนวน และเวลาเองก่อนเปิดจองจริง`}
                    </p>

                    {opportunity?.validationNote && (
                      <p className="text-xs font-medium text-[#64748B]">
                        {opportunity.validationNote}
                      </p>
                    )}

                    <p className="text-xs text-[#64748B]">
                      หมายเหตุ: ตัวเลขนี้สะท้อนคำค้นหาและความสนใจใน KINRAI เท่านั้น ไม่ใช่ยอดจองยืนยัน กำไร หรือคำสั่งเปิดขายอัตโนมัติ
                    </p>
                  </div>

                  {opportunityError && (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs sm:text-sm text-red-700 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{opportunityError}</span>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
