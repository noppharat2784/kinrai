import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { VendorDraftAssistantResponse } from '../domain/v6Types';
import { requestVendorAiDraft } from '../utils/v6Client';
import {
  createClientRequestId,
  formatAiRecoveryErrorMessage,
  isAbortError,
} from '../utils/aiRequestHelper';

interface VendorAiSetupBoxProps {
  stallId: string;
  stallName: string;
  resetToken?: number;
  onAnalyzingChange?: (isAnalyzing: boolean) => void;
  onAiUnavailable?: () => void;
  onApplyDraft: (
    draft: NonNullable<VendorDraftAssistantResponse['draft']>,
    warnings: string[],
    originalInstruction: string
  ) => void;
}

const EXAMPLE_PROMPT = 'เปิดจองกะเพราไก่ 20 กล่อง กล่องละ 45 บาท รับเที่ยงถึงเที่ยงสิบนะ';

export default function VendorAiSetupBox({
  stallId,
  stallName,
  resetToken = 0,
  onAnalyzingChange,
  onAiUnavailable,
  onApplyDraft,
}: VendorAiSetupBoxProps) {
  const [instruction, setInstruction] = useState(EXAMPLE_PROMPT);
  const [submittedInstruction, setSubmittedInstruction] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiResponse, setAiResponse] = useState<VendorDraftAssistantResponse | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const latestSeqRef = useRef(0);

  useEffect(() => {
    latestSeqRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
    onAnalyzingChange?.(false);
    setSubmittedInstruction(null);
    setErrorMsg(null);
    setAiResponse(null);
  }, [stallId, resetToken]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const runAnalyze = async () => {
    const trimmed = instruction.trim();
    if (!trimmed) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqSeq = ++latestSeqRef.current;

    setIsLoading(true);
    onAnalyzingChange?.(true);
    setErrorMsg(null);
    setSubmittedInstruction(trimmed);
    try {
      const res = await requestVendorAiDraft(
        {
          instruction: trimmed,
          stallId,
          clientRequestId: createClientRequestId('vdraft'),
        },
        { signal: controller.signal }
      );
      if (reqSeq !== latestSeqRef.current) return;
      setAiResponse(res);
      if (res.draft) {
        onApplyDraft(res.draft, res.warnings, trimmed);
      }
    } catch (err) {
      if (reqSeq !== latestSeqRef.current || isAbortError(err)) return;
      setAiResponse(null);
      setErrorMsg(
        formatAiRecoveryErrorMessage(
          err,
          'AI ไม่พร้อมใช้งานชั่วคราว คุณยังสามารถใช้งานระบบจองได้ตามปกติ'
        )
      );
      onAiUnavailable?.();
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (reqSeq === latestSeqRef.current) {
        setIsLoading(false);
        onAnalyzingChange?.(false);
      }
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAnalyze();
  };

  return (
    <div id="vendor-ai-setup-box" className="space-y-4">
      <div className="space-y-1">
        <span className="inline-block text-xs font-bold text-[#F97316] tracking-wide">
          01 บอกความต้องการ
        </span>
        <h3 className="text-lg font-bold text-[#0B1729]">
          พิมพ์คำสั่งเปิดจองด้วยภาษาธรรมชาติ
        </h3>
        <p className="text-sm text-[#475569]">
          ระบุเมนู จำนวน ราคา และเวลารับสำหรับร้าน {stallName}
        </p>
      </div>

      <form onSubmit={(e) => void handleAnalyze(e)} className="space-y-3">
        <textarea
          id="input-vendor-ai-instruction"
          rows={3}
          maxLength={400}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder={EXAMPLE_PROMPT}
          className="w-full px-4 py-3 bg-[#F1F5F9] border border-slate-200 rounded-xl text-base text-[#0B1729] placeholder:text-[#64748B] focus:bg-white focus:outline-none focus:border-[#F97316] resize-none leading-relaxed"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => setInstruction(EXAMPLE_PROMPT)}
            className="text-xs sm:text-sm text-[#475569] hover:text-[#0B1729] underline decoration-slate-300 underline-offset-4 cursor-pointer text-left"
          >
            ใช้ข้อความตัวอย่าง
          </button>

          <button
            id="btn-vendor-ai-draft"
            type="submit"
            disabled={isLoading || !instruction.trim()}
            className="min-h-[46px] px-5 py-2.5 bg-[#F97316] hover:bg-orange-600 disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold rounded-xl text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{isLoading ? 'กำลังแปลงเป็นรายการ...' : 'สร้างรายการด้วย AI'}</span>
          </button>
        </div>
      </form>

      {submittedInstruction && (aiResponse || errorMsg) && !isLoading && (
        <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3.5 space-y-1">
          <p className="text-xs font-semibold text-[#475569]">คำสั่งต้นฉบับที่ส่งให้ AI</p>
          <p className="text-sm font-medium text-[#0B1729]">“{submittedInstruction}”</p>
        </div>
      )}

      {errorMsg && !isLoading && (
        <div
          id="vendor-ai-error-banner"
          className="bg-red-50 border border-red-200 rounded-xl p-3.5 text-sm text-red-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{errorMsg}</p>
              <p className="mt-0.5 text-xs">
                ระบบเปิดแบบฟอร์มกรอกรายการทางด้านขวาให้แล้ว — แก้ไขและกดเปิดรับจองได้ทันที
              </p>
            </div>
          </div>
          {instruction.trim() && (
            <button
              type="button"
              onClick={() => void runAnalyze()}
              className="min-h-[34px] px-3 py-1 bg-white hover:bg-red-100 border border-red-300 rounded-lg text-xs font-semibold text-red-700 cursor-pointer shrink-0 whitespace-nowrap"
            >
              ลองใหม่อีกครั้ง
            </button>
          )}
        </div>
      )}

      {aiResponse && !isLoading && (
        <div
          id="vendor-ai-draft-status"
          className={`rounded-xl p-3.5 text-sm border space-y-1 ${
            aiResponse.action === 'draft' && aiResponse.warnings.length === 0
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-[#FFCC99]/25 border-[#FFCC99] text-[#0B1729]'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {aiResponse.action === 'draft' && aiResponse.warnings.length === 0 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#F97316] shrink-0" />
            )}
            <span>
              {aiResponse.action === 'draft'
                ? 'Gemini แปลงข้อมูลเป็นแบบร่างด้านขวาแล้ว'
                : 'กรุณาตรวจสอบข้อมูลบางช่องก่อนยืนยัน'}
            </span>
          </div>
          {aiResponse.clarificationQuestion && (
            <p className="text-xs sm:text-sm text-[#475569] pl-6">
              {aiResponse.clarificationQuestion}
            </p>
          )}
          {aiResponse.warnings.map((w) => (
            <p key={w} className="text-xs sm:text-sm font-medium text-amber-800 pl-6">
              • {w}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
