import { Type } from '@google/genai';
import type {
  PlanExplanation,
  PlanningRecommendation,
  ServiceContextCode,
} from '../../src/domain/types.ts';
import { sanitizeServiceContext } from '../middleware/safety.ts';
import {
  callConfiguredGeminiJson,
  classifyGeminiError,
  FRIENDLY_AI_UNAVAILABLE_THAI,
  GeminiGuardError,
  getCachedInsight,
  getConfiguredGeminiModelId,
  recordGeminiCallMetric,
  recordGeminiFallbackRecovery,
  runDeduplicatedGeminiTask,
  setCachedInsight,
} from './geminiConfig.ts';

export function buildDeterministicPlanExplanation(params: {
  recommendation: PlanningRecommendation;
  vendorNote?: string;
  fallbackReason?: string;
  requestId?: string;
  errorCategory?: string;
}): PlanExplanation {
  const { forecastRun, slots, overflowSlotIds } = params.recommendation;
  const detectedContext = sanitizeServiceContext(params.vendorNote);
  const fullSlots = slots.filter((s) => s.available === 0);
  const openSlots = slots.filter((s) => s.available > 0);
  const peakSlot = [...slots].sort((a, b) => b.reservedWorkload - a.reservedWorkload)[0];

  const contextLabelMap: Record<ServiceContextCode, string> = {
    normal_class: 'วันเรียนปกติ',
    exam_week: 'ช่วงสอบกลางภาค/ปลายภาค',
    rain_forecast: 'พยากรณ์อากาศมีฝนตก',
    friday_early: 'วันศุกร์ช่วงบ่ายคนทยอยกลับ',
    campus_event: 'มีกิจกรรมภายในมหาวิทยาลัย',
  };

  const keyDrivers: string[] = [
    `ยอดจองยืนยันแล้วณ เวลา ${forecastRun.cutoffTime} น. อยู่ที่ ${forecastRun.confirmedPortions} จาน และฐานประวัติวันเดียวกันประเมินเพิ่มอีก ${forecastRun.predictedRemainingPortions} จาน (รวม ${forecastRun.estimatedTotalPortions} จาน)`,
    fullSlots.length > 0
      ? `มี ${fullSlots.length} ช่วงเวลาที่โควตาจองล่วงหน้าเต็มแล้ว (${fullSlots.map((s) => s.startTime).join(', ')}) ขณะที่ยังมี ${openSlots.length} ช่วงเวลาที่เปิดรับเพิ่มได้`
      : `ทุกช่วงเวลายังมีที่ว่างสำหรับจองล่วงหน้า โดยช่วงยอดนิยมสูงสุดคือ ${peakSlot?.label || '-'} (${peakSlot?.reservedWorkload || 0}/${peakSlot?.preorderLimit || 0})`,
  ];

  if (overflowSlotIds.length > 0) {
    keyDrivers.push(
      `พบ ${overflowSlotIds.length} ช่วงเวลาที่ยอดจองยืนยันแล้วเกินโควตาที่ปรับใหม่ ต้องเร่งเตรียมอาหารรองรับ`
    );
  }

  const shortfallMenus = forecastRun.menuBreakdown.filter((m) => m.shortfallVsStock > 0);
  const actionChecklist: string[] = [
    shortfallMenus.length > 0
      ? `เติมสต็อกวัตถุดิบเพิ่มเติมสำหรับ: ${shortfallMenus.map((m) => `${m.menuName} (+${m.shortfallVsStock} จาน)`).join(', ')}`
      : `สต็อกตั้งต้นครอบคลุมแผนเตรียม ${forecastRun.estimatedTotalPortions} จานในบริบท${contextLabelMap[detectedContext]}แล้ว`,
    peakSlot
      ? `เตรียมวัตถุดิบตั้งต้นล่วงหน้าก่อนช่วงเวลาเร่งด่วน ${peakSlot.startTime} น. และคงโควตา Walk-in ${peakSlot.walkInReserve} จาน/ช่วง`
      : 'ตรวจสอบกำลังผลิตและช่องรับอาหารก่อนเปิดให้บริการ',
    'กดยืนยันแผนเพื่ออัปเดตสถานะพร้อมรับจอง และบันทึกยอดขาย/ของเหลือเมื่อปิดร้านเพื่อสร้างข้อมูลเทรนโมเดลจริง',
  ];

  return {
    summary: `แผนการเตรียมอาหารอ้างอิงจากยอดจองยืนยัน ${forecastRun.confirmedPortions} จาน บวกประมาณการฐานข้อมูล ${forecastRun.predictedRemainingPortions} จาน รวม ${forecastRun.estimatedTotalPortions} จาน (${forecastRun.method}) โดยค่าความไม่แน่นอนยังไม่ถูก Calibrate`,
    keyDrivers,
    capacityTradeoff:
      `กันโควตา Walk-in รวม ${params.recommendation.totalWalkInReserve} หน่วย และ Buffer ความปลอดภัย ${params.recommendation.totalBuffer} หน่วย จากกำลังผลิตรวม ${params.recommendation.totalSlotCapacity} หน่วย เพื่อลดปัญหาคิวชนกันหน้าร้าน`,
    actionChecklist,
    detectedContext,
    source: 'deterministic_fallback',
    modelUsed: 'deterministic-template-v1',
    fallbackReason: params.fallbackReason,
    requestId: params.requestId,
    errorCategory: params.errorCategory,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Uses Gemini strictly as a READ-ONLY explainer over validated server numbers and context extraction.
 * Never passes student PII, order notes, or allows Gemini to alter numeric forecast/slot quantities.
 */
export async function generateGroundedPlanExplanation(params: {
  recommendation: PlanningRecommendation;
  vendorNote?: string;
  language?: string;
  requestId?: string;
  sessionKey?: string;
  ipKey?: string;
}): Promise<PlanExplanation> {
  const modelId = getConfiguredGeminiModelId();
  if (!process.env.GEMINI_API_KEY) {
    recordGeminiFallbackRecovery({
      endpoint: '/api/planning/explain',
      modelId,
      errorCategory: 'missing_key',
      requestId: params.requestId,
      alreadyCounted: false,
    });
    return buildDeterministicPlanExplanation({
      recommendation: params.recommendation,
      vendorNote: params.vendorNote,
      fallbackReason: `${FRIENDLY_AI_UNAVAILABLE_THAI} — แสดงคำอธิบายตามเกณฑ์ระบบ`,
      requestId: params.requestId,
      errorCategory: 'missing_key',
    });
  }

  // Strictly aggregate numeric summary (Zero PII, allowlisted IDs/names only)
  const { forecastRun, slots } = params.recommendation;
  const readOnlyAggregate = {
    datasetMode: forecastRun.datasetMode,
    serviceDate: forecastRun.serviceDate,
    cutoffTime: forecastRun.cutoffTime,
    method: forecastRun.method,
    uncertaintyStatus: forecastRun.uncertaintyStatus,
    confirmedPortions: forecastRun.confirmedPortions,
    predictedRemainingPortions: forecastRun.predictedRemainingPortions,
    estimatedTotalPortions: forecastRun.estimatedTotalPortions,
    vendorContextNote: (params.vendorNote || '').trim().slice(0, 180),
    menus: forecastRun.menuBreakdown.map((m) => ({
      menuId: m.menuId,
      menuName: m.menuName,
      confirmed: m.confirmedPortions,
      predictedRemaining: m.predictedRemainingPortions,
      recommendedPrep: m.recommendedPrepQty,
      openingStock: m.openingStock,
      shortfallVsStock: m.shortfallVsStock,
    })),
    slots: slots.map((s) => ({
      label: s.label,
      capacity: s.capacity,
      walkInReserve: s.walkInReserve,
      buffer: s.buffer,
      preorderLimit: s.preorderLimit,
      reserved: s.reservedWorkload,
      available: s.available,
      isOverflow: s.isOverflow,
    })),
  };

  const replyLang =
    params.language === 'zh' ? 'Chinese' : params.language === 'en' ? 'English' : 'Thai';

  const cacheKey = `plan_explain|${modelId}|${replyLang}|${JSON.stringify(readOnlyAggregate)}`;
  const cached = getCachedInsight<PlanExplanation>(cacheKey);
  if (cached) {
    recordGeminiCallMetric({
      endpoint: '/api/planning/explain',
      modelId: cached.modelUsed,
      outcome: 'cached',
      latencyMs: 0,
      requestId: params.requestId,
      rateLimiterDecision: 'bypassed_cache',
      cacheStatus: 'hit',
      httpStatus: 200,
    });
    return {
      ...cached,
      requestId: params.requestId,
    };
  }

  try {
    return await runDeduplicatedGeminiTask(cacheKey, async (lockStatus) => {
      const result = await callConfiguredGeminiJson({
        endpoint: '/api/planning/explain',
        requestId: params.requestId,
        sessionKey: params.sessionKey,
        ipKey: params.ipKey,
        lockStatus,
        systemInstruction:
          `Read-only Operations Explainer for KINRAI AI. Respond in ${replyLang}. ` +
          `Explain ONLY supplied numbers. Never invent totals, revenue, or accuracy claims. ` +
          `Classify vendorContextNote into normal_class | exam_week | rain_forecast | friday_early | campus_event.`,
        contents: JSON.stringify(readOnlyAggregate),
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            keyDrivers: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            capacityTradeoff: { type: Type.STRING },
            actionChecklist: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            detectedContext: {
              type: Type.STRING,
              description: 'normal_class | exam_week | rain_forecast | friday_early | campus_event',
            },
          },
          required: ['summary', 'keyDrivers', 'capacityTradeoff', 'actionChecklist', 'detectedContext'],
        },
      });

      const parsed = JSON.parse(result.text) as Partial<PlanExplanation>;
      if (!parsed.summary || !Array.isArray(parsed.keyDrivers) || !Array.isArray(parsed.actionChecklist)) {
        throw new GeminiGuardError(
          502,
          'Invalid explanation payload schema from Gemini.',
          'invalid_output',
          'invalid_output',
          false
        );
      }

      const explanation: PlanExplanation = {
        summary: String(parsed.summary).slice(0, 500),
        keyDrivers: parsed.keyDrivers.slice(0, 4).map((x) => String(x).slice(0, 220)),
        capacityTradeoff: String(parsed.capacityTradeoff || '').slice(0, 350),
        actionChecklist: parsed.actionChecklist.slice(0, 4).map((x) => String(x).slice(0, 220)),
        detectedContext: sanitizeServiceContext(parsed.detectedContext),
        source: 'gemini',
        modelUsed: result.modelUsed,
        requestId: params.requestId,
        generatedAt: new Date().toISOString(),
      };
      setCachedInsight(cacheKey, explanation);
      return explanation;
    });
  } catch (err: unknown) {
    const classified = classifyGeminiError(err);
    recordGeminiFallbackRecovery({
      endpoint: '/api/planning/explain',
      modelId,
      errorCategory: classified.category,
      requestId: params.requestId,
      alreadyCounted: err instanceof GeminiGuardError,
    });
    return buildDeterministicPlanExplanation({
      recommendation: params.recommendation,
      vendorNote: params.vendorNote,
      fallbackReason: `${classified.message} — แสดงคำอธิบายตามเกณฑ์ระบบ`,
      requestId: params.requestId,
      errorCategory: classified.category,
    });
  }
}
