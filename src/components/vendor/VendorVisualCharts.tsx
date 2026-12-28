import React from 'react';
import type {
  DonutUtilizationBreakdown,
  FulfillmentBreakdown,
  PickupWindowBarBucket,
} from './vendorMetrics';

interface ReservationUtilizationDonutProps {
  breakdown: DonutUtilizationBreakdown;
  onGoToOpenTab?: () => void;
}

export function ReservationUtilizationDonut({
  breakdown,
  onGoToOpenTab,
}: ReservationUtilizationDonutProps) {
  const {
    totalPublishedQuota,
    allocatedQty,
    openRemainingQty,
    closedOrExpiredRemainingQty,
    allocatedPct,
  } = breakdown;

  const size = 176;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const denom = Math.max(
    1,
    totalPublishedQuota,
    allocatedQty + openRemainingQty + closedOrExpiredRemainingQty
  );

  const allocatedLen =
    totalPublishedQuota > 0 ? (allocatedQty / denom) * circumference : 0;
  const openLen =
    totalPublishedQuota > 0 ? (openRemainingQty / denom) * circumference : 0;
  const closedLen =
    totalPublishedQuota > 0
      ? (closedOrExpiredRemainingQty / denom) * circumference
      : 0;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0B1729]">
            สัดส่วนการใช้โควตาเปิดรับจอง
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            เปรียบเทียบยอดจองแล้วกับโควตาคงเหลือในระบบ
          </p>
        </div>
        {onGoToOpenTab && (
          <button
            type="button"
            onClick={onGoToOpenTab}
            className="text-xs sm:text-sm font-semibold text-[#F97316] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            ปรับโควตา
          </button>
        )}
      </div>

      {totalPublishedQuota <= 0 ? (
        <div className="flex flex-col sm:flex-row items-center gap-5 py-2">
          <div className="relative w-[156px] h-[156px] shrink-0 flex items-center justify-center">
            <svg
              viewBox={`0 0 ${size} ${size}`}
              className="w-full h-full"
              role="img"
              aria-label="ยังไม่มีโควตาเปิดรับจอง"
            >
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth={strokeWidth}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="text-2xl font-bold text-[#0B1729] tabular-nums">
                0 จาน
              </span>
              <span className="text-xs font-medium text-[#64748B]">
                ยังไม่เปิดโควตา
              </span>
            </div>
          </div>
          <div className="space-y-2 text-center sm:text-left">
            <p className="text-sm font-semibold text-[#0B1729]">
              ยังไม่มีรายการที่เปิดรับจองสำหรับรอบวันที่เลือก
            </p>
            <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
              เมื่อเปิดรับจองเมนูและตั้งจำนวนจานแล้ว ระบบจะแสดงสัดส่วนการใช้โควตาให้ทันที
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative w-[168px] h-[168px] shrink-0 flex items-center justify-center">
            <svg
              viewBox={`0 0 ${size} ${size}`}
              className="w-full h-full -rotate-90"
              role="img"
              aria-label={`จองแล้ว ${allocatedQty} จาก ${totalPublishedQuota} จาน (${allocatedPct}%)`}
            >
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth={strokeWidth}
              />
              {openLen > 0 && (
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${openLen} ${circumference}`}
                  strokeDashoffset={-allocatedLen}
                />
              )}
              {closedLen > 0 && (
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke="#64748B"
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${closedLen} ${circumference}`}
                  strokeDashoffset={-(allocatedLen + openLen)}
                />
              )}
              {allocatedLen > 0 && (
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke="#F97316"
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${allocatedLen} ${circumference}`}
                  strokeDashoffset={0}
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="text-3xl font-bold text-[#0B1729] tabular-nums leading-none">
                {allocatedPct}%
              </span>
              <span className="text-xs font-semibold text-[#64748B] tabular-nums mt-1">
                {allocatedQty}/{totalPublishedQuota} จาน
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-3 divide-y divide-slate-100">
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-sm bg-[#F97316] shrink-0" />
                <span className="text-sm font-semibold text-[#0B1729]">จองแล้ว</span>
              </div>
              <div className="text-right tabular-nums">
                <span className="text-sm font-bold text-[#0B1729]">
                  {allocatedQty} จาน
                </span>
                <span className="text-xs text-[#64748B] ml-1.5">
                  ({allocatedPct}%)
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-3">
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-sm bg-[#CBD5E1] shrink-0" />
                <span className="text-sm font-semibold text-[#0B1729]">
                  ยังจองได้ (รอบที่เปิดอยู่)
                </span>
              </div>
              <div className="text-right tabular-nums">
                <span className="text-sm font-bold text-[#0B1729]">
                  {openRemainingQty} จาน
                </span>
                <span className="text-xs text-[#64748B] ml-1.5">
                  ({breakdown.openRemainingPct}%)
                </span>
              </div>
            </div>

            {closedOrExpiredRemainingQty > 0 && (
              <div className="flex items-center justify-between gap-3 pt-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-3 h-3 rounded-sm bg-[#64748B] shrink-0" />
                  <span className="text-sm font-semibold text-[#64748B]">
                    คงเหลือในรอบปิด/หมดเวลา
                  </span>
                </div>
                <div className="text-right tabular-nums">
                  <span className="text-sm font-bold text-[#64748B]">
                    {closedOrExpiredRemainingQty} จาน
                  </span>
                  <span className="text-xs text-[#64748B] ml-1.5">
                    ({breakdown.closedOrExpiredRemainingPct}%)
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface PickupSlotBarChartProps {
  buckets: PickupWindowBarBucket[];
}

export function PickupSlotBarChart({ buckets }: PickupSlotBarChartProps) {
  const maxQuota = Math.max(
    1,
    ...buckets.map((b) => Math.max(b.totalQuota, b.totalBooked))
  );
  const hasClosedOrExpiredRemaining = buckets.some(
    (b) => b.closedOrExpiredRemainingQty > 0
  );

  // Nice Y-axis top tick
  const yStep = maxQuota <= 8 ? 2 : maxQuota <= 20 ? 5 : maxQuota <= 50 ? 10 : 20;
  const yMax = Math.max(yStep, Math.ceil(maxQuota / yStep) * yStep);
  const yTicks = [0, Math.round(yMax / 2), yMax];

  const svgWidth = Math.max(360, buckets.length * 140 + 80);
  const chartHeight = 156;
  const padTop = 24;
  const padBottom = 46;
  const padLeft = 44;
  const padRight = 18;
  const innerWidth = svgWidth - padLeft - padRight;
  const totalHeight = padTop + chartHeight + padBottom;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0B1729]">
            ยอดจองรายช่วงเวลารับอาหาร
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            จำนวนจานที่จองแล้วเทียบกับโควตาที่เปิดรับจองผ่าน KINRAI
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F97316]" />
            จองแล้ว (จาน)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#CBD5E1]" />
            โควตาคงเหลือ (จาน)
          </span>
          {hasClosedOrExpiredRemaining && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#64748B]" />
              ปิด/หมดเวลา
            </span>
          )}
        </div>
      </div>

      {buckets.length === 0 ? (
        <div className="h-[180px] bg-[#F8FAFC] border border-dashed border-slate-200 rounded-xl flex items-center justify-center p-4 text-center">
          <p className="text-sm text-[#64748B]">
            ยังไม่มีช่วงเวลารับอาหารที่เปิดรับจองสำหรับวันที่เลือก
          </p>
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${totalHeight}`}
            className="w-full min-w-[300px] h-auto max-h-[240px]"
            role="img"
            aria-label="กราฟแท่งแสดงจำนวนจานที่จองแล้วและโควตาคงเหลือตามช่วงเวลารับอาหาร"
          >
            {/* Horizontal grid lines + Y-axis labels */}
            {yTicks.map((tick) => {
              const y = padTop + chartHeight - (tick / yMax) * chartHeight;
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    stroke={tick === 0 ? '#CBD5E1' : '#E2E8F0'}
                    strokeDasharray={tick === 0 ? undefined : '4 4'}
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#64748B"
                    fontSize="11"
                    className="tabular-nums"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Y-axis unit */}
            <text
              x={padLeft - 8}
              y={12}
              textAnchor="end"
              fill="#64748B"
              fontSize="10"
              fontWeight="600"
            >
              จาน
            </text>

            {/* Stacked bars per chronological pickup window */}
            {buckets.map((bucket, idx) => {
              const slotWidth = innerWidth / buckets.length;
              const barWidth = Math.min(56, Math.max(32, slotWidth * 0.42));
              const cx = padLeft + slotWidth * idx + slotWidth / 2;
              const x = cx - barWidth / 2;

              const bookedHeight = (bucket.totalBooked / yMax) * chartHeight;
              const openRemHeight = (bucket.openRemainingQty / yMax) * chartHeight;
              const closedRemHeight =
                (bucket.closedOrExpiredRemainingQty / yMax) * chartHeight;

              const bookedY = padTop + chartHeight - bookedHeight;
              const openRemY = bookedY - openRemHeight;
              const closedRemY = openRemY - closedRemHeight;
              const topY = Math.min(bookedY, openRemY, closedRemY);

              const menuTitle = bucket.menus
                .map((m) => `${m.menuName}: ${m.bookedQty}/${m.quota} จาน`)
                .join(' · ');

              return (
                <g key={`${bucket.startTime}-${bucket.endTime}`}>
                  <title>
                    {`รอบ ${bucket.slotLabel} | จองแล้ว ${bucket.totalBooked}/${bucket.totalQuota} จาน (${menuTitle})`}
                  </title>

                  {bucket.closedOrExpiredRemainingQty > 0 && (
                    <rect
                      x={x}
                      y={closedRemY}
                      width={barWidth}
                      height={Math.max(2, closedRemHeight)}
                      rx={4}
                      fill="#64748B"
                    />
                  )}
                  {bucket.openRemainingQty > 0 && (
                    <rect
                      x={x}
                      y={openRemY}
                      width={barWidth}
                      height={Math.max(2, openRemHeight)}
                      rx={4}
                      fill="#CBD5E1"
                    />
                  )}
                  {bucket.totalBooked > 0 && (
                    <rect
                      x={x}
                      y={bookedY}
                      width={barWidth}
                      height={Math.max(3, bookedHeight)}
                      rx={4}
                      fill="#F97316"
                    />
                  )}

                  {/* Top numeric label */}
                  <text
                    x={cx}
                    y={Math.max(14, topY - 6)}
                    textAnchor="middle"
                    fill="#0B1729"
                    fontSize="12"
                    fontWeight="700"
                    className="tabular-nums"
                  >
                    {bucket.totalBooked}/{bucket.totalQuota}
                  </text>

                  {/* X-axis pickup window label */}
                  <text
                    x={cx}
                    y={padTop + chartHeight + 18}
                    textAnchor="middle"
                    fill="#0B1729"
                    fontSize="11.5"
                    fontWeight="600"
                    className="tabular-nums"
                  >
                    {bucket.slotLabel}
                  </text>
                  <text
                    x={cx}
                    y={padTop + chartHeight + 33}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="10"
                  >
                    {bucket.menus.length} เมนู
                    {bucket.activeInterestedUsers > 0
                      ? ` · รอ ${bucket.activeInterestedUsers} คน`
                      : ''}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <p className="text-xs text-[#64748B] border-t border-slate-100 pt-2.5">
        หมายเหตุ: แสดงเฉพาะโควตาจองผ่าน KINRAI ไม่ใช่กำลังการผลิตจริงหน้าร้านหรือความต้องการ Walk-in ทั้งหมด
      </p>
    </div>
  );
}

interface FulfillmentStatusBarProps {
  fulfillment: FulfillmentBreakdown;
  onGoToPrepareTab?: () => void;
}

export function FulfillmentStatusBar({
  fulfillment,
  onGoToPrepareTab,
}: FulfillmentStatusBarProps) {
  const {
    confirmedQty,
    readyQty,
    collectedQty,
    noShowQty,
    cancelledQty,
    activeAllocatedQty,
  } = fulfillment;

  const pct = (qty: number) =>
    activeAllocatedQty > 0 ? Math.round((qty / activeAllocatedQty) * 100) : 0;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0B1729]">
            สถานะการเตรียมและส่งมอบอาหาร
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            แยกยอดที่ยังต้องปรุงออกจากอาหารที่พร้อมรับและส่งมอบแล้ว
          </p>
        </div>
        {onGoToPrepareTab && (
          <button
            type="button"
            onClick={onGoToPrepareTab}
            className="text-xs sm:text-sm font-semibold text-[#F97316] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            ไปหน้าครัว / จัดการคิว →
          </button>
        )}
      </div>

      {/* Horizontal Segmented Bar (active allocations only; never mixes cancelledQty) */}
      <div className="space-y-2">
        <div
          className="h-4 w-full rounded-full bg-[#F1F5F9] overflow-hidden flex"
          role="img"
          aria-label={`ต้องเตรียม ${confirmedQty} จาน, พร้อมรับ ${readyQty} จาน, รับอาหารแล้ว ${collectedQty} จาน${
            noShowQty > 0 ? `, ไม่มารับ ${noShowQty} จาน` : ''
          }`}
        >
          {activeAllocatedQty === 0 ? (
            <div className="h-full w-full bg-[#E2E8F0]" />
          ) : (
            <>
              {collectedQty > 0 && (
                <div
                  className="h-full bg-[#16A34A]"
                  style={{ width: `${(collectedQty / activeAllocatedQty) * 100}%` }}
                  title={`รับอาหารแล้ว ${collectedQty} จาน`}
                />
              )}
              {readyQty > 0 && (
                <div
                  className="h-full bg-[#0B1729]"
                  style={{ width: `${(readyQty / activeAllocatedQty) * 100}%` }}
                  title={`พร้อมรับ ${readyQty} จาน`}
                />
              )}
              {confirmedQty > 0 && (
                <div
                  className="h-full bg-[#F97316]"
                  style={{ width: `${(confirmedQty / activeAllocatedQty) * 100}%` }}
                  title={`ต้องเตรียม ${confirmedQty} จาน`}
                />
              )}
              {noShowQty > 0 && (
                <div
                  className="h-full bg-[#94A3B8]"
                  style={{ width: `${(noShowQty / activeAllocatedQty) * 100}%` }}
                  title={`ไม่มารับ ${noShowQty} จาน`}
                />
              )}
            </>
          )}
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="py-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#F97316] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[#64748B]">
                ต้องเตรียม
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-[#F97316] tabular-nums mt-0.5">
              {confirmedQty}{' '}
              <span className="text-xs font-medium text-[#64748B]">
                จาน ({pct(confirmedQty)}%)
              </span>
            </p>
          </div>

          <div className="py-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0B1729] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[#64748B]">
                พร้อมรับ
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-[#0B1729] tabular-nums mt-0.5">
              {readyQty}{' '}
              <span className="text-xs font-medium text-[#64748B]">
                จาน ({pct(readyQty)}%)
              </span>
            </p>
          </div>

          <div className="py-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#16A34A] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[#64748B]">
                รับอาหารแล้ว
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-[#16A34A] tabular-nums mt-0.5">
              {collectedQty}{' '}
              <span className="text-xs font-medium text-[#64748B]">
                จาน ({pct(collectedQty)}%)
              </span>
            </p>
          </div>

          {noShowQty > 0 ? (
            <div className="py-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#94A3B8] shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-[#64748B]">
                  ไม่มารับ (No-show)
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-bold text-[#64748B] tabular-nums mt-0.5">
                {noShowQty}{' '}
                <span className="text-xs font-medium text-[#64748B]">
                  จาน ({pct(noShowQty)}%)
                </span>
              </p>
            </div>
          ) : (
            <div className="py-2">
              <span className="text-xs sm:text-sm font-semibold text-[#64748B]">
                ยอดจองที่ใช้งานอยู่
              </span>
              <p className="text-xl sm:text-2xl font-bold text-[#0B1729] tabular-nums mt-0.5">
                {activeAllocatedQty}{' '}
                <span className="text-xs font-medium text-[#64748B]">จาน</span>
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Cancellations displayed separately — never counted in active allocations */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs sm:text-sm text-[#64748B]">
        <span>
          ยกเลิกรายการแยกต่างหาก:{' '}
          <strong className="font-bold text-[#0B1729] tabular-nums">
            {cancelledQty} จาน
          </strong>{' '}
          (ไม่นับรวมในยอดจองที่ใช้งานอยู่)
        </span>
        {activeAllocatedQty === 0 && (
          <span>ยังไม่มีคำสั่งจองที่ต้องดำเนินการ</span>
        )}
      </div>
    </div>
  );
}
