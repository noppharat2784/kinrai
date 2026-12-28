import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Lock,
  Unlock,
  Clock,
  Edit3,
  Plus,
  Loader2,
  ArrowRight,
  FileEdit,
  RefreshCw,
} from 'lucide-react';
import { formatThaiServiceDate } from '../domain/date';
import { satangToBaht, bahtToSatang } from '../domain/v6Reservation';
import type {
  V6ReservationStatus,
  VendorDashboardSummary,
  VendorDraftAssistantResponse,
} from '../domain/v6Types';
import {
  fetchV6Meta,
  fetchV6VendorSummary,
  publishV6OfferAndSlot,
  updateV6ReservationStatusApi,
  updateV6SlotQuotaStatus,
  V6CatalogMenuInfo,
  V6StallInfo,
} from '../utils/v6Client';
import VendorAiSetupBox from './VendorAiSetupBox';
import VendorPhase2InsightPanel from './VendorPhase2InsightPanel';
import {
  computeDonutBreakdown,
  computeFulfillmentBreakdown,
  computePickupWindowBars,
  getRowOperationalState,
  groupKitchenPreparationWindows,
  groupRowsByMenu,
  SlotOperationalState,
} from './vendor/vendorMetrics';
import {
  FulfillmentStatusBar,
  PickupSlotBarChart,
  ReservationUtilizationDonut,
} from './vendor/VendorVisualCharts';

export type VendorSectionTab = 'today' | 'open' | 'prepare' | 'insights';

interface VendorReservationDashboardProps {
  activeTab: VendorSectionTab;
  onChangeTab: (tab: VendorSectionTab) => void;
  demoEpoch?: number;
  onDemoStateChanged?: () => void;
}

const SLOT_STATE_LABEL: Record<
  SlotOperationalState,
  { text: string; className: string }
> = {
  open: { text: 'เปิดรับจอง', className: 'text-[#16A34A]' },
  full: { text: 'เต็มแล้ว', className: 'text-[#F97316]' },
  closed: { text: 'ปิดรับชั่วคราว', className: 'text-red-700' },
  expired: { text: 'หมดเวลาจอง', className: 'text-[#64748B]' },
  zero_quota: { text: 'ยังไม่ตั้งโควตา', className: 'text-[#64748B]' },
};

