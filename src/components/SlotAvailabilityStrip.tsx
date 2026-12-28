import React from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import { PickupSlot } from '../domain/types';
import { formatThaiServiceDate } from '../domain/date';

interface SlotAvailabilityStripProps {
  stallName: string;
  serviceDate: string;
  slots: PickupSlot[];
  selectedSlotId: string;
  onSelectSlot: (slotId: string) => void;
  onRefresh: () => void;
  isLoading?: boolean;
  requiredWorkload?: number;
}

export default function SlotAvailabilityStrip({
  stallName,
  serviceDate,
  slots,
  selectedSlotId,
  onSelectSlot,
  onRefresh,
  isLoading = false,
  requiredWorkload = 1,
}: SlotAvailabilityStripProps) {
  const totalOpen = slots.reduce((sum, s) => sum + s.available, 0);
  const fullSlotsCount = slots.filter((s) => s.available === 0).length;

  return (
    <section
      id="student-slot-availability-panel"
      className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
            <span className="text-orange-600 font-black uppercase tracking-wider">DEMO DATA · SYNTHETIC</span>
            <span>·</span>
            <span>{formatThaiServiceDate(serviceDate)}</span>
            <span>·</span>
            <span>ไม่ตัดเงินจริง</span>
          </div>
          <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5 truncate">
            <Clock className="w-4 h-4 text-orange-500 shrink-0" />
            <span className="truncate">รอบรับอาหาร 10 นาที · {stallName}</span>
          </h3>
        </div>

        <button
          id="btn-refresh-student-slots"
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="min-h-[36px] px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
          title="อัปเดตโควตาช่วงเวลาล่าสุด"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-orange-500 ${isLoading ? 'animate-spin' : ''}`} />
          <span>อัปเดต</span>
        </button>
      </div>

      {/* Unboxed numeric summary strip */}
      <div className="flex items-center gap-3 text-[11px] text-slate-600 font-semibold tabular-nums border-y border-slate-100 py-1.5">
        <span>
          ว่างรวม <strong className="text-slate-900 font-black">{totalOpen}</strong> ที่
        </span>
        <span className="text-slate-300">·</span>
        <span>
          เต็มแล้ว <strong className="text-red-600 font-black">{fullSlotsCount}</strong> รอบ
        </span>
        <span className="text-slate-300">·</span>
        <span className="text-slate-500">จำกัดตามกำลังผลิตจริงต่อรอบ</span>
      </div>

      {/* 8 x 10-minute slots */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {slots.map((slot) => {
          const isFull = slot.available < requiredWorkload || slot.available === 0;
          const isSelected = selectedSlotId === slot.slotId && !isFull;

          return (
            <button
              key={slot.slotId}
              id={`student-slot-${slot.startTime.replace(':', '')}`}
              type="button"
              disabled={isFull}
              onClick={() => onSelectSlot(slot.slotId)}
              className={`min-h-[54px] px-2.5 py-2 rounded-xl border text-left transition-all flex flex-col justify-between ${
                isFull
                  ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                  : isSelected
                  ? 'bg-orange-500 border-orange-500 text-white shadow-sm cursor-pointer'
                  : 'bg-white border-slate-200 text-slate-800 hover:border-orange-300 hover:bg-orange-50/40 cursor-pointer'
              }`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-xs font-extrabold tabular-nums">{slot.startTime}</span>
                <span
                  className={`text-[10px] font-black tabular-nums ${
                    isFull
                      ? 'text-red-500'
                      : isSelected
                      ? 'text-orange-50'
                      : 'text-emerald-700'
                  }`}
                >
                  {isFull ? 'เต็ม' : `ว่าง ${slot.available}`}
                </span>
              </div>
              <div
                className={`text-[10px] tabular-nums ${
                  isSelected ? 'text-orange-100' : 'text-slate-400'
                }`}
              >
                จองแล้ว {slot.reservedWorkload}/{slot.preorderLimit}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
