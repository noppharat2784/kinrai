import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Loader2,
  X,
  Clock,
  Check,
  ShoppingBag,
  Sliders,
  QrCode,
  AlertCircle,
  HeartHandshake,
  Bell,
} from 'lucide-react';
import { MenuItem, SelectedOption } from '../types';
import {
  StudentAssistantMatch,
  StudentAssistantResponse,
  StudentConstraintParse,
} from '../domain/v6Types';
import { formatBaht, satangToBaht, timeToMinutes } from '../domain/v6Reservation';
import {
  expressV6IntentInterest,
  requestStudentAiAssistant,
} from '../utils/v6Client';
import {
  createClientRequestId,
  formatAiRecoveryErrorMessage,
  isAbortError,
} from '../utils/aiRequestHelper';
import { Language, useTranslation } from '../utils/lang';
import { askAiMealAssistant, AiRecommendationItem } from '../utils/aiClient';
import FoodVisualThumb from './FoodVisualThumb';

interface AiMealAssistantProps {
  menuItems: MenuItem[];
  language: Language;
  onAddToCart: (item: MenuItem, quantity: number, selectedOptions: SelectedOption[], notes: string) => void;
  onSelectItem: (item: MenuItem) => void;
  onExpressOrder: (item: MenuItem) => void;
  v6Mode?: boolean;
  v6ServiceDate?: string;
  onSelectV6Match?: (offerId: string, slotId: string) => void;
  onFallbackToDiscover?: () => void;
  onDemandIntentRecorded?: () => void;
}

const EXAMPLE_V6_PROMPT = 'มีงบ 50 บาท อยากกินข้าวไม่เผ็ด รับก่อน 12:15';
const EXAMPLE_V6_UNMET_PROMPT = 'อยากกินสุกี้น้ำ งบ 50 บาท รับก่อน 12:30';

const QUICK_PROMPTS_LEGACY: Record<Language, string[]> = {
  th: ['งบไม่เกิน 45฿ ไม่เผ็ด', 'รีบเข้าเรียน ขอเมนูได้ไวสุด', 'กะเพราหมูกรอบไข่ดาว เผ็ดน้อย'],
  en: ['Under 45 THB, not spicy', 'In a hurry, fastest meal', 'Crispy pork basil with fried egg'],
  zh: ['预算45泰铢以内，不辣', '赶时间上课，最快出餐', '脆皮猪肉罗勒饭加煎蛋微辣'],
};

function resolveSelectedOptions(item: MenuItem, matchedOptionNames: string[]): SelectedOption[] {
  const resolved: SelectedOption[] = [];
  const lowerMatched = matchedOptionNames.map((n) => n.toLowerCase().trim());

  item.customization?.forEach((cust) => {
    const matchedOpt = cust.options.find((opt) =>
      lowerMatched.some((m) => opt.name.toLowerCase().includes(m) || m.includes(opt.name.toLowerCase()))
    );

    if (matchedOpt) {
      resolved.push({
        categoryTitle: cust.title,
        name: matchedOpt.name,
        price: matchedOpt.price,
      });
    } else if (cust.required && cust.options.length > 0) {
      resolved.push({
        categoryTitle: cust.title,
        name: cust.options[0].name,
        price: cust.options[0].price,
      });
    }
  });

  return resolved;
}

function buildVerifiedReasons(
  match: StudentAssistantMatch,
  constraints: StudentConstraintParse | null
): string[] {
  if (match.satisfiedConditions && match.satisfiedConditions.length > 0) {
    return match.satisfiedConditions;
  }

  const reasons: string[] = [];

  if (
    constraints?.maxBudgetSatang !== null &&
    constraints?.maxBudgetSatang !== undefined &&
    match.priceSatang <= constraints.maxBudgetSatang
  ) {
    reasons.push('อยู่ในงบประมาณ');
  }

  if (constraints?.latestPickupTime) {
    const endTime = match.slotLabel.split('-')[1]?.trim() || '';
    if (endTime && timeToMinutes(endTime) <= timeToMinutes(constraints.latestPickupTime)) {
      reasons.push('รับอาหารได้ตามเวลาที่ต้องการ');
    }
  }

  if (
    (constraints?.preferredSpicyLevel === 'non_spicy' && match.spicyLevel === 'non_spicy') ||
    (constraints?.preferredSpicyLevel === 'mild' &&
      (match.spicyLevel === 'non_spicy' || match.spicyLevel === 'mild')) ||
    (constraints?.keywords && constraints.keywords.length > 0)
  ) {
    reasons.push('ตรงกับความชอบ');
  }

  return reasons;
}