export default function VendorReservationDashboard({
  activeTab,
  onChangeTab,
  demoEpoch = 0,
  onDemoStateChanged,
}: VendorReservationDashboardProps) {
  const [stalls, setStalls] = useState<V6StallInfo[]>([]);
  const [catalog, setCatalog] = useState<V6CatalogMenuInfo[]>([]);
  const [stallId, setStallId] = useState<string>('stall_1');
  const [serviceDate, setServiceDate] = useState<string>('');
  const [summary, setSummary] = useState<VendorDashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Structured Offer & Slot Draft State (empty until actual Gemini response or explicit manual entry)
  const [selectedMenuItemId, setSelectedMenuItemId] = useState<string>('menu_v6_kaprao_kai');
  const [menuName, setMenuName] = useState<string>('');
  const [priceBaht, setPriceBaht] = useState<string>('');
  const [quotaInput, setQuotaInput] = useState<string>('');
  const [pickupStart, setPickupStart] = useState<string>('');
  const [pickupEnd, setPickupEnd] = useState<string>('');
  const [isEditingDraftFields, setIsEditingDraftFields] = useState<boolean>(false);
  const [hasAiDraft, setHasAiDraft] = useState<boolean>(false);
  const [isManualEntryMode, setIsManualEntryMode] = useState<boolean>(false);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);

  // Inline slot quota editor state
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});
  const [busySlotId, setBusySlotId] = useState<string | null>(null);
  const [busyResId, setBusyResId] = useState<string | null>(null);

  // Kitchen display filter state
  const [selectedKitchenWindow, setSelectedKitchenWindow] = useState<string>('all');
  const [kitchenQueueFilter, setKitchenQueueFilter] = useState<
    'all' | 'actionable' | 'completed'
  >('all');

  const loadMetaAndSummary = useCallback(
    async (targetStallId?: string, targetDate?: string) => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const meta = await fetchV6Meta();
        setStalls(meta.stalls);
        setCatalog(meta.catalog);

        const resolvedStallId = targetStallId || stallId || 'stall_1';
        const resolvedDate = targetDate || meta.activeDemoServiceDate;
        setServiceDate(resolvedDate);

        const res = await fetchV6VendorSummary({
          stallId: resolvedStallId,
          serviceDate: resolvedDate,
          datasetMode: 'synthetic_demo',
        });
        setSummary(res.summary);

        const nextDrafts: Record<string, string> = {};
        res.summary.rows.forEach((row) => {
          nextDrafts[row.slotId] = String(row.quota);
        });
        setQuotaDrafts(nextDrafts);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลร้านค้าได้');
      } finally {
        setIsLoading(false);
      }
    },
    [stallId]
  );

  useEffect(() => {
    setHasAiDraft(false);
    setIsManualEntryMode(false);
    setIsEditingDraftFields(false);
    setSelectedKitchenWindow('all');
    setKitchenQueueFilter('all');
    setStatusNotice(null);
    setErrorMsg(null);
    void loadMetaAndSummary();
  }, [loadMetaAndSummary, demoEpoch]);

  const stallCatalog = catalog.filter((m) => m.stallId === stallId);

  const handleSelectCatalogMenu = (menuId: string) => {
    setSelectedMenuItemId(menuId);
    if (menuId === '__custom__') {
      setMenuName('');
      return;
    }
    const found = stallCatalog.find((m) => m.menuItemId === menuId);
    if (found) {
      setMenuName(found.menuName);
      setPriceBaht(String(satangToBaht(found.defaultPriceSatang)));
    }
  };

  const handleEnterManualMode = () => {
    const firstMenu = stallCatalog[0];
    setSelectedMenuItemId(firstMenu?.menuItemId || '__custom__');
    setMenuName(firstMenu?.menuName || '');
    setPriceBaht(firstMenu ? String(satangToBaht(firstMenu.defaultPriceSatang)) : '45');
    setQuotaInput('20');
    setPickupStart('12:00');
    setPickupEnd('12:10');
    setHasAiDraft(false);
    setIsManualEntryMode(true);
    setIsEditingDraftFields(true);
    setStatusNotice(null);
  };

  const handleTryCreateDraftFromDemand = (targetMenuName: string) => {
    const cleanName = targetMenuName.trim();
    const matchedCatalog = stallCatalog.find(
      (m) => m.menuName.trim().toLowerCase() === cleanName.toLowerCase()
    );
    setSelectedMenuItemId(matchedCatalog?.menuItemId || '__custom__');
    // Pre-fill ONLY menu name; never invent price, quota, or pickup window
    setMenuName(cleanName);
    setPriceBaht('');
    setQuotaInput('');
    setPickupStart('');
    setPickupEnd('');
    setHasAiDraft(false);
    setIsManualEntryMode(true);
    setIsEditingDraftFields(true);
    setErrorMsg(null);
    setStatusNotice(
      `นำชื่อเมนู "${cleanName}" มาเติมในแบบร่างแล้ว กรุณาระบุราคา จำนวนเปิดรับจอง และช่วงเวลารับอาหารเองก่อนกดยืนยัน`
    );
    onChangeTab('open');
    setTimeout(() => {
      document
        .getElementById('vendor-publish-offer-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleAiUnavailableFallback = () => {
    if (!menuName.trim()) {
      handleEnterManualMode();
      return;
    }
    setHasAiDraft(false);
    setIsManualEntryMode(true);
    setIsEditingDraftFields(true);
  };

  const handleApplyAiDraft = (
    draft: NonNullable<VendorDraftAssistantResponse['draft']>,
    warnings: string[]
  ) => {
    if (draft.menuItemId) {
      setSelectedMenuItemId(draft.menuItemId);
    } else {
      setSelectedMenuItemId('__custom__');
    }
    setMenuName(draft.menuName || '');
    setPriceBaht(draft.priceSatang !== null ? String(satangToBaht(draft.priceSatang)) : '');
    setQuotaInput(draft.quota !== null ? String(draft.quota) : '');
    if (draft.serviceDate) setServiceDate(draft.serviceDate);
    setPickupStart(draft.pickupStart || '');
    setPickupEnd(draft.pickupEnd || '');
    setHasAiDraft(true);
    setIsManualEntryMode(false);
    setIsEditingDraftFields(warnings.length > 0);
    setStatusNotice(
      warnings.length > 0
        ? 'กรุณาตรวจสอบและแก้ไขข้อมูลก่อนกด "ยืนยันและเปิดรับจอง"'
        : 'AI แปลงรายการเรียบร้อยแล้ว ตรวจสอบข้อมูลด้านขวาและกด "ยืนยันและเปิดรับจอง"'
    );
  };

  const handlePublishOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPublishing) return;
    setIsPublishing(true);
    setErrorMsg(null);
    setStatusNotice(null);

    try {
      const priceNum = Number(priceBaht);
      const quotaNum = Math.floor(Number(quotaInput));
      if (!menuName.trim()) {
        throw new Error('กรุณาระบุชื่อเมนูอาหาร');
      }
      if (!Number.isFinite(priceNum) || priceNum < 0) {
        throw new Error('กรุณาระบุราคาต่อจานที่ถูกต้อง');
      }
      if (!Number.isInteger(quotaNum) || quotaNum <= 0) {
        throw new Error('จำนวนเปิดรับจองต้องมากกว่า 0');
      }
      if (!pickupStart || !pickupEnd) {
        throw new Error('กรุณาระบุช่วงเวลารับอาหาร');
      }

      const res = await publishV6OfferAndSlot({
        stallId,
        menuItemId: selectedMenuItemId === '__custom__' ? null : selectedMenuItemId,
        menuName: menuName.trim(),
        priceSatang: bahtToSatang(priceNum),
        serviceDate,
        startTime: pickupStart,
        endTime: pickupEnd,
        quota: quotaNum,
        offerStatus: 'published',
        datasetMode: 'synthetic_demo',
      });

      setStatusNotice(
        `เปิดรับจอง "${res.offer.menuName}" จำนวน ${res.slot.quota} จาน (${res.slot.label}) รอบวันที่ ${formatThaiServiceDate(serviceDate)} เรียบร้อยแล้ว`
      );
      setHasAiDraft(false);
      setIsManualEntryMode(false);
      setIsEditingDraftFields(false);
      await loadMetaAndSummary(stallId, serviceDate);
      onDemoStateChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถเปิดรับจองรายการอาหารได้');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSaveQuota = async (slotId: string) => {
    const rawVal = Number(quotaDrafts[slotId]);
    setBusySlotId(slotId);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await updateV6SlotQuotaStatus({
        slotId,
        stallId,
        quota: rawVal,
      });
      setStatusNotice(
        `บันทึกจำนวนเปิดรับจองเป็น ${res.slot.quota} จานแล้ว` +
          (res.notifiedWaitlistCount > 0
            ? ` (แจ้งเตือนผู้รอ ${res.notifiedWaitlistCount} คนแล้ว)`
            : '')
      );
      await loadMetaAndSummary(stallId, serviceDate);
      onDemoStateChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถแก้ไขจำนวนเปิดรับจองได้');
    } finally {
      setBusySlotId(null);
    }
  };

  const handleToggleSlotStatus = async (slotId: string, nextStatus: 'open' | 'closed') => {
    setBusySlotId(slotId);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      await updateV6SlotQuotaStatus({
        slotId,
        stallId,
        status: nextStatus,
      });
      setStatusNotice(
        nextStatus === 'closed'
          ? 'ปิดรับจองเพิ่มในรอบนี้แล้ว (รายการจองเดิมยังคงอยู่)'
          : 'เปิดรับจองรอบเวลานี้อีกครั้งแล้ว'
      );
      await loadMetaAndSummary(stallId, serviceDate);
      onDemoStateChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนสถานะรอบเวลาได้');
    } finally {
      setBusySlotId(null);
    }
  };

  const handleReservationStatusAction = async (
    reservationId: string,
    nextStatus: V6ReservationStatus
  ) => {
    setBusyResId(reservationId);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const statusLabelMap: Record<V6ReservationStatus, string> = {
        confirmed: 'ต้องเตรียม',
        ready: 'พร้อมรับ',
        collected: 'รับอาหารแล้ว',
        cancelled: 'ยกเลิก',
        no_show: 'ไม่มารับ',
      };
      const res = await updateV6ReservationStatusApi({
        reservationId,
        stallId,
        status: nextStatus,
      });
      setStatusNotice(
        `อัปเดตรายการ ${res.reservation.referenceCode} เป็น "${statusLabelMap[nextStatus]}" แล้ว`
      );
      await loadMetaAndSummary(stallId, serviceDate);
      onDemoStateChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะได้');
    } finally {
      setBusyResId(null);
    }
  };

  // Derived visual & operational metrics strictly from backend summary
  const donutBreakdown = useMemo(() => computeDonutBreakdown(summary), [summary]);
  const pickupWindowBars = useMemo(
    () => computePickupWindowBars(summary?.rows || []),
    [summary]
  );
  const fulfillmentBreakdown = useMemo(
    () => computeFulfillmentBreakdown(summary),
    [summary]
  );
  const menuGroups = useMemo(
    () => groupRowsByMenu(summary?.rows || []),
    [summary]
  );
  const kitchenWindows = useMemo(
    () =>
      groupKitchenPreparationWindows(
        summary?.rows || [],
        summary?.reservations || []
      ),
    [summary]
  );

  const visibleKitchenWindows = useMemo(() => {
    if (selectedKitchenWindow === 'all') return kitchenWindows;
    return kitchenWindows.filter((w) => w.windowKey === selectedKitchenWindow);
  }, [kitchenWindows, selectedKitchenWindow]);

  const visibleKitchenReservations = useMemo(() => {
    const base = visibleKitchenWindows.flatMap((w) => w.reservations);
    const filtered = base.filter((res) => {
      if (kitchenQueueFilter === 'actionable') {
        return res.status === 'confirmed' || res.status === 'ready';
      }
      if (kitchenQueueFilter === 'completed') {
        return (
          res.status === 'collected' ||
          res.status === 'cancelled' ||
          res.status === 'no_show'
        );
      }
      return true;
    });
    return filtered.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [visibleKitchenWindows, kitchenQueueFilter]);

  const totalQuota = summary?.totalPublishedQuota ?? 0;
  const totalBooked = summary?.totalAllocatedQty ?? 0;
  const totalAvailable = summary?.totalAvailableQty ?? 0;
  const totalUndelivered = summary?.outstandingConfirmedAndReadyQty ?? 0;
  const bookedPercent = donutBreakdown.allocatedPct;

  const statusThaiLabel: Record<V6ReservationStatus, string> = {
    confirmed: 'ต้องเตรียม',
    ready: 'พร้อมรับ',
    collected: 'รับอาหารแล้ว',
    cancelled: 'ยกเลิก',
    no_show: 'ไม่มารับ',
  };

  const formattedServiceDate = formatThaiServiceDate(serviceDate);
  const activeStep = isAnalyzingAi
    ? 2
    : hasAiDraft || isManualEntryMode
    ? 2
    : 1;

  // Shared Side-by-Side AI Workspace (LEFT: Natural Language Instruction, RIGHT: Structured Draft + Confirmation)
  const renderAiSideBySideWorkspace = () => (
    <section
      id="vendor-ai-workspace"
      className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5"
    >
      {/* Clear 3-Step Visual Progression */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm font-bold">
          <span
            className={`px-3 py-1.5 rounded-lg ${
              activeStep === 1
                ? 'bg-[#0B1729] text-white'
                : 'bg-[#FFCC99]/40 text-[#0B1729]'
            }`}
          >
            01 บอกความต้องการ
          </span>
          <ArrowRight className="w-4 h-4 text-[#64748B]" />
          <span
            className={`px-3 py-1.5 rounded-lg ${
              hasAiDraft || isManualEntryMode
                ? 'bg-[#0B1729] text-white'
                : 'bg-[#F1F5F9] text-[#64748B]'
            }`}
          >
            02 ตรวจสอบรายการ
          </span>
          <ArrowRight className="w-4 h-4 text-[#64748B]" />
          <span
            className={`px-3 py-1.5 rounded-lg ${
              hasAiDraft || isManualEntryMode
                ? 'bg-[#F97316] text-white'
                : 'bg-[#F1F5F9] text-[#64748B]'
            }`}
          >
            03 ยืนยันและเปิดรับจอง
          </span>
        </div>
      </div>

      {/* Desktop Side-by-Side Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* LEFT — Natural Language Instruction */}
        <div className="lg:col-span-5 bg-[#F8FAFC] rounded-2xl p-4 sm:p-5">
          <VendorAiSetupBox
            stallId={stallId}
            stallName={summary?.stallName || 'ครัวเจ๊สมศรี อาหารตามสั่ง'}
            resetToken={demoEpoch}
            onAnalyzingChange={setIsAnalyzingAi}
            onAiUnavailable={handleAiUnavailableFallback}
            onApplyDraft={handleApplyAiDraft}
          />
        </div>

        {/* RIGHT — Structured Reservation Draft */}
        <div className="lg:col-span-7 flex flex-col">
          {isAnalyzingAi ? (
            <div className="flex-1 bg-[#F8FAFC] rounded-2xl p-6 flex flex-col items-center justify-center text-center space-y-3 min-h-[260px]">
              <Loader2 className="w-8 h-8 text-[#F97316] animate-spin" />
              <div className="space-y-1">
                <p className="text-base font-bold text-[#0B1729]">
                  กำลังแปลงคำสั่งเป็นรายการจอง...
                </p>
                <p className="text-sm text-[#64748B]">
                  ระบบกำลังแยกชื่อเมนู ราคา จำนวนเปิดรับจอง และเวลารับอาหาร
                </p>
              </div>
            </div>
          ) : !hasAiDraft && !isManualEntryMode ? (
            <div className="flex-1 bg-[#F8FAFC] border border-dashed border-slate-300 rounded-2xl p-6 flex flex-col items-center justify-center text-center space-y-4 min-h-[260px]">
              <div className="space-y-1.5 max-w-md">
                <span className="inline-block text-xs font-bold text-[#64748B]">
                  02 ตรวจสอบรายการ · 03 ยืนยันและเปิดรับจอง
                </span>
                <h4 className="text-lg font-bold text-[#0B1729]">
                  รายการเปิดจองจะปรากฏที่นี่หลัง AI วิเคราะห์เสร็จ
                </h4>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  กดปุ่ม “สร้างรายการด้วย AI” ทางด้านซ้าย เพื่อให้ระบบสร้างข้อมูลเมนู ราคา
                  จำนวน และช่วงเวลารับอาหารสำหรับตรวจสอบก่อนเปิดรับจอง
                </p>
              </div>

              <button
                type="button"
                onClick={handleEnterManualMode}
                className="min-h-[42px] px-4 py-2 bg-white hover:bg-[#F1F5F9] border border-slate-300 rounded-xl text-sm font-semibold text-[#0B1729] flex items-center gap-2 cursor-pointer"
              >
                <FileEdit className="w-4 h-4 text-[#64748B]" />
                <span>กรอกรายการด้วยตนเอง</span>
              </button>
            </div>
          ) : (
            <form
              id="vendor-publish-offer-form"
              onSubmit={(e) => void handlePublishOffer(e)}
              className="flex-1 bg-white border-2 border-[#F97316]/40 rounded-2xl p-5 space-y-5 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-block text-xs font-bold text-[#F97316]">
                      02 ตรวจสอบรายการ
                    </span>
                    <h4 className="text-lg font-bold text-[#0B1729]">
                      {hasAiDraft ? 'แบบร่างรายการจาก Gemini AI' : 'สร้างรายการเปิดรับจอง'}
                    </h4>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsEditingDraftFields((prev) => !prev)}
                    className="min-h-[40px] px-3.5 py-1.5 bg-[#F1F5F9] hover:bg-slate-200 text-[#0B1729] text-sm font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>{isEditingDraftFields ? 'ซ่อนช่องแก้ไข' : 'แก้ไขข้อมูล'}</span>
                  </button>
                </div>

                {/* Structured Preview Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#F8FAFC] rounded-xl p-4">
                  <div className="col-span-2 sm:col-span-1">
                    <p className="text-xs font-medium text-[#64748B]">เมนูอาหาร</p>
                    <p className="text-base font-bold text-[#0B1729] mt-0.5">
                      {menuName || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">ราคา</p>
                    <p className="text-base font-bold text-[#F97316] tabular-nums mt-0.5">
                      {priceBaht ? `${priceBaht} บาท` : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">จำนวนเปิดรับจอง</p>
                    <p className="text-base font-bold text-[#0B1729] tabular-nums mt-0.5">
                      {quotaInput ? `${quotaInput} จาน` : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">วันที่ให้บริการ</p>
                    <p className="text-sm font-bold text-[#0B1729] mt-0.5">
                      {formatThaiServiceDate(serviceDate)}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-xs font-medium text-[#64748B]">ช่วงเวลารับอาหาร</p>
                    <p className="text-base font-bold text-[#0B1729] tabular-nums mt-0.5">
                      {pickupStart && pickupEnd ? `${pickupStart}–${pickupEnd}` : '-'}
                    </p>
                  </div>
                </div>

                {/* Editable Inputs */}
                {isEditingDraftFields && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="text-xs font-semibold text-[#64748B] block mb-1">
                        เลือกจากเมนูร้าน
                      </label>
                      <select
                        id="select-vendor-catalog-menu"
                        value={selectedMenuItemId}
                        onChange={(e) => handleSelectCatalogMenu(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 bg-[#F1F5F9] border border-slate-200 rounded-xl text-sm font-medium text-[#0B1729]"
                      >
                        {stallCatalog.map((m) => (
                          <option key={m.menuItemId} value={m.menuItemId}>
                            {m.menuName} ({satangToBaht(m.defaultPriceSatang)} บาท)
                          </option>
                        ))}
                        <option value="__custom__">+ ระบุชื่อเมนูใหม่</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-[#64748B] block mb-1">
                        เมนูอาหาร
                      </label>
                      <input
                        id="input-vendor-menu-name"
                        type="text"
                        required
                        value={menuName}
                        onChange={(e) => setMenuName(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 bg-[#F1F5F9] border border-slate-200 rounded-xl text-sm font-medium text-[#0B1729]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-[#64748B] block mb-1">
                        ราคา (บาท)
                      </label>
                      <input
                        id="input-vendor-price-baht"
                        type="number"
                        min={0}
                        max={10000}
                        step="1"
                        required
                        value={priceBaht}
                        onChange={(e) => setPriceBaht(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 bg-[#F1F5F9] border border-slate-200 rounded-xl text-sm font-medium text-[#0B1729] tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-[#64748B] block mb-1">
                        จำนวนเปิดรับจอง (จาน)
                      </label>
                      <input
                        id="input-vendor-quota"
                        type="number"
                        min={1}
                        max={2000}
                        required
                        value={quotaInput}
                        onChange={(e) => setQuotaInput(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 bg-[#F1F5F9] border border-slate-200 rounded-xl text-sm font-medium text-[#0B1729] tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-[#64748B] block mb-1">
                        วันที่ให้บริการ
                      </label>
                      <input
                        id="input-vendor-service-date"
                        type="date"
                        required
                        value={serviceDate}
                        onChange={(e) => {
                          setServiceDate(e.target.value);
                          void loadMetaAndSummary(stallId, e.target.value);
                        }}
                        className="w-full min-h-[42px] px-3 py-2 bg-[#F1F5F9] border border-slate-200 rounded-xl text-sm font-medium text-[#0B1729] tabular-nums"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs font-semibold text-[#64748B] block mb-1">
                          เริ่มรับอาหาร
                        </label>
                        <input
                          id="input-vendor-start-time"
                          type="time"
                          required
                          value={pickupStart}
                          onChange={(e) => setPickupStart(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 bg-[#F1F5F9] border border-slate-200 rounded-xl text-sm font-medium text-[#0B1729] tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[#64748B] block mb-1">
                          ถึงเวลา
                        </label>
                        <input
                          id="input-vendor-end-time"
                          type="time"
                          required
                          value={pickupEnd}
                          onChange={(e) => setPickupEnd(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 bg-[#F1F5F9] border border-slate-200 rounded-xl text-sm font-medium text-[#0B1729] tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Step 03 Explicit Vendor Confirmation */}
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-bold text-[#64748B]">
                  03 ยืนยันและเปิดรับจอง
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setHasAiDraft(false);
                      setIsManualEntryMode(false);
                      setIsEditingDraftFields(false);
                    }}
                    className="min-h-[44px] px-4 py-2 bg-[#F1F5F9] hover:bg-slate-200 text-[#0B1729] text-sm font-semibold rounded-xl cursor-pointer"
                  >
                    ล้างแบบร่าง
                  </button>
                  <button
                    id="btn-vendor-publish-offer"
                    type="submit"
                    disabled={isPublishing}
                    className="min-h-[44px] px-5 py-2.5 bg-[#F97316] hover:bg-orange-600 disabled:opacity-50 text-white text-sm sm:text-base font-semibold rounded-xl flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isPublishing ? 'กำลังบันทึก...' : 'ยืนยันและเปิดรับจอง'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );

  return (
    <div id="vendor-reservation-dashboard" className="space-y-6 text-[#0B1729]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1729] tracking-tight">
            {summary?.stallName || 'ครัวเจ๊สมศรี อาหารตามสั่ง'}
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            รอบวันที่ {formattedServiceDate} · โควตาจองล่วงหน้าแยกจากหน้าร้านปกติ
            {summary?.datasetMode === 'synthetic_demo'
              ? ' · ข้อมูลสาธิต (Synthetic Demo)'
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            id="select-v6-vendor-stall"
            value={stallId}
            onChange={(e) => {
              const next = e.target.value;
              setStallId(next);
              setHasAiDraft(false);
              setIsManualEntryMode(false);
              setIsEditingDraftFields(false);
              setSelectedKitchenWindow('all');
              void loadMetaAndSummary(next, serviceDate);
            }}
            className="min-h-[44px] px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-[#0B1729]"
          >
            {stalls.map((s) => (
              <option key={s.stallId} value={s.stallId}>
                {s.stallName}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => void loadMetaAndSummary(stallId, serviceDate)}
            aria-label="รีเฟรชข้อมูลร้านค้า"
            className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-[#F8FAFC] border border-slate-200 rounded-xl text-sm font-semibold text-[#0B1729] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 text-[#64748B] ${isLoading ? 'animate-spin' : ''}`} />
            <span>รีเฟรช</span>
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm font-medium text-red-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadMetaAndSummary(stallId, serviceDate)}
            className="px-3 py-1.5 bg-white border border-red-200 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            ลองโหลดใหม่
          </button>
        </div>
      )}

      {statusNotice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* TAB: PAGE 01 — TODAY OVERVIEW */}
      {activeTab === 'today' && (
        <div className="space-y-6">
          {/* Four Primary KPIs from VendorDashboardSummary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-1">
              <p className="text-sm font-semibold text-[#64748B]">จำนวนเปิดรับจอง</p>
              <p className="text-3xl sm:text-4xl font-bold text-[#0B1729] tabular-nums">
                {totalQuota} <span className="text-base font-medium text-[#64748B]">จาน</span>
              </p>
              <p className="text-xs text-[#64748B] tabular-nums">
                จาก {summary?.rows.length ?? 0} รอบเวลาที่เปิดวันนี้
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold text-[#64748B]">จองแล้ว</p>
                {totalQuota > 0 && (
                  <span className="text-xs font-bold text-[#F97316] tabular-nums">
                    {bookedPercent}%
                  </span>
                )}
              </div>
              <p className="text-3xl sm:text-4xl font-bold text-[#F97316] tabular-nums">
                {totalBooked} <span className="text-base font-medium text-[#64748B]">จาน</span>
              </p>
              <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                <div className="h-full bg-[#F97316]" style={{ width: `${bookedPercent}%` }} />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-1">
              <p className="text-sm font-semibold text-[#64748B]">ยังจองได้</p>
              <p className="text-3xl sm:text-4xl font-bold text-[#16A34A] tabular-nums">
                {totalAvailable} <span className="text-base font-medium text-[#64748B]">จาน</span>
              </p>
              <p className="text-xs text-[#64748B] tabular-nums">
                {donutBreakdown.closedOrExpiredRemainingQty > 0
                  ? `เปิดอยู่ ${donutBreakdown.openRemainingQty} · ปิด/หมดเวลา ${donutBreakdown.closedOrExpiredRemainingQty}`
                  : (summary?.totalActiveInterestedUsers ?? 0) > 0
                  ? `รอแจ้งเตือนเพิ่มเติม ${summary?.totalActiveInterestedUsers} คน`
                  : 'คงเหลือพร้อมเปิดจอง'}
              </p>
            </div>

            <div className="bg-[#0B1729] text-white rounded-2xl p-4 sm:p-5 space-y-1">
              <p className="text-sm font-semibold text-[#FFCC99]">ยังไม่ส่งมอบ</p>
              <p className="text-3xl sm:text-4xl font-bold text-white tabular-nums">
                {totalUndelivered}{' '}
                <span className="text-base font-medium text-slate-300">จาน</span>
              </p>
              <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
                <span className="text-xs text-slate-300 tabular-nums">
                  ต้องเตรียม {fulfillmentBreakdown.confirmedQty} · พร้อมรับ {fulfillmentBreakdown.readyQty}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeTab('prepare')}
                  className="text-xs font-semibold text-[#FFCC99] hover:underline cursor-pointer whitespace-nowrap"
                >
                  หน้าครัว →
                </button>
              </div>
            </div>
          </div>

          {/* Visual Intelligence Row: Donut Chart + Chronological Pickup Slot Bar Chart */}
          {isLoading && !summary ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 h-64 bg-white border border-slate-200 rounded-2xl animate-pulse" />
              <div className="lg:col-span-7 h-64 bg-white border border-slate-200 rounded-2xl animate-pulse" />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-5 flex flex-col [&>*]:flex-1">
                <ReservationUtilizationDonut
                  breakdown={donutBreakdown}
                  onGoToOpenTab={() => onChangeTab('open')}
                />
              </div>
              <div className="lg:col-span-7 flex flex-col [&>*]:flex-1">
                <PickupSlotBarChart buckets={pickupWindowBars} />
              </div>
            </div>
          )}

          {/* Fulfillment Status Bar */}
          <FulfillmentStatusBar
            fulfillment={fulfillmentBreakdown}
            onGoToPrepareTab={() => onChangeTab('prepare')}
          />

          {/* Prominent Vendor AI Assistant */}
          {renderAiSideBySideWorkspace()}

          {/* Quick Operational Lists & Shortcuts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#0B1729]">อาหารที่ต้องทำตามรอบ</h2>
                <button
                  type="button"
                  onClick={() => onChangeTab('prepare')}
                  className="text-sm font-semibold text-[#F97316] hover:underline cursor-pointer whitespace-nowrap"
                >
                  จัดการคิวทั้งหมด
                </button>
              </div>

              {kitchenWindows.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  ยังไม่มีรายการจองที่ต้องเตรียมสำหรับรอบวันที่ {formattedServiceDate}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {kitchenWindows.map((group) => (
                    <div key={group.windowKey} className="py-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-[#64748B] tabular-nums">
                        <span>รับอาหาร {group.slotLabel} น.</span>
                        <span>
                          ต้องเตรียม {group.confirmedQty} · พร้อมรับ {group.readyQty} จาน
                        </span>
                      </div>
                      {group.items.map((item) => (
                        <div
                          key={item.slotId}
                          className="flex items-center justify-between text-sm sm:text-base font-bold text-[#0B1729]"
                        >
                          <span>{item.menuName}</span>
                          <span className="tabular-nums text-[#F97316]">
                            ต้องทำ {item.confirmedQty} จาน
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#0B1729]">
                  สรุปรอบเปิดรับจอง ({formattedServiceDate})
                </h2>
                <button
                  type="button"
                  onClick={() => onChangeTab('open')}
                  className="text-sm font-semibold text-[#F97316] hover:underline cursor-pointer whitespace-nowrap"
                >
                  ปรับจำนวน / ปิดรับ
                </button>
              </div>

              {!summary || summary.rows.length === 0 ? (
                <p className="text-sm text-[#64748B]">
                  ยังไม่มีรายการเปิดรับจองสำหรับวันที่ {formattedServiceDate}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {summary.rows.map((row) => (
                    <div key={row.slotId} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm sm:text-base font-bold text-[#0B1729]">
                          {row.menuName}
                        </p>
                        <p className="text-xs sm:text-sm text-[#64748B] tabular-nums">
                          รับอาหาร {row.slotLabel} · {satangToBaht(row.priceSatang)} บาท
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="text-sm sm:text-base font-bold text-[#0B1729]">
                          {row.bookedQty}/{row.quota} จาน
                        </p>
                        {row.activeInterestedUsers > 0 && (
                          <button
                            type="button"
                            onClick={() => onChangeTab('insights')}
                            className="text-xs font-semibold text-[#F97316] hover:underline cursor-pointer"
                          >
                            สนใจเพิ่มเติม {row.activeInterestedUsers} คน →
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: PAGE 02 — RESERVATION MANAGEMENT (Grouped Progress Bars + Quota Controls) */}
      {activeTab === 'open' && (
        <div className="space-y-6">
          {renderAiSideBySideWorkspace()}

          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[#0B1729]">
                  จัดการรอบเปิดรับจองและโควตาแยกตามเมนู
                </h2>
                <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 tabular-nums">
                  {formattedServiceDate} · {menuGroups.length} เมนู · {summary?.rows.length ?? 0} ช่วงเวลารับอาหาร
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#F97316]" />
                  จองแล้ว
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#E2E8F0]" />
                  โควตาคงเหลือ
                </span>
              </div>
            </div>

            {isLoading && !summary ? (
              <div className="space-y-3">
                <div className="h-24 bg-[#F8FAFC] rounded-xl animate-pulse" />
                <div className="h-24 bg-[#F8FAFC] rounded-xl animate-pulse" />
              </div>
            ) : menuGroups.length === 0 ? (
              <div className="bg-[#F8FAFC] border border-dashed border-slate-200 rounded-xl p-8 text-center space-y-2">
                <p className="text-base font-bold text-[#0B1729]">
                  ยังไม่มีรายการเปิดรับจองในวันที่เลือก
                </p>
                <p className="text-sm text-[#64748B]">
                  ใช้กล่องด้านบนเพื่อพิมพ์สั่ง AI หรือกรอกแบบฟอร์มเปิดรับจองเมนูใหม่ได้เลย
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {menuGroups.map((group) => (
                  <div key={group.offerId} className="py-5 first:pt-1 last:pb-1 space-y-4">
                    {/* Menu Group Header */}
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <h3 className="text-lg font-bold text-[#0B1729]">
                          {group.menuName}
                        </h3>
                        <span className="text-base font-bold text-[#F97316] tabular-nums">
                          {satangToBaht(group.priceSatang)} บาท
                        </span>
                      </div>
                      <span className="text-xs sm:text-sm font-semibold text-[#64748B] tabular-nums">
                        รวมทุกช่วงเวลา: จองแล้ว {group.totalBooked}/{group.totalQuota} จาน · คงเหลือ {group.totalAvailable} จาน
                      </span>
                    </div>

                    {/* Pickup Slots under this Menu */}
                    <div className="space-y-3">
                      {group.slots.map((row) => {
                        const state = getRowOperationalState(row);
                        const stateMeta = SLOT_STATE_LABEL[state];
                        const utilizationPct =
                          row.quota > 0
                            ? Math.min(100, Math.round((row.bookedQty / row.quota) * 100))
                            : null;
                        const barColor =
                          state === 'closed' || state === 'expired'
                            ? 'bg-[#64748B]'
                            : state === 'full'
                            ? 'bg-[#F97316]'
                            : 'bg-[#F97316]';

                        const draftQuotaStr = quotaDrafts[row.slotId] ?? String(row.quota);
                        const draftQuotaNum = Math.floor(Number(draftQuotaStr));
                        const isDraftBelowBooked =
                          Number.isFinite(draftQuotaNum) && draftQuotaNum < row.bookedQty;

                        return (
                          <div
                            key={row.slotId}
                            className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3"
                          >
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                              <div className="space-y-1 flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2 text-sm">
                                  <span className="font-bold text-[#0B1729] tabular-nums">
                                    รับอาหาร {row.slotLabel} น.
                                  </span>
                                  <span className="text-[#64748B]" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className={`font-bold ${stateMeta.className}`}>
                                    {stateMeta.text}
                                  </span>
                                  {row.activeInterestedUsers > 0 && (
                                    <>
                                      <span className="text-[#64748B]" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="font-semibold text-[#F97316] tabular-nums">
                                        สนใจเพิ่มเติม {row.activeInterestedUsers} คน
                                      </span>
                                    </>
                                  )}
                                </div>

                                {/* Horizontal Progress Bar */}
                                <div className="flex items-center gap-3 pt-1">
                                  <div className="flex-1 h-3 bg-white border border-slate-200 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full ${barColor} rounded-full`}
                                      style={{
                                        width: `${utilizationPct !== null ? utilizationPct : 0}%`,
                                      }}
                                    />
                                  </div>
                                  <span className="text-xs sm:text-sm font-bold text-[#0B1729] tabular-nums whitespace-nowrap">
                                    {utilizationPct !== null
                                      ? `${utilizationPct}%`
                                      : 'ไม่มีโควตา'}
                                  </span>
                                </div>

                                <p className="text-xs sm:text-sm text-[#64748B] tabular-nums">
                                  โควตา {row.quota} จาน · จองแล้ว {row.bookedQty} จาน · ยังจองได้ {row.availableQty} จาน
                                </p>
                              </div>

                              {/* Existing Quota Adjustment & Close/Reopen Actions */}
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <label
                                  htmlFor={`quota-input-${row.slotId}`}
                                  className="text-xs sm:text-sm font-medium text-[#64748B]"
                                >
                                  ปรับจำนวน:
                                </label>
                                <input
                                  id={`quota-input-${row.slotId}`}
                                  type="number"
                                  min={row.bookedQty}
                                  max={2000}
                                  value={draftQuotaStr}
                                  onChange={(e) =>
                                    setQuotaDrafts((prev) => ({
                                      ...prev,
                                      [row.slotId]: e.target.value,
                                    }))
                                  }
                                  className="w-20 min-h-[40px] px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-base font-bold text-[#0B1729] tabular-nums"
                                />
                                <button
                                  type="button"
                                  disabled={busySlotId === row.slotId}
                                  onClick={() => void handleSaveQuota(row.slotId)}
                                  className="min-h-[40px] px-4 py-1.5 bg-[#0B1729] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  บันทึก
                                </button>
                                <button
                                  type="button"
                                  disabled={busySlotId === row.slotId}
                                  onClick={() =>
                                    void handleToggleSlotStatus(
                                      row.slotId,
                                      row.slotStatus === 'open' ? 'closed' : 'open'
                                    )
                                  }
                                  className="min-h-[40px] px-4 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-sm font-semibold text-[#0B1729] rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                >
                                  {row.slotStatus === 'open' ? (
                                    <>
                                      <Lock className="w-4 h-4" />
                                      <span>ปิดรับเพิ่ม</span>
                                    </>
                                  ) : (
                                    <>
                                      <Unlock className="w-4 h-4" />
                                      <span>เปิดรับจอง</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            {isDraftBelowBooked && (
                              <p className="text-xs font-medium text-red-700 tabular-nums">
                                ไม่สามารถตั้งโควตาต่ำกว่ายอดที่จองแล้ว ({row.bookedQty} จาน)
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: PAGE 03 — KITCHEN PREPARATION (Kitchen Display Dashboard) */}
      {activeTab === 'prepare' && (
        <div className="space-y-6">
          {/* Operational Timeline Strip */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[#0B1729]">
                  ไทม์ไลน์เตรียมอาหารหน้าครัว ({formattedServiceDate})
                </h2>
                <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                  แยก “ต้องเตรียม” (ยังต้องทำ) ออกจาก “พร้อมรับ” และ “รับอาหารแล้ว” ชัดเจน
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#64748B] tabular-nums">
                <span className="text-[#F97316]">
                  ต้องทำทั้งหมด {fulfillmentBreakdown.confirmedQty} จาน
                </span>
                <span>·</span>
                <span className="text-[#0B1729]">
                  พร้อมส่งมอบ {fulfillmentBreakdown.readyQty} จาน
                </span>
                <span>·</span>
                <span className="text-[#16A34A]">
                  รับแล้ว {fulfillmentBreakdown.collectedQty} จาน
                </span>
              </div>
            </div>

            {isLoading && !summary ? (
              <div className="h-24 bg-[#F8FAFC] rounded-xl animate-pulse" />
            ) : kitchenWindows.length === 0 ? (
              <div className="bg-[#F8FAFC] border border-dashed border-slate-200 rounded-xl p-6 text-center">
                <p className="text-sm font-semibold text-[#0B1729]">
                  ยังไม่มีรอบเวลารับอาหารที่ต้องเตรียมในวันนี้
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  เมื่อนักศึกษาจองอาหาร ยอดจานที่ต้องปรุงจะเรียงตามช่วงเวลารับอาหารที่นี่
                </p>
              </div>
            ) : (
              <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedKitchenWindow('all')}
                  className={`min-w-[130px] text-left p-3.5 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                    selectedKitchenWindow === 'all'
                      ? 'bg-[#0B1729] border-[#0B1729] text-white'
                      : 'bg-[#F8FAFC] border-slate-200 text-[#0B1729] hover:bg-slate-100'
                  }`}
                >
                  <p className="text-xs font-semibold opacity-80">ทุกรอบเวลา</p>
                  <p className="text-xl font-bold tabular-nums mt-1">
                    {fulfillmentBreakdown.confirmedQty} จาน
                  </p>
                  <p className="text-xs opacity-80 tabular-nums">
                    ต้องทำรวม · {kitchenWindows.length} รอบ
                  </p>
                </button>

                {kitchenWindows.map((win) => {
                  const isSelected = selectedKitchenWindow === win.windowKey;
                  return (
                    <button
                      key={win.windowKey}
                      type="button"
                      onClick={() => setSelectedKitchenWindow(win.windowKey)}
                      className={`min-w-[168px] text-left p-3.5 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-[#0B1729] border-[#0B1729] text-white'
                          : win.isNextUrgent
                          ? 'bg-[#FFCC99]/25 border-[#F97316] text-[#0B1729]'
                          : 'bg-[#F8FAFC] border-slate-200 text-[#0B1729] hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold tabular-nums">
                        <span>{win.slotLabel}</span>
                        {win.isNextUrgent && (
                          <span
                            className={
                              isSelected ? 'text-[#FFCC99]' : 'text-[#F97316]'
                            }
                          >
                            รอบถัดไป
                          </span>
                        )}
                      </div>
                      <p className="text-xl font-bold tabular-nums mt-1">
                        {win.confirmedQty} จาน
                      </p>
                      <p className="text-xs opacity-80 tabular-nums">
                        ต้องเตรียม · พร้อมรับ {win.readyQty}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Grouped by Pickup Window -> Menu */}
          <section className="space-y-4">
            {visibleKitchenWindows.map((group) => (
              <div
                key={group.windowKey}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#F97316]" />
                    <h3 className="text-base sm:text-lg font-bold text-[#0B1729] tabular-nums">
                      รอบรับอาหาร {group.slotLabel} น.
                    </h3>
                    {group.isNextUrgent && (
                      <span className="text-xs font-bold text-[#F97316]">
                        · รอบที่ต้องทำถัดไป
                      </span>
                    )}
                    {group.isPastWindow && (
                      <span className="text-xs font-semibold text-[#64748B]">
                        · เลยเวลารับแล้ว
                      </span>
                    )}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-[#64748B] tabular-nums">
                    ต้องทำ {group.confirmedQty} · พร้อมรับ {group.readyQty} · รับแล้ว {group.collectedQty} จาน
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.items.map((row) => {
                    const activeRowTotal =
                      row.confirmedQty + row.readyQty + row.collectedQty + row.noShowQty;
                    const denom = Math.max(1, activeRowTotal);
                    return (
                      <div key={row.slotId} className="py-4 first:pt-1 last:pb-1 space-y-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-base sm:text-lg font-bold text-[#0B1729]">
                            {row.menuName}
                          </p>
                          <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                            {row.confirmedQty > 0
                              ? `ต้องปรุงเพิ่ม ${row.confirmedQty} จาน`
                              : row.readyQty > 0
                              ? 'ปรุงครบแล้ว รอลูกค้ามารับ'
                              : row.collectedQty > 0
                              ? 'ส่งมอบครบแล้ว'
                              : 'ยังไม่มีรายการค้างทำ'}
                          </span>
                        </div>

                        {/* Large Readable Status Counts (Strictly Separated) */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                          <div className="bg-[#FFCC99]/20 rounded-xl p-3">
                            <p className="text-xs font-semibold text-[#0B1729]">ต้องเตรียม</p>
                            <p className="text-2xl sm:text-3xl font-bold text-[#F97316] tabular-nums mt-0.5">
                              {row.confirmedQty}
                            </p>
                            <p className="text-[11px] text-[#64748B]">จาน (ยังต้องทำ)</p>
                          </div>

                          <div className="bg-[#F8FAFC] rounded-xl p-3">
                            <p className="text-xs font-semibold text-[#64748B]">พร้อมรับ</p>
                            <p className="text-2xl sm:text-3xl font-bold text-[#0B1729] tabular-nums mt-0.5">
                              {row.readyQty}
                            </p>
                            <p className="text-[11px] text-[#64748B]">จาน (ทำเสร็จแล้ว)</p>
                          </div>

                          <div className="bg-[#F8FAFC] rounded-xl p-3">
                            <p className="text-xs font-semibold text-[#64748B]">รับอาหารแล้ว</p>
                            <p className="text-2xl sm:text-3xl font-bold text-[#16A34A] tabular-nums mt-0.5">
                              {row.collectedQty}
                            </p>
                            <p className="text-[11px] text-[#64748B]">จาน (ส่งมอบแล้ว)</p>
                          </div>

                          <div className="bg-[#F8FAFC] rounded-xl p-3">
                            <p className="text-xs font-semibold text-[#64748B]">ยกเลิก</p>
                            <p className="text-2xl sm:text-3xl font-bold text-[#64748B] tabular-nums mt-0.5">
                              {row.cancelledQty}
                            </p>
                            <p className="text-[11px] text-[#64748B]">จาน (คืนโควตาแล้ว)</p>
                          </div>

                          <div className="bg-[#F8FAFC] rounded-xl p-3">
                            <p className="text-xs font-semibold text-[#64748B]">ไม่มารับ</p>
                            <p className="text-2xl sm:text-3xl font-bold text-[#64748B] tabular-nums mt-0.5">
                              {row.noShowQty}
                            </p>
                            <p className="text-[11px] text-[#64748B]">จาน (No-show)</p>
                          </div>
                        </div>

                        {/* Horizontal Stage Progress Bar */}
                        <div className="h-2.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden flex">
                          {activeRowTotal > 0 && (
                            <>
                              {row.collectedQty > 0 && (
                                <div
                                  className="h-full bg-[#16A34A]"
                                  style={{ width: `${(row.collectedQty / denom) * 100}%` }}
                                />
                              )}
                              {row.readyQty > 0 && (
                                <div
                                  className="h-full bg-[#0B1729]"
                                  style={{ width: `${(row.readyQty / denom) * 100}%` }}
                                />
                              )}
                              {row.confirmedQty > 0 && (
                                <div
                                  className="h-full bg-[#F97316]"
                                  style={{ width: `${(row.confirmedQty / denom) * 100}%` }}
                                />
                              )}
                              {row.noShowQty > 0 && (
                                <div
                                  className="h-full bg-[#94A3B8]"
                                  style={{ width: `${(row.noShowQty / denom) * 100}%` }}
                                />
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>

          {/* Reservation-Level Status Transition Controls */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#0B1729]">
                  รายการจองรายคิว ({visibleKitchenReservations.length} รายการ)
                </h3>
                <p className="text-xs sm:text-sm text-[#64748B]">
                  กดอัปเดตสถานะเมื่อทำอาหารเสร็จหรือส่งมอบให้นักศึกษาแล้ว
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl">
                {(
                  [
                    { id: 'all', label: 'ทั้งหมด' },
                    { id: 'actionable', label: 'ค้างดำเนินการ' },
                    { id: 'completed', label: 'จบแล้ว / ยกเลิก' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setKitchenQueueFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                      kitchenQueueFilter === tab.id
                        ? 'bg-white text-[#0B1729] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0B1729]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleKitchenReservations.length === 0 ? (
              <p className="text-sm text-[#64748B] py-4 text-center">
                ยังไม่มีรายการจองในตัวกรองที่เลือก
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleKitchenReservations.map((res) => (
                  <div
                    key={res.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-base">
                        <span className="font-bold text-[#0B1729] tabular-nums">
                          {res.referenceCode}
                        </span>
                        <span className="font-semibold text-[#F97316]">
                          {res.menuNameSnapshot}
                        </span>
                        <span className="font-semibold text-[#0B1729] tabular-nums">
                          × {res.quantity} ({satangToBaht(res.totalSatang)} บาท)
                        </span>
                        <span className="text-sm text-[#64748B] tabular-nums">
                          · รับอาหาร {res.slotLabel}
                        </span>
                      </div>
                      <p className="text-sm text-[#64748B]">
                        สถานะ:{' '}
                        <span
                          className={`font-bold ${
                            res.status === 'collected'
                              ? 'text-[#16A34A]'
                              : res.status === 'confirmed'
                              ? 'text-[#F97316]'
                              : res.status === 'ready'
                              ? 'text-[#0B1729]'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {statusThaiLabel[res.status]}
                        </span>
                        {res.note ? ` · หมายเหตุ: ${res.note}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {res.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={busyResId === res.id}
                          onClick={() => void handleReservationStatusAction(res.id, 'ready')}
                          className="min-h-[40px] px-4 py-1.5 bg-[#F97316] hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          พร้อมรับ
                        </button>
                      )}
                      {res.status === 'ready' && (
                        <button
                          type="button"
                          disabled={busyResId === res.id}
                          onClick={() => void handleReservationStatusAction(res.id, 'collected')}
                          className="min-h-[40px] px-4 py-1.5 bg-[#16A34A] hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          รับอาหารแล้ว
                        </button>
                      )}
                      {(res.status === 'confirmed' || res.status === 'ready') && (
                        <button
                          type="button"
                          disabled={busyResId === res.id}
                          onClick={() => void handleReservationStatusAction(res.id, 'no_show')}
                          className="min-h-[40px] px-4 py-1.5 bg-[#F1F5F9] hover:bg-slate-200 disabled:opacity-50 text-[#64748B] text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          ไม่มารับ
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB: PAGE 04 — BUSINESS INTELLIGENCE */}
      {activeTab === 'insights' && (
        <VendorPhase2InsightPanel
          stallId={stallId}
          rows={summary?.rows || []}
          totalActiveInterestedUsers={summary?.totalActiveInterestedUsers}
          serviceDate={serviceDate}
          demoEpoch={demoEpoch}
          onQuotaUpdated={async () => {
            await loadMetaAndSummary(stallId, serviceDate);
            onDemoStateChanged?.();
          }}
          onTryCreateReservationDraft={handleTryCreateDraftFromDemand}
        />
      )}
    </div>
  );
}
