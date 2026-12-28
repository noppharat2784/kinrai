import React, { useState } from 'react';
import { SlidersHorizontal, X, RotateCcw, Layers } from 'lucide-react';
import { V6DemoScenarioId } from '../domain/v6Types';
import { resetV6DemoScenario } from '../utils/v6Client';

interface DemoOperatorDrawerProps {
  currentView: 'student' | 'chef';
  activeScenarioId: V6DemoScenarioId;
  serviceDate: string;
  competitionDemoMode: boolean;
  onToggleCompetitionDemoMode: () => void;
  showLegacyVendorWorkspace: boolean;
  onToggleLegacyVendorWorkspace: () => void;
  onScenarioChanged: (scenarioId: V6DemoScenarioId, nextServiceDate: string) => Promise<void> | void;
  isAuthorizedOperator: boolean;
}

export default function DemoOperatorDrawer({
  currentView,
  activeScenarioId,
  serviceDate,
  competitionDemoMode,
  onToggleCompetitionDemoMode,
  showLegacyVendorWorkspace,
  onToggleLegacyVendorWorkspace,
  onScenarioChanged,
  isAuthorizedOperator,
}: DemoOperatorDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!isAuthorizedOperator) {
    return null;
  }

  const handleTriggerScenario = async (target: V6DemoScenarioId) => {
    if (isResetting) return;
    setIsResetting(true);
    setStatusMessage(null);
    try {
      const res = await resetV6DemoScenario(target);
      await onScenarioChanged(res.scenarioId, res.serviceDate);
      setStatusMessage(
        target === 'scenario_a'
          ? 'โหลด Scenario A เรียบร้อยแล้ว'
          : target === 'scenario_b'
          ? 'โหลด Scenario B เรียบร้อยแล้ว'
          : 'โหลด Scenario C (Unmet Customer Intent) เรียบร้อยแล้ว'
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'ไม่สามารถรีเซ็ตชุดข้อมูลได้');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <>
      {/* Discreet Operator Trigger Pill */}
      <button
        id="btn-demo-operator-toggle"
        type="button"
        onClick={() => setIsOpen(true)}
        className="fixed bottom-20 md:bottom-5 left-4 z-40 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0B1729]/90 hover:bg-[#0B1729] text-white text-xs font-semibold shadow-md border border-slate-700/60 flex items-center gap-1.5 cursor-pointer transition-colors"
        title="Demo Operator Controls"
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-[#FFCC99]" />
        <span className="whitespace-nowrap">Demo Operator</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center sm:justify-start p-0 sm:p-6">
          <div className="absolute inset-0" onClick={() => setIsOpen(false)} />

          <div
            id="demo-operator-panel"
            className="relative z-10 w-full sm:w-[360px] bg-white border border-slate-200 rounded-t-2xl sm:rounded-2xl shadow-xl p-5 space-y-4 text-[#0B1729]"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-[#0B1729]">Demo Operator</h3>
                <p className="text-xs text-[#475569]">ควบคุมชุดข้อมูลสาธิตและโหมดเพิ่มเติม</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Demo Scenarios */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#64748B]">ชุดข้อมูลสาธิต</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  id="btn-operator-scenario-a"
                  type="button"
                  disabled={isResetting}
                  onClick={() => void handleTriggerScenario('scenario_a')}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    activeScenarioId === 'scenario_a'
                      ? 'bg-[#FFCC99]/40 border-[#F97316] text-[#0B1729]'
                      : 'bg-white border-slate-200 text-[#0B1729] hover:bg-[#F1F5F9]'
                  }`}
                >
                  Demo Scenario A
                </button>
                <button
                  id="btn-operator-scenario-b"
                  type="button"
                  disabled={isResetting}
                  onClick={() => void handleTriggerScenario('scenario_b')}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    activeScenarioId === 'scenario_b'
                      ? 'bg-[#FFCC99]/40 border-[#F97316] text-[#0B1729]'
                      : 'bg-white border-slate-200 text-[#0B1729] hover:bg-[#F1F5F9]'
                  }`}
                >
                  Demo Scenario B
                </button>
                <button
                  id="btn-operator-scenario-c"
                  type="button"
                  disabled={isResetting}
                  onClick={() => void handleTriggerScenario('scenario_c')}
                  className={`col-span-2 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    activeScenarioId === 'scenario_c'
                      ? 'bg-[#FFCC99]/40 border-[#F97316] text-[#0B1729]'
                      : 'bg-white border-slate-200 text-[#0B1729] hover:bg-[#F1F5F9]'
                  }`}
                >
                  Demo Scenario C (Unmet Customer Intent)
                </button>
              </div>
              <button
                id="btn-operator-reset-demo"
                type="button"
                disabled={isResetting}
                onClick={() => void handleTriggerScenario(activeScenarioId)}
                className="w-full min-h-[40px] px-3 py-2 bg-[#F1F5F9] hover:bg-slate-200 text-[#0B1729] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
                <span>{isResetting ? 'กำลังรีเซ็ตข้อมูล...' : 'Reset Demo'}</span>
              </button>
            </div>

            {/* Technical Status & Legacy Mode */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="bg-[#F1F5F9] rounded-xl p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Dataset Mode</span>
                  <span className="font-mono font-semibold text-[#0B1729]">synthetic_demo</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Active Scenario</span>
                  <span className="font-mono font-semibold text-[#0B1729]">{activeScenarioId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Service Date</span>
                  <span className="font-mono font-semibold text-[#0B1729] tabular-nums">{serviceDate}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <button
                  id="btn-toggle-competition-mode"
                  type="button"
                  onClick={() => {
                    onToggleCompetitionDemoMode();
                    setIsOpen(false);
                  }}
                  className="w-full min-h-[40px] px-3 py-2 bg-white hover:bg-[#F1F5F9] border border-slate-200 rounded-xl text-xs font-semibold text-[#0B1729] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#64748B]" />
                    <span>{competitionDemoMode ? 'เปิดโหมด Full Sandbox' : 'กลับสู่ V6.1 Presentation'}</span>
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    {competitionDemoMode ? 'Legacy' : 'Active'}
                  </span>
                </button>

                {competitionDemoMode && currentView === 'chef' && (
                  <button
                    id="btn-toggle-legacy-vendor"
                    type="button"
                    onClick={() => {
                      onToggleLegacyVendorWorkspace();
                      setIsOpen(false);
                    }}
                    className="w-full min-h-[40px] px-3 py-2 bg-white hover:bg-[#F1F5F9] border border-slate-200 rounded-xl text-xs font-semibold text-[#0B1729] flex items-center justify-between cursor-pointer"
                  >
                    <span>
                      {showLegacyVendorWorkspace
                        ? 'กลับหน้าจัดการเปิดจองหลัก'
                        : 'ดูหน้าเดิม (POS / Forecast)'}
                    </span>
                    <span className="text-[11px] text-[#64748B]">Phase 3</span>
                  </button>
                )}
              </div>
            </div>

            {statusMessage && (
              <p className="text-xs font-medium text-[#0B1729] bg-[#FFCC99]/35 px-3 py-2 rounded-lg">
                {statusMessage}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