export default function AiMealAssistant({
  menuItems,
  language,
  onAddToCart,
  onSelectItem,
  onExpressOrder,
  v6Mode = false,
  v6ServiceDate,
  onSelectV6Match,
  onFallbackToDiscover,
  onDemandIntentRecorded,
}: AiMealAssistantProps) {
  const { translateData } = useTranslation(language);
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [assistantReply, setAssistantReply] = useState<string>('');
  const [recommendations, setRecommendations] = useState<AiRecommendationItem[]>([]);
  const [v6Matches, setV6Matches] = useState<StudentAssistantMatch[]>([]);
  const [v6Alternatives, setV6Alternatives] = useState<StudentAssistantMatch[]>([]);
  const [v6Response, setV6Response] = useState<StudentAssistantResponse | null>(null);
  const [parsedConstraints, setParsedConstraints] = useState<StudentConstraintParse | null>(null);
  const [v6NoMatchHint, setV6NoMatchHint] = useState<string | null>(null);
  const [allowDemandAnalytics, setAllowDemandAnalytics] = useState<boolean>(true);
  const [lastRequestId, setLastRequestId] = useState<string | null>(null);
  const [interestSubmitted, setInterestSubmitted] = useState<boolean>(false);
  const [isSubmittingInterest, setIsSubmittingInterest] = useState<boolean>(false);
  const [interestError, setInterestError] = useState<string | null>(null);

  const searchAbortRef = useRef<AbortController | null>(null);
  const latestSearchSeqRef = useRef(0);
  const latestInterestSeqRef = useRef(0);
  const lastQueryRef = useRef('');

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
    };
  }, []);

  const handleAsk = async (promptText?: string) => {
    const text = (promptText ?? query).trim();
    if (!text) return;

    if (promptText !== undefined) {
      setQuery(promptText);
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    const reqSeq = ++latestSearchSeqRef.current;

    const clientRequestId = createClientRequestId('search');
    lastQueryRef.current = text;

    setIsLoading(true);
    setErrorMsg(null);
    setV6NoMatchHint(null);
    setV6Response(null);
    setV6Alternatives([]);
    setInterestSubmitted(false);
    setInterestError(null);
    setLastRequestId(clientRequestId);

    try {
      if (v6Mode) {
        const result = await requestStudentAiAssistant(
          {
            query: text,
            serviceDate: v6ServiceDate,
            datasetMode: 'synthetic_demo',
            language: 'th',
            clientRequestId,
            allowDemandAnalytics,
          },
          { signal: controller.signal }
        );
        if (reqSeq !== latestSearchSeqRef.current) return;
        setAssistantReply(result.assistantReply);
        setParsedConstraints(result.parsedConstraints);
        setV6Matches(result.matches);
        setV6Alternatives(result.alternativeMatches || []);
        setV6Response(result);
        setV6NoMatchHint(result.noMatchAlternativeHint);
        setInterestSubmitted(result.explicitInterestStatus === 'expressed');
        setRecommendations([]);
        if (result.analyticsRecorded) {
          onDemandIntentRecorded?.();
        }
      } else {
        const result = await askAiMealAssistant(text, menuItems, language, {
          signal: controller.signal,
          clientRequestId,
        });
        if (reqSeq !== latestSearchSeqRef.current) return;
        setAssistantReply(result.assistantReply);
        setRecommendations(result.recommendations);
        setV6Matches([]);
        setV6Alternatives([]);
        setV6Response(null);
        setParsedConstraints(null);
      }
    } catch (err) {
      if (reqSeq !== latestSearchSeqRef.current || isAbortError(err)) return;
      setErrorMsg(
        formatAiRecoveryErrorMessage(
          err,
          'AI ไม่พร้อมใช้งานชั่วคราว คุณยังสามารถใช้งานระบบจองได้ตามปกติ'
        )
      );
    } finally {
      if (searchAbortRef.current === controller) {
        searchAbortRef.current = null;
      }
      if (reqSeq === latestSearchSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleExpressMenuInterest = async () => {
    if (!v6Response || isSubmittingInterest || interestSubmitted) return;
    const reqSeq = ++latestInterestSeqRef.current;
    setIsSubmittingInterest(true);
    setInterestError(null);
    try {
      const pc = v6Response.parsedConstraints;
      const requestedPickupTime =
        pc.requestedPickupTimeStart && pc.requestedPickupTimeEnd
          ? `${pc.requestedPickupTimeStart}-${pc.requestedPickupTimeEnd}`
          : pc.latestPickupTime || null;
      await expressV6IntentInterest({
        eventId: v6Response.intentEventId,
        requestId: lastRequestId || undefined,
        serviceDate: v6ServiceDate,
        datasetMode: 'synthetic_demo',
        normalizedMenu: v6Response.requestedMenuDisplay || pc.normalizedMenuName || null,
        maxBudgetSatang: pc.maxBudgetSatang,
        requestedPickupTime,
        primaryMismatchReason: v6Response.primaryMismatchReason || 'NO_MENU',
        attributedStallId: v6Response.attributedStallId ?? null,
      });
      if (reqSeq !== latestInterestSeqRef.current) return;
      setInterestSubmitted(true);
      onDemandIntentRecorded?.();
    } catch (err) {
      if (reqSeq !== latestInterestSeqRef.current) return;
      setInterestError(
        formatAiRecoveryErrorMessage(err, 'ไม่สามารถบันทึกความสนใจเมนูได้')
      );
    } finally {
      if (reqSeq === latestInterestSeqRef.current) {
        setIsSubmittingInterest(false);
      }
    }
  };

  const handleReset = () => {
    latestSearchSeqRef.current += 1;
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    setIsLoading(false);
    setQuery('');
    setAssistantReply('');
    setRecommendations([]);
    setV6Matches([]);
    setV6Alternatives([]);
    setV6Response(null);
    setParsedConstraints(null);
    setV6NoMatchHint(null);
    setErrorMsg(null);
    setInterestSubmitted(false);
    setInterestError(null);
  };

  const hasResults = Boolean(
    assistantReply ||
      recommendations.length > 0 ||
      v6Matches.length > 0 ||
      v6Alternatives.length > 0 ||
      v6NoMatchHint
  );

  return (
    <section
      id="ai-meal-assistant-card"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0B1729]">
            ให้ KINRAI AI ช่วยเลือก
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            {v6Mode
              ? 'บอกงบ ความชอบ หรือเวลาที่ต้องการรับ AI จะคัดจากเมนูที่ยังเปิดจองจริง'
              : 'บอกงบ เวลา หรือพิมพ์เมนูที่อยากกินได้เลย'}
          </p>
        </div>

        {hasResults && (
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[36px] px-3 text-sm font-semibold text-[#475569] hover:text-[#0B1729] hover:bg-[#F1F5F9] rounded-lg flex items-center gap-1 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
            <span>ล้างผลลัพธ์</span>
          </button>
        )}
      </div>

      {/* Natural Language Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk();
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          id="input-ai-meal-query"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={EXAMPLE_V6_PROMPT}
          className="flex-1 min-h-[46px] px-4 py-2.5 bg-[#F8FAFC] border border-slate-200 rounded-xl text-sm sm:text-base text-[#0B1729] placeholder:text-[#64748B] focus:bg-white focus:outline-none focus:border-[#F97316]"
        />
        <button
          id="btn-ai-meal-submit"
          type="submit"
          disabled={isLoading || !query.trim()}
          className="min-h-[46px] px-5 py-2.5 bg-[#F97316] hover:bg-orange-600 disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold rounded-xl text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Search className="w-4 h-4" />
          )}
          <span>{isLoading ? 'กำลังค้นหา...' : 'ค้นหาอาหารด้วย AI'}</span>
        </button>
      </form>

      {/* Transparent Analytics Consent Choice + Example Prompts */}
      {v6Mode ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-[#475569]">
            <span>ตัวอย่าง:</span>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void handleAsk(EXAMPLE_V6_PROMPT)}
              className="text-left font-semibold text-[#0B1729] hover:text-[#F97316] underline decoration-slate-300 underline-offset-4 cursor-pointer disabled:opacity-50"
            >
              “{EXAMPLE_V6_PROMPT}”
            </button>
            <button
              id="btn-ai-example-unmet"
              type="button"
              disabled={isLoading}
              onClick={() => void handleAsk(EXAMPLE_V6_UNMET_PROMPT)}
              className="text-left font-semibold text-[#0B1729] hover:text-[#F97316] underline decoration-slate-300 underline-offset-4 cursor-pointer disabled:opacity-50"
            >
              “{EXAMPLE_V6_UNMET_PROMPT}”
            </button>
          </div>

          <label
            htmlFor="toggle-demand-analytics"
            className="flex items-start gap-2 text-xs text-[#64748B] cursor-pointer select-none"
          >
            <input
              id="toggle-demand-analytics"
              type="checkbox"
              checked={allowDemandAnalytics}
              onChange={(e) => setAllowDemandAnalytics(e.target.checked)}
              className="mt-0.5 accent-[#F97316] cursor-pointer"
            />
            <span>
              อนุญาตให้บันทึกคำค้นหาเมนู งบ และเวลารับอาหารแบบไม่ระบุตัวตน (ไม่เก็บชื่อ ข้อมูลติดต่อ หรือข้อมูลสุขภาพ) เพื่อช่วยให้ร้านค้าเห็นความต้องการเมนูใหม่
            </span>
          </label>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {(QUICK_PROMPTS_LEGACY[language] || QUICK_PROMPTS_LEGACY.th).map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isLoading}
              onClick={() => void handleAsk(chip)}
              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#FFCC99]/40 text-[#0B1729] cursor-pointer transition-colors"
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3.5 flex items-center gap-2.5 text-sm font-medium text-[#0B1729]">
          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#F97316]" />
          <span>กำลังคัดเลือกเมนูและช่วงเวลารับอาหารที่พร้อมให้จอง...</span>
        </div>
      )}

      {/* Error State */}
      {errorMsg && !isLoading && (
        <div
          id="student-ai-error-banner"
          className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-sm text-[#0B1729] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F97316]" />
            <span>{errorMsg}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(query.trim() || lastQueryRef.current) && (
              <button
                type="button"
                onClick={() => void handleAsk(query.trim() || lastQueryRef.current)}
                className="min-h-[36px] px-3 py-1.5 bg-[#F97316] hover:bg-orange-600 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                ลองใหม่อีกครั้ง
              </button>
            )}
            {v6Mode && onFallbackToDiscover && (
              <button
                type="button"
                onClick={onFallbackToDiscover}
                className="min-h-[36px] px-3 py-1.5 bg-white hover:bg-[#F1F5F9] border border-slate-300 rounded-lg text-xs font-semibold text-[#0B1729] cursor-pointer whitespace-nowrap"
              >
                ค้นหาและกรองเมนูด้วยตนเอง
              </button>
            )}
          </div>
        </div>
      )}

      {/* Verified Recommendations & Honest No-Match Experience */}
      {!isLoading && hasResults && (
        <div className="space-y-4 pt-3 border-t border-slate-100">
          {assistantReply && (
            <p className="text-sm sm:text-base font-medium text-[#0B1729] leading-relaxed">
              {assistantReply}
            </p>
          )}

          {v6Mode && (
            <div className="space-y-4">
              {/* Honest No-Match Banner + Optional "แจ้งความสนใจเมนูนี้" */}
              {v6Response && !v6Response.isExactMatch && (
                <div
                  id="student-ai-nomatch-panel"
                  className="bg-[#FFCC99]/20 border border-[#F97316]/35 rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-base font-bold text-[#0B1729]">
                        {v6NoMatchHint || 'ยังไม่พบเมนูที่ตรงเงื่อนไขทั้งหมดในรอบนี้'}
                      </p>
                      <p className="text-xs sm:text-sm text-[#475569]">
                        ช่วยให้ร้านค้าเข้าใจความต้องการของนักศึกษามากขึ้น (ไม่มีการจองหรือคิดค่าใช้จ่ายล่วงหน้า)
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {v6Response.primaryMismatchReason === 'FULLY_BOOKED' &&
                        v6Response.waitlistHint &&
                        onSelectV6Match && (
                          <button
                            id="btn-goto-waitlist-slot"
                            type="button"
                            onClick={() =>
                              onSelectV6Match(
                                v6Response.waitlistHint!.offerId,
                                v6Response.waitlistHint!.slotId
                              )
                            }
                            className="min-h-[42px] px-4 py-2 bg-[#0B1729] hover:bg-slate-800 text-white rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Bell className="w-4 h-4 text-[#FFCC99]" />
                            <span>กดแจ้งเตือนรอบที่เต็ม</span>
                          </button>
                        )}

                      {v6Response.primaryMismatchReason !== 'FULLY_BOOKED' && (
                        <button
                          id="btn-express-menu-interest"
                          type="button"
                          disabled={isSubmittingInterest || interestSubmitted}
                          onClick={() => void handleExpressMenuInterest()}
                          className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                            interestSubmitted
                              ? 'bg-[#16A34A] text-white cursor-default'
                              : 'bg-[#F97316] hover:bg-orange-600 text-white cursor-pointer disabled:opacity-50'
                          }`}
                        >
                          {isSubmittingInterest ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : interestSubmitted ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <HeartHandshake className="w-4 h-4" />
                          )}
                          <span>
                            {interestSubmitted
                              ? 'แจ้งความสนใจเมนูนี้แล้ว'
                              : 'แจ้งความสนใจเมนูนี้'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {interestError && (
                    <p className="text-xs font-medium text-red-700">{interestError}</p>
                  )}
                </div>
              )}

              {/* Exact Matches Grid OR Genuine Alternatives Grid */}
              {(v6Matches.length > 0 || v6Alternatives.length > 0) && (
                <div className="space-y-2.5">
                  {!v6Response?.isExactMatch && v6Alternatives.length > 0 && (
                    <p className="text-xs sm:text-sm font-bold text-[#64748B]">
                      เมนูที่ยังเปิดรับจองจริงและตรงเงื่อนไขบางส่วน (ตัวเลือกทดแทน ไม่ใช่เมนูที่ค้นหาตรง):
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {(v6Matches.length > 0 ? v6Matches : v6Alternatives).map((m) => {
                      const verifiedReasons = buildVerifiedReasons(m, parsedConstraints);
                      const isAlternative = m.matchKind === 'alternative' || !v6Response?.isExactMatch;
                      return (
                        <div
                          key={`${m.offerId}-${m.slotId}`}
                          className="bg-[#F8FAFC] border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between"
                        >
                          <div>
                            <FoodVisualThumb
                              menuName={m.menuName}
                              className="w-full aspect-video"
                              roundedClassName="rounded-none"
                            />

                            <div className="p-4 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  {isAlternative && (
                                    <span className="text-[11px] font-bold text-[#64748B] block mb-0.5">
                                      ตัวเลือกทดแทนที่เปิดจองจริง
                                    </span>
                                  )}
                                  <h3 className="font-bold text-base text-[#0B1729] leading-snug">
                                    {m.menuName}
                                  </h3>
                                  <p className="text-sm text-[#475569] truncate">{m.stallName}</p>
                                </div>
                                <span className="text-lg font-bold text-[#F97316] shrink-0 tabular-nums">
                                  {satangToBaht(m.priceSatang)} บาท
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2 text-sm text-[#0B1729] tabular-nums">
                                <span className="inline-flex items-center gap-1.5 font-medium">
                                  <Clock className="w-4 h-4 text-[#F97316]" />
                                  รับ {m.slotLabel}
                                </span>
                                <span className="font-semibold text-emerald-700">
                                  เหลือ {m.availableQty} จาน
                                </span>
                              </div>

                              {verifiedReasons.length > 0 && (
                                <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-xs sm:text-sm font-medium text-[#0B1729]">
                                  {verifiedReasons.map((reasonLabel) => (
                                    <span key={reasonLabel} className="inline-flex items-center gap-1">
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>{reasonLabel}</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          {onSelectV6Match && (
                            <div className="px-4 pb-4">
                              <button
                                type="button"
                                onClick={() => onSelectV6Match(m.offerId, m.slotId)}
                                className="w-full min-h-[44px] px-4 py-2 bg-[#0B1729] hover:bg-slate-800 text-white rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                              >
                                เลือกจองเมนูนี้
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {!v6Mode && (
            <div className="space-y-2.5">
              {recommendations.map((rec) => {
                const item = menuItems.find((m) => m.id === rec.menuItemId);
                if (!item) return null;
                const resolvedOptions = resolveSelectedOptions(item, rec.matchedOptionNames);
                const optionsExtra = resolvedOptions.reduce((sum, opt) => sum + opt.price, 0);
                const unitPrice = item.price + optionsExtra;

                return (
                  <div
                    key={`${rec.menuItemId}-${rec.noteForChef}`}
                    className="bg-[#F1F5F9]/70 border border-slate-200 rounded-xl p-3 space-y-2.5"
                  >
                    <div className="flex gap-3">
                      <FoodVisualThumb menuName={item.name} className="w-16 h-16" />
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-sm text-[#0B1729]">
                            {translateData(item.name)}
                            {rec.quantity > 1 && <span className="text-[#F97316] ml-1">x{rec.quantity}</span>}
                          </h4>
                          <span className="text-sm font-bold text-[#F97316] tabular-nums shrink-0">
                            {unitPrice * rec.quantity} บาท
                          </span>
                        </div>
                        <p className="text-xs text-[#64748B] truncate">
                          {translateData(item.stallName)} · {item.prepTime} นาที
                        </p>
                        {rec.reason && (
                          <p className="text-xs text-[#64748B] leading-snug">{rec.reason}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => onAddToCart(item, rec.quantity, resolvedOptions, rec.noteForChef)}
                        className="min-h-[38px] px-2 bg-[#F97316] hover:bg-orange-600 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>ใส่ตะกร้า</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectItem(item)}
                        className="min-h-[38px] px-2 bg-white hover:bg-slate-50 text-[#0B1729] border border-slate-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>ปรับแต่ง</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExpressOrder(item)}
                        className="min-h-[38px] px-2 bg-[#0B1729] hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>จ่ายทันที</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
