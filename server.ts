import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { Type } from "@google/genai";
import { apiRateLimiter } from "./server/middleware/safety.ts";
import { demoPlanningRepo, PlanningDomainError } from "./server/services/planningService.ts";
import { generateGroundedPlanExplanation } from "./server/services/explainService.ts";
import { v6Repo, V6DomainError } from "./server/services/v6ReservationService.ts";
import {
  generateGroundedBusinessInsight,
  generateGroundedBusinessOpportunityInsight,
  generateVendorReservationDraft,
  runGroundedStudentAssistant,
} from "./server/services/v6AiService.ts";
import {
  callConfiguredGeminiJson,
  classifyGeminiError,
  getGeminiUsageSnapshot,
} from "./server/services/geminiConfig.ts";
import { getBangkokCurrentTimeHHMM } from "./src/domain/v6Reservation.ts";
import { DEFAULT_CUTOFF_TIME, DEFAULT_DEMO_SERVICE_DATE, getBangkokServiceDate } from "./src/domain/date.ts";
import type { DatasetMode, ReservationStatus } from "./src/domain/types.ts";
import type {
  DemandIntentEvent,
  OfferStatus,
  SlotStatus,
  V6DatasetMode,
  V6DemoScenarioId,
  V6ReservationStatus,
} from "./src/domain/v6Types.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface TranslateNoteResponse {
  isForeign: boolean;
  detectedLanguage: string;
  translatedThai: string;
  allergenAlert: string;
}

async function startServer() {
  const app = express();
  // Trust reverse proxy headers (X-Forwarded-For) so concurrent external users get distinct IPs
  app.set("trust proxy", 1);
  app.use(express.json());
  app.use("/api", apiRateLimiter);

  const sanitizeOpaqueToken = (raw: unknown, maxLen = 64): string => {
    if (typeof raw !== "string") return "";
    return raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, maxLen);
  };

  const extractAiRequestContext = (req: Request, res: Response) => {
    const headerReqId = sanitizeOpaqueToken(
      req.get("X-Client-Request-Id") || req.get("X-Request-Id")
    );
    const bodyReqId = sanitizeOpaqueToken(
      (req.body as { clientRequestId?: unknown } | undefined)?.clientRequestId
    );
    const requestId =
      headerReqId ||
      bodyReqId ||
      `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    const rawIp = (req.ip || req.socket.remoteAddress || "unknown")
      .replace(/[^a-zA-Z0-9:._-]/g, "")
      .slice(0, 64);
    const sessionToken = sanitizeOpaqueToken(req.get("X-Kinrai-Session-Id"));
    const sessionKey = sessionToken ? `${rawIp}::${sessionToken}` : `${rawIp}::__nosess__`;

    res.setHeader("X-Request-Id", requestId);

    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    };
    const cleanup = () => {
      res.removeListener("close", onClose);
    };
    res.on("close", onClose);
    res.once("finish", cleanup);

    return {
      requestId,
      sessionKey,
      ipKey: rawIp,
      abortSignal: controller.signal,
      cleanup,
    };
  };

  const sendClassifiedAiError = (
    res: Response,
    err: unknown,
    logLabel: string,
    requestId: string
  ) => {
    const classified = classifyGeminiError(err);
    console.warn(`${logLabel} failed:`, classified.status, classified.category, requestId);
    res.status(classified.status).json({
      error: classified.message,
      errorCategory: classified.category,
      shortReason: classified.shortReason,
      retryable: classified.retryable,
      requestId,
    });
  };

  const handlePlanningError = (res: Response, err: unknown, fallbackMessage: string) => {
    if (err instanceof PlanningDomainError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    const msg = err instanceof Error ? err.message : fallbackMessage;
    res.status(500).json({ error: msg });
  };

  app.post("/api/ai/translate-note", async (req: Request, res: Response) => {
    const aiCtx = extractAiRequestContext(req, res);
    try {
      const { note, itemName } = req.body as { note?: string; itemName?: string };

      if (!note || typeof note !== "string" || !note.trim()) {
        res.status(400).json({ error: "Order note is required.", requestId: aiCtx.requestId });
        return;
      }

      const trimmedNote = note.trim().slice(0, 500);
      const prompt = [
        itemName ? `Menu item: ${itemName}` : null,
        `Customer order note: "${trimmedNote}"`,
      ]
        .filter(Boolean)
        .join("\n");

      const response = await callConfiguredGeminiJson({
        endpoint: "/api/ai/translate-note",
        requestId: aiCtx.requestId,
        sessionKey: aiCtx.sessionKey,
        ipKey: aiCtx.ipKey,
        abortSignal: aiCtx.abortSignal,
        contents: prompt,
        systemInstruction:
          "Translate the customer's canteen order note into clear Thai kitchen phrasing. " +
          "Set isForeign=true if non-Thai/mixed; set detectedLanguage; set translatedThai; " +
          "put a short urgent Thai warning in allergenAlert only if allergy/dietary restriction is stated, else ''.",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isForeign: { type: Type.BOOLEAN },
            detectedLanguage: { type: Type.STRING },
            translatedThai: { type: Type.STRING },
            allergenAlert: { type: Type.STRING },
          },
          required: ["isForeign", "detectedLanguage", "translatedThai", "allergenAlert"],
        },
      });

      const parsed = JSON.parse(response.text) as TranslateNoteResponse;

      res.json({
        isForeign: Boolean(parsed.isForeign),
        detectedLanguage: parsed.detectedLanguage || "Unknown",
        translatedThai: parsed.translatedThai || trimmedNote,
        allergenAlert: parsed.allergenAlert || "",
        requestId: aiCtx.requestId,
      });
    } catch (err: unknown) {
      sendClassifiedAiError(res, err, "AI translate-note", aiCtx.requestId);
    } finally {
      aiCtx.cleanup();
    }
  });

  // AI Smart Meal Picker & Natural Language Order Parser
  app.post("/api/ai/recommend-or-order", async (req: Request, res: Response) => {
    const aiCtx = extractAiRequestContext(req, res);
    try {
      const { query, menuItems, language } = req.body as {
        query?: string;
        language?: string;
        menuItems?: Array<{
          id: string;
          name: string;
          price: number;
          category: string;
          stallName: string;
          prepTime: number;
          available: boolean;
          stock?: number;
          description?: string;
          customization?: Array<{
            title: string;
            options: Array<{ name: string; price: number }>;
          }>;
        }>;
      };

      if (!query || typeof query !== "string" || !query.trim()) {
        res.status(400).json({ error: "กรุณาพิมพ์ความต้องการหรือเมนูที่อยากสั่ง", requestId: aiCtx.requestId });
        return;
      }

      const inStockItems = (menuItems || []).filter(
        (item) => item.available && (item.stock === undefined || item.stock > 0)
      );

      if (inStockItems.length === 0) {
        res.status(400).json({ error: "ขณะนี้ไม่มีเมนูพร้อมขายในระบบ", requestId: aiCtx.requestId });
        return;
      }

      const catalogSummary = inStockItems.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price,
        category: item.category,
        stallName: item.stallName,
        prepTimeMinutes: item.prepTime,
        description: item.description || "",
        options: (item.customization || []).map((c) => ({
          group: c.title,
          choices: c.options.map((o) => `${o.name} (+฿${o.price})`),
        })),
      }));

      const replyLang =
        language === "zh" ? "Chinese" : language === "en" ? "English" : "Thai";

      const response = await callConfiguredGeminiJson({
        endpoint: "/api/ai/recommend-or-order",
        requestId: aiCtx.requestId,
        sessionKey: aiCtx.sessionKey,
        ipKey: aiCtx.ipKey,
        abortSignal: aiCtx.abortSignal,
        contents: JSON.stringify({
          query: query.trim().slice(0, 400),
          catalog: catalogSummary,
        }),
        systemInstruction:
          `Reply in ${replyLang}. Pick 1-3 best matching dishes using exact menuItemId from catalog only. ` +
          `Match any requested option names into matchedOptionNames and special notes into noteForChef. Keep assistantReply to 1-2 sentences.`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            assistantReply: { type: Type.STRING },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  menuItemId: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  quantity: { type: Type.INTEGER },
                  matchedOptionNames: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  noteForChef: { type: Type.STRING },
                },
                required: ["menuItemId", "reason", "quantity", "matchedOptionNames", "noteForChef"],
              },
            },
          },
          required: ["assistantReply", "recommendations"],
        },
      });

      const parsed = JSON.parse(response.text) as {
        assistantReply?: string;
        recommendations?: Array<{
          menuItemId: string;
          reason: string;
          quantity?: number;
          matchedOptionNames?: string[];
          noteForChef?: string;
        }>;
      };

      const validIds = new Set(inStockItems.map((i) => i.id));
      const cleanRecommendations = (parsed.recommendations || [])
        .filter((rec) => validIds.has(rec.menuItemId))
        .slice(0, 3)
        .map((rec) => ({
          menuItemId: rec.menuItemId,
          reason: rec.reason || "",
          quantity: Math.max(1, Math.min(10, Number(rec.quantity) || 1)),
          matchedOptionNames: Array.isArray(rec.matchedOptionNames) ? rec.matchedOptionNames : [],
          noteForChef: rec.noteForChef || "",
        }));

      res.json({
        assistantReply: parsed.assistantReply || "",
        recommendations: cleanRecommendations,
        requestId: aiCtx.requestId,
      });
    } catch (err: unknown) {
      sendClassifiedAiError(res, err, "AI recommend-or-order", aiCtx.requestId);
    } finally {
      aiCtx.cleanup();
    }
  });

  // AI Promo Copywriter for Vendor View / Chef Console
  app.post("/api/ai/promo-copy", async (req: Request, res: Response) => {
    const aiCtx = extractAiRequestContext(req, res);
    try {
      const { itemName, stallName, originalPrice, promoPrice, promoType, discountValue, language } =
        req.body as {
          itemName?: string;
          stallName?: string;
          originalPrice?: number;
          promoPrice?: number;
          promoType?: string;
          discountValue?: number;
          language?: string;
        };

      const copyLang =
        language === "zh" ? "Chinese" : language === "en" ? "English" : "Thai";

      const response = await callConfiguredGeminiJson({
        endpoint: "/api/ai/promo-copy",
        requestId: aiCtx.requestId,
        sessionKey: aiCtx.sessionKey,
        ipKey: aiCtx.ipKey,
        abortSignal: aiCtx.abortSignal,
        contents: JSON.stringify({
          itemName: itemName || "เมนูพิเศษประจำวัน",
          stallName: stallName || "โรงอาหาร ม.วงษ์ชวลิตกุล",
          originalPrice,
          promoPrice,
          promoType: promoType || "discount",
          discountValue,
        }),
        systemInstruction:
          `Write a short appetizing canteen promo title (<65 chars) and description (<140 chars) in ${copyLang}.`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
          },
          required: ["title", "description"],
        },
      });

      const parsed = JSON.parse(response.text) as { title?: string; description?: string };

      res.json({
        title: parsed.title || "",
        description: parsed.description || "",
        requestId: aiCtx.requestId,
      });
    } catch (err: unknown) {
      sendClassifiedAiError(res, err, "AI promo-copy", aiCtx.requestId);
    } finally {
      aiCtx.cleanup();
    }
  });

  // AI Next-Day Food & Ingredient Prep Forecaster for Vendors
  app.post("/api/ai/next-day-forecast", async (req: Request, res: Response) => {
    const aiCtx = extractAiRequestContext(req, res);
    try {
      const {
        stallFilter,
        todayOrders,
        menuStock,
        votingData,
        tomorrowContext,
        language,
      } = req.body as {
        stallFilter?: string;
        tomorrowContext?: string;
        language?: string;
        todayOrders?: Array<{
          queueNumber: string;
          stallName: string;
          totalAmount: number;
          status: string;
          createdAt: string;
          items: Array<{ name: string; quantity: number; price: number }>;
        }>;
        menuStock?: Array<{
          name: string;
          stallName: string;
          price: number;
          stock: number;
          maxStock: number;
          available: boolean;
        }>;
        votingData?: Array<{
          name: string;
          stallName: string;
          price: number;
          votes: number;
          preOrdersCount: number;
        }>;
      };

      const replyLang =
        language === "zh" ? "Chinese" : language === "en" ? "English" : "Thai";

      const payload = {
        stallFilter: stallFilter || "ทั้งหมด",
        tomorrowContext: tomorrowContext?.trim() || "วันเรียนปกติ",
        todayOrdersCount: (todayOrders || []).length,
        todayTotalRevenue: (todayOrders || []).reduce((s, o) => s + (o.totalAmount || 0), 0),
        todayOrders: (todayOrders || []).slice(0, 40),
        menuStockSnapshot: (menuStock || []).slice(0, 30),
        tomorrowVotesAndPreOrders: (votingData || []).slice(0, 15),
      };

      const response = await callConfiguredGeminiJson({
        endpoint: "/api/ai/next-day-forecast",
        requestId: aiCtx.requestId,
        sessionKey: aiCtx.sessionKey,
        ipKey: aiCtx.ipKey,
        abortSignal: aiCtx.abortSignal,
        contents: JSON.stringify(payload),
        systemInstruction:
          `Kitchen demand planner for KINRAI @ VU. Reply in ${replyLang}. ` +
          `Summarize today's sales/stock/votes and produce realistic tomorrow dishForecasts and ingredientPlan.`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summaryInsight: { type: Type.STRING },
            totalEstimatedDishes: { type: Type.INTEGER },
            estimatedRevenue: { type: Type.NUMBER },
            wasteReductionTip: { type: Type.STRING },
            dishForecasts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  menuName: { type: Type.STRING },
                  stallName: { type: Type.STRING },
                  todaySignal: { type: Type.STRING },
                  tomorrowPrepQty: { type: Type.INTEGER },
                  confidence: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: [
                  "menuName",
                  "stallName",
                  "todaySignal",
                  "tomorrowPrepQty",
                  "confidence",
                  "reason",
                ],
              },
            },
            ingredientPlan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  ingredient: { type: Type.STRING },
                  amount: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  note: { type: Type.STRING },
                },
                required: ["ingredient", "amount", "unit", "note"],
              },
            },
          },
          required: [
            "summaryInsight",
            "totalEstimatedDishes",
            "estimatedRevenue",
            "wasteReductionTip",
            "dishForecasts",
            "ingredientPlan",
          ],
        },
      });

      const parsed = JSON.parse(response.text);
      res.json({ ...parsed, requestId: aiCtx.requestId });
    } catch (err: unknown) {
      sendClassifiedAiError(res, err, "AI next-day-forecast", aiCtx.requestId);
    } finally {
      aiCtx.cleanup();
    }
  });

  // Feature #4: AI Tomorrow Specials Creator (Suggest dishes & publish to TomorrowSpecialsVote)
  app.post("/api/ai/suggest-tomorrow-specials", async (req: Request, res: Response) => {
    const aiCtx = extractAiRequestContext(req, res);
    try {
      const {
        stallFilter,
        leftoverIngredients,
        todayOrders,
        menuStock,
        existingVotingNames,
        language,
      } = req.body as {
        stallFilter?: string;
        leftoverIngredients?: string;
        todayOrders?: Array<{
          stallName: string;
          items: Array<{ name: string; quantity: number }>;
        }>;
        menuStock?: Array<{
          name: string;
          stallName: string;
          price: number;
          stock: number;
        }>;
        existingVotingNames?: string[];
        language?: string;
      };

      const replyLang =
        language === "zh" ? "Chinese" : language === "en" ? "English" : "Thai";

      const validStalls = [
        "ครัวเจ๊สมศรี อาหารตามสั่ง",
        "ร้านข้าวมันไก่ VU",
        "ก๋วยเตี๋ยวเรือมิตรภาพ",
        "เย็นใจ ชงดี & เบเกอรี่",
        "ร้านข้าวแกงปักษ์ใต้ เมืองคอน",
      ];

      const payload = {
        stallFilter: stallFilter && stallFilter !== "ทั้งหมด" ? stallFilter : "ทั้งหมด",
        validStalls,
        leftoverIngredients: (leftoverIngredients || "").trim().slice(0, 300),
        todayOrdersSample: (todayOrders || []).slice(0, 25),
        remainingStockSample: (menuStock || []).slice(0, 25),
        avoidDuplicateNames: (existingVotingNames || []).slice(0, 20),
      };

      const response = await callConfiguredGeminiJson({
        endpoint: "/api/ai/suggest-tomorrow-specials",
        requestId: aiCtx.requestId,
        sessionKey: aiCtx.sessionKey,
        ipKey: aiCtx.ipKey,
        abortSignal: aiCtx.abortSignal,
        contents: JSON.stringify(payload),
        systemInstruction:
          `Reply in ${replyLang}. Suggest 3 student-friendly special dishes (35-75 THB) using validStalls and avoiding avoidDuplicateNames. ` +
          `imageCategory must be one of: thai_stirfry, chicken_rice, noodles, drink_dessert, curry_rice.`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            strategyNote: { type: Type.STRING },
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  stallName: { type: Type.STRING },
                  suggestedPrice: { type: Type.INTEGER },
                  reason: { type: Type.STRING },
                  imageCategory: { type: Type.STRING },
                },
                required: ["name", "stallName", "suggestedPrice", "reason", "imageCategory"],
              },
            },
          },
          required: ["strategyNote", "suggestions"],
        },
      });

      const parsed = JSON.parse(response.text);
      res.json({ ...parsed, requestId: aiCtx.requestId });
    } catch (err: unknown) {
      sendClassifiedAiError(res, err, "AI suggest-tomorrow-specials", aiCtx.requestId);
    } finally {
      aiCtx.cleanup();
    }
  });

  // =========================================================================
  // KINRAI AI National Final: Deterministic Demand & Capacity Coordination APIs
  // =========================================================================

  app.get("/api/planning/slots", (req: Request, res: Response) => {
    try {
      const stallId = typeof req.query.stallId === "string" ? req.query.stallId : "stall_1";
      const serviceDate =
        typeof req.query.serviceDate === "string"
          ? req.query.serviceDate
          : DEFAULT_DEMO_SERVICE_DATE;
      const slots = demoPlanningRepo.getSlots(stallId, serviceDate);
      res.json({ stallId, serviceDate, datasetMode: "synthetic_demo", slots });
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถโหลดช่วงเวลารับอาหารได้");
    }
  });

  app.get("/api/planning/menus", (req: Request, res: Response) => {
    try {
      const stallId = typeof req.query.stallId === "string" ? req.query.stallId : undefined;
      const menus = demoPlanningRepo.getMenuStocks(stallId);
      res.json({ menus });
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถโหลดข้อมูลสต็อกเมนูได้");
    }
  });

  app.post("/api/planning/forecast", (req: Request, res: Response) => {
    try {
      const { stallId, serviceDate, cutoffTime, datasetMode } = req.body as {
        stallId?: string;
        serviceDate?: string;
        cutoffTime?: string;
        datasetMode?: DatasetMode;
      };
      const forecast = demoPlanningRepo.createForecast({
        stallId: stallId || "stall_1",
        serviceDate: serviceDate || DEFAULT_DEMO_SERVICE_DATE,
        cutoffTime: cutoffTime || DEFAULT_CUTOFF_TIME,
        datasetMode: datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo",
      });
      res.json(forecast);
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถคำนวณพยากรณ์ความต้องการได้");
    }
  });

  app.post("/api/planning/recommend", (req: Request, res: Response) => {
    try {
      const { stallId, serviceDate, cutoffTime, datasetMode } = req.body as {
        stallId?: string;
        serviceDate?: string;
        cutoffTime?: string;
        datasetMode?: DatasetMode;
      };
      const recommendation = demoPlanningRepo.getRecommendation({
        stallId: stallId || "stall_1",
        serviceDate: serviceDate || DEFAULT_DEMO_SERVICE_DATE,
        cutoffTime: cutoffTime || DEFAULT_CUTOFF_TIME,
        datasetMode: datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo",
      });
      res.json(recommendation);
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถสร้างคำแนะนำแผนการเตรียมอาหารได้");
    }
  });

  app.post("/api/planning/explain", async (req: Request, res: Response) => {
    const aiCtx = extractAiRequestContext(req, res);
    try {
      const { stallId, serviceDate, cutoffTime, vendorNote, language } = req.body as {
        stallId?: string;
        serviceDate?: string;
        cutoffTime?: string;
        vendorNote?: string;
        language?: string;
      };
      const recommendation = demoPlanningRepo.getRecommendation({
        stallId: stallId || "stall_1",
        serviceDate: serviceDate || DEFAULT_DEMO_SERVICE_DATE,
        cutoffTime: cutoffTime || DEFAULT_CUTOFF_TIME,
        datasetMode: "synthetic_demo",
      });
      const explanation = await generateGroundedPlanExplanation({
        recommendation,
        vendorNote,
        language,
        requestId: aiCtx.requestId,
        sessionKey: aiCtx.sessionKey,
        ipKey: aiCtx.ipKey,
      });
      res.json({ explanation, recommendation, requestId: aiCtx.requestId });
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถสรุปคำอธิบายแผนการเตรียมอาหารได้");
    } finally {
      aiCtx.cleanup();
    }
  });

  app.post("/api/planning/approve", (req: Request, res: Response) => {
    try {
      const { stallId, serviceDate, forecastRunId, menuOverrides, approvedBy, notes } =
        req.body as {
          stallId?: string;
          serviceDate?: string;
          forecastRunId?: string;
          menuOverrides?: Record<string, number>;
          approvedBy?: string;
          notes?: string;
        };
      const approvedPlan = demoPlanningRepo.approvePlan({
        stallId: stallId || "stall_1",
        serviceDate: serviceDate || DEFAULT_DEMO_SERVICE_DATE,
        forecastRunId: forecastRunId || `run_${Date.now()}`,
        menuOverrides,
        approvedBy: approvedBy || "vendor_demo",
        notes,
      });
      res.json({ approvedPlan });
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถอนุมัติแผนเตรียมอาหารได้");
    }
  });

  app.post("/api/planning/capacity", async (req: Request, res: Response) => {
    try {
      const { stallId, serviceDate, slotId, capacity, walkInReserve, buffer } = req.body as {
        stallId?: string;
        serviceDate?: string;
        slotId?: string;
        capacity?: number;
        walkInReserve?: number;
        buffer?: number;
      };
      if (!slotId) {
        res.status(400).json({ error: "กรุณาระบุ slotId ที่ต้องการแก้ไข" });
        return;
      }
      const result = await demoPlanningRepo.updateSlotCapacity({
        stallId: stallId || "stall_1",
        serviceDate: serviceDate || DEFAULT_DEMO_SERVICE_DATE,
        slotId,
        capacity: Number(capacity),
        walkInReserve: Number(walkInReserve),
        buffer: Number(buffer),
      });
      res.json(result);
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถอัปเดตกำลังการผลิตช่วงเวลาได้");
    }
  });

  app.get("/api/reservations", (req: Request, res: Response) => {
    try {
      const stallId = typeof req.query.stallId === "string" ? req.query.stallId : undefined;
      const serviceDate =
        typeof req.query.serviceDate === "string" ? req.query.serviceDate : undefined;
      const datasetMode =
        req.query.datasetMode === "live_pilot"
          ? "live_pilot"
          : req.query.datasetMode === "synthetic_demo"
          ? "synthetic_demo"
          : undefined;
      const reservations = demoPlanningRepo.listReservations({
        stallId,
        serviceDate,
        datasetMode,
      });
      res.json({ reservations });
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถโหลดรายการจองได้");
    }
  });

  app.post("/api/reservations", async (req: Request, res: Response) => {
    try {
      const { ownerUid, stallId, serviceDate, slotId, items, idempotencyKey, confirmedAt, note } =
        req.body as {
          ownerUid?: string;
          stallId?: string;
          serviceDate?: string;
          slotId?: string;
          items?: Array<{ menuId: string; quantity: number; notes?: string }>;
          idempotencyKey?: string;
          confirmedAt?: string;
          note?: string;
        };

      if (!slotId) {
        res.status(400).json({ error: "กรุณาเลือกช่วงเวลารับอาหาร" });
        return;
      }

      const result = await demoPlanningRepo.createReservation({
        ownerUid: ownerUid || "demo_student",
        stallId: stallId || "stall_1",
        serviceDate: serviceDate || DEFAULT_DEMO_SERVICE_DATE,
        slotId,
        items: items || [],
        idempotencyKey,
        confirmedAt,
        note,
      });

      res.status(result.idempotentReplay ? 200 : 201).json(result);
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถสร้างการจองช่วงเวลาได้");
    }
  });

  app.post("/api/reservations/:id/cancel", async (req: Request, res: Response) => {
    try {
      const result = await demoPlanningRepo.cancelReservation(req.params.id);
      res.json(result);
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถยกเลิกรายการจองได้");
    }
  });

  app.post("/api/reservations/:id/status", async (req: Request, res: Response) => {
    try {
      const { status } = req.body as { status?: ReservationStatus };
      const allowed: ReservationStatus[] = [
        "confirmed",
        "cooking",
        "ready",
        "fulfilled",
        "cancelled",
        "expired",
      ];
      if (!status || !allowed.includes(status)) {
        res.status(400).json({ error: "สถานะคำสั่งจองไม่ถูกต้อง" });
        return;
      }
      const reservation = await demoPlanningRepo.updateReservationStatus(req.params.id, status);
      res.json({ reservation });
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถอัปเดตสถานะการจองได้");
    }
  });

  app.get("/api/observations/close-day", (req: Request, res: Response) => {
    try {
      const stallId = typeof req.query.stallId === "string" ? req.query.stallId : "stall_1";
      const serviceDate =
        typeof req.query.serviceDate === "string"
          ? req.query.serviceDate
          : DEFAULT_DEMO_SERVICE_DATE;
      const record = demoPlanningRepo.getCloseDay(stallId, serviceDate);
      res.json({ record });
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถโหลดข้อมูลปิดยอดวันได้");
    }
  });

  app.post("/api/observations/close-day", (req: Request, res: Response) => {
    try {
      const body = req.body as {
        stallId?: string;
        serviceDate?: string;
        actualPreorderFulfilled?: number;
        actualWalkInServed?: number;
        wastePortions?: number;
        stockoutOccurred?: boolean;
        unmetRequests?: number;
        avoidableCostPerPortion?: number;
        notes?: string;
        datasetMode?: DatasetMode;
      };
      const record = demoPlanningRepo.recordCloseDay({
        stallId: body.stallId || "stall_1",
        serviceDate: body.serviceDate || DEFAULT_DEMO_SERVICE_DATE,
        actualPreorderFulfilled: Number(body.actualPreorderFulfilled) || 0,
        actualWalkInServed: Number(body.actualWalkInServed) || 0,
        wastePortions: Number(body.wastePortions) || 0,
        stockoutOccurred: Boolean(body.stockoutOccurred),
        unmetRequests: Number(body.unmetRequests) || 0,
        avoidableCostPerPortion: Number(body.avoidableCostPerPortion) || 0,
        notes: body.notes,
        datasetMode: body.datasetMode,
      });
      res.json({ record });
    } catch (err) {
      handlePlanningError(res, err, "ไม่สามารถบันทึกผลปิดยอดวันได้");
    }
  });

  app.post("/api/demo/reset", (_req: Request, res: Response) => {
    demoPlanningRepo.resetDemoScenario();
    res.json({
      ok: true,
      serviceDate: DEFAULT_DEMO_SERVICE_DATE,
      slots: demoPlanningRepo.getSlots("stall_1", DEFAULT_DEMO_SERVICE_DATE),
      reservations: demoPlanningRepo.listReservations({
        stallId: "stall_1",
        serviceDate: DEFAULT_DEMO_SERVICE_DATE,
      }),
    });
  });

  // =========================================================================
  // KINRAI AI V6: Reservation-first APIs & Grounded Gemini Endpoints
  // =========================================================================

  const handleV6Error = (res: Response, err: unknown, fallbackMessage: string) => {
    if (err instanceof V6DomainError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    const msg = err instanceof Error ? err.message : fallbackMessage;
    res.status(500).json({ error: msg });
  };

  app.get("/api/v6/meta", (_req: Request, res: Response) => {
    try {
      res.json(v6Repo.getMeta());
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถโหลดข้อมูลตั้งต้นระบบจองได้");
    }
  });

  app.get("/api/v6/offers", (req: Request, res: Response) => {
    try {
      const meta = v6Repo.getMeta();
      const serviceDate =
        typeof req.query.serviceDate === "string" && req.query.serviceDate
          ? req.query.serviceDate
          : meta.activeDemoServiceDate;
      const stallId =
        typeof req.query.stallId === "string" && req.query.stallId
          ? req.query.stallId
          : undefined;
      const userId =
        typeof req.query.userId === "string" && req.query.userId
          ? req.query.userId
          : undefined;
      const datasetMode: V6DatasetMode =
        req.query.datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo";

      const offers = v6Repo.getStudentOffers({
        serviceDate,
        stallId,
        datasetMode,
        userId,
      });
      res.json({
        serviceDate,
        datasetMode,
        activeScenarioId: meta.activeScenarioId,
        offers,
      });
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถโหลดรายการอาหารที่เปิดรับจองได้");
    }
  });

  app.get("/api/v6/vendor/summary", (req: Request, res: Response) => {
    try {
      const meta = v6Repo.getMeta();
      const stallId =
        typeof req.query.stallId === "string" && req.query.stallId
          ? req.query.stallId
          : "stall_1";
      const serviceDate =
        typeof req.query.serviceDate === "string" && req.query.serviceDate
          ? req.query.serviceDate
          : meta.activeDemoServiceDate;
      const datasetMode: V6DatasetMode =
        req.query.datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo";

      const summary = v6Repo.getVendorSummary({
        stallId,
        serviceDate,
        datasetMode,
      });
      res.json({
        activeScenarioId: meta.activeScenarioId,
        summary,
      });
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถโหลดสรุปรายการจองของร้านได้");
    }
  });

  app.post("/api/v6/vendor/offers", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        stallId?: string;
        menuItemId?: string | null;
        menuName?: string;
        description?: string;
        priceSatang?: number;
        serviceDate?: string;
        startTime?: string;
        endTime?: string;
        quota?: number;
        offerStatus?: OfferStatus;
        datasetMode?: V6DatasetMode;
        actorRole?: "vendor" | "admin" | "student";
        authorizedStallId?: string;
      };
      const meta = v6Repo.getMeta();
      const result = await v6Repo.createOrPublishOfferAndSlot({
        stallId: body.stallId || "stall_1",
        menuItemId: body.menuItemId ?? null,
        menuName: body.menuName || "",
        description: body.description,
        priceSatang: Number(body.priceSatang),
        serviceDate: body.serviceDate || meta.activeDemoServiceDate,
        startTime: body.startTime || "",
        endTime: body.endTime || "",
        quota: Number(body.quota),
        offerStatus: body.offerStatus || "published",
        datasetMode: body.datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo",
        actorRole: body.actorRole || "vendor",
        authorizedStallId: body.authorizedStallId,
      });
      res.status(201).json(result);
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถเผยแพร่รายการเปิดรับจองได้");
    }
  });

  app.patch("/api/v6/vendor/slots/:slotId", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        stallId?: string;
        quota?: number;
        status?: SlotStatus;
        actorRole?: "vendor" | "admin" | "student";
        authorizedStallId?: string;
      };
      const result = await v6Repo.updateSlotQuotaAndStatus({
        slotId: req.params.slotId,
        stallId: body.stallId || "stall_1",
        quota: body.quota !== undefined ? Number(body.quota) : undefined,
        status: body.status,
        actorRole: body.actorRole || "vendor",
        authorizedStallId: body.authorizedStallId,
      });
      res.json(result);
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถอัปเดตโควตาช่วงเวลารับอาหารได้");
    }
  });

  app.patch("/api/v6/vendor/offers/:offerId", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        stallId?: string;
        status?: OfferStatus;
        actorRole?: "vendor" | "admin" | "student";
        authorizedStallId?: string;
      };
      if (!body.status || !["draft", "published", "closed"].includes(body.status)) {
        res.status(400).json({ error: "สถานะรายการไม่ถูกต้อง" });
        return;
      }
      const offer = await v6Repo.updateOfferStatus({
        offerId: req.params.offerId,
        stallId: body.stallId || "stall_1",
        status: body.status,
        actorRole: body.actorRole || "vendor",
        authorizedStallId: body.authorizedStallId,
      });
      res.json({ offer });
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถอัปเดตสถานะรายการเปิดจองได้");
    }
  });

  app.get("/api/v6/reservations", (req: Request, res: Response) => {
    try {
      const userId =
        typeof req.query.userId === "string" && req.query.userId
          ? req.query.userId
          : "demo_student_vu";
      const datasetMode: V6DatasetMode =
        req.query.datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo";
      const reservations = v6Repo.listUserReservations(userId, datasetMode);
      res.json({ reservations });
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถโหลดรายการจองของคุณได้");
    }
  });

  app.post("/api/v6/reservations", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        userId?: string;
        offerId?: string;
        slotId?: string;
        quantity?: number;
        clientRequestId?: string;
        note?: string;
        datasetMode?: V6DatasetMode;
      };
      const result = await v6Repo.createReservation({
        userId: body.userId || "demo_student_vu",
        offerId: body.offerId || "",
        slotId: body.slotId || "",
        quantity: Number(body.quantity || 1),
        clientRequestId: body.clientRequestId,
        note: body.note,
        datasetMode: body.datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo",
      });
      res.status(result.idempotentReplay ? 200 : 201).json(result);
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถยืนยันการจองได้");
    }
  });

  app.post("/api/v6/reservations/:id/cancel", async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        actorUserId?: string;
        actorRole?: "student" | "vendor" | "admin";
      };
      const result = await v6Repo.cancelReservation({
        reservationId: req.params.id,
        actorUserId: body.actorUserId || "demo_student_vu",
        actorRole: body.actorRole || "student",
      });
      res.json(result);
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถยกเลิกรายการจองได้");
    }
  });

  app.post("/api/v6/vendor/reservations/:id/status", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        stallId?: string;
        status?: V6ReservationStatus;
        actorRole?: "vendor" | "admin" | "student";
        authorizedStallId?: string;
      };
      if (
        !body.status ||
        !["confirmed", "ready", "collected", "cancelled", "no_show"].includes(body.status)
      ) {
        res.status(400).json({ error: "สถานะรายการจองไม่ถูกต้อง" });
        return;
      }
      const reservation = await v6Repo.updateReservationStatus({
        reservationId: req.params.id,
        stallId: body.stallId || "stall_1",
        nextStatus: body.status,
        actorRole: body.actorRole || "vendor",
        authorizedStallId: body.authorizedStallId,
      });
      res.json({ reservation });
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถอัปเดตสถานะการจองได้");
    }
  });

  app.post("/api/v6/waitlist", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        userId?: string;
        slotId?: string;
        action?: "opt_in" | "withdraw";
        datasetMode?: V6DatasetMode;
      };
      if (!body.slotId || (body.action !== "opt_in" && body.action !== "withdraw")) {
        res.status(400).json({ error: "กรุณาระบุช่วงเวลาและการดำเนินการให้ถูกต้อง" });
        return;
      }
      const result = await v6Repo.toggleWaitlistInterest({
        userId: body.userId || "demo_student_vu",
        slotId: body.slotId,
        action: body.action,
        datasetMode: body.datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo",
      });
      res.json(result);
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถบันทึกความสนใจรอแจ้งเตือนได้");
    }
  });

  app.get("/api/v6/notifications", (req: Request, res: Response) => {
    try {
      const userId =
        typeof req.query.userId === "string" && req.query.userId
          ? req.query.userId
          : "demo_student_vu";
      res.json({ notifications: v6Repo.listUserNotifications(userId) });
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถโหลดการแจ้งเตือนได้");
    }
  });

  app.post("/api/v6/demo/reset", (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        scenarioId?: V6DemoScenarioId;
        serviceDate?: string;
      };
      const scenarioId: V6DemoScenarioId =
        body.scenarioId === "scenario_b"
          ? "scenario_b"
          : body.scenarioId === "scenario_c"
          ? "scenario_c"
          : "scenario_a";
      const summaryReset = v6Repo.resetScenario(scenarioId, body.serviceDate);
      res.json({
        ok: true,
        ...summaryReset,
      });
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถรีเซ็ตชุดข้อมูล Demo ได้");
    }
  });

  app.post("/api/v6/intent-interest", (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        eventId?: string;
        requestId?: string;
        serviceDate?: string;
        datasetMode?: V6DatasetMode;
        normalizedMenu?: string | null;
        maxBudgetSatang?: number | null;
        requestedPickupTime?: string | null;
        primaryMismatchReason?: DemandIntentEvent["primaryMismatchReason"];
        attributedStallId?: string | null;
      };
      const result = v6Repo.expressIntentInterest({
        eventId: body.eventId,
        requestId: body.requestId,
        serviceDate: body.serviceDate,
        datasetMode: body.datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo",
        normalizedMenu: body.normalizedMenu,
        maxBudgetSatang: body.maxBudgetSatang,
        requestedPickupTime: body.requestedPickupTime,
        primaryMismatchReason: body.primaryMismatchReason,
        attributedStallId: body.attributedStallId,
      });
      res.json(result);
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถบันทึกความสนใจเมนูได้");
    }
  });

  app.get("/api/v6/vendor/demand-discovery", (req: Request, res: Response) => {
    try {
      const stallId =
        typeof req.query.stallId === "string" && req.query.stallId
          ? req.query.stallId
          : "stall_1";
      const serviceDate =
        typeof req.query.serviceDate === "string" && req.query.serviceDate
          ? req.query.serviceDate
          : undefined;
      const filterServiceDate =
        typeof req.query.filterServiceDate === "string" && req.query.filterServiceDate
          ? req.query.filterServiceDate
          : undefined;
      const datasetMode: V6DatasetMode =
        req.query.datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo";

      const meta = v6Repo.getMeta();
      const summary = v6Repo.getVendorDemandDiscoverySummary({
        stallId,
        serviceDate,
        filterServiceDate,
        datasetMode,
      });
      res.json({
        activeScenarioId: meta.activeScenarioId,
        summary,
      });
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถโหลดข้อมูลความต้องการที่ยังไม่ได้รับการตอบสนองได้");
    }
  });

  app.post("/api/ai/reservation-draft", async (req: Request, res: Response) => {
    const aiCtx = extractAiRequestContext(req, res);
    try {
      const body = req.body as {
        instruction?: string;
        stallId?: string;
        actorRole?: "vendor" | "admin" | "student";
        authorizedStallId?: string;
      };
      if (body.actorRole === "student") {
        res.status(403).json({ error: "สิทธิ์นักศึกษาไม่สามารถใช้ผู้ช่วยตั้งค่าร้านค้าได้", requestId: aiCtx.requestId });
        return;
      }
      const stallId = body.stallId || "stall_1";
      if (
        body.authorizedStallId &&
        body.authorizedStallId !== stallId &&
        body.actorRole !== "admin"
      ) {
        res.status(403).json({ error: "ไม่มีสิทธิ์สร้างร่างรายการให้ร้านอื่น", requestId: aiCtx.requestId });
        return;
      }
      if (!body.instruction || typeof body.instruction !== "string" || !body.instruction.trim()) {
        res.status(400).json({ error: "กรุณาพิมพ์รายละเอียดที่ต้องการเปิดรับจอง", requestId: aiCtx.requestId });
        return;
      }
      if (body.instruction.length > 400) {
        res.status(400).json({ error: "ข้อความยาวเกิน 400 ตัวอักษร กรุณาย่อข้อความให้สั้นลง", requestId: aiCtx.requestId });
        return;
      }

      const stall = v6Repo.getStallById(stallId);
      const catalogMenus = v6Repo.getCatalogForStall(stallId);
      const result = await generateVendorReservationDraft({
        instruction: body.instruction,
        stallId: stall.stallId,
        stallName: stall.stallName,
        catalogMenus,
        currentBangkokDate: getBangkokServiceDate(),
        currentBangkokTime: getBangkokCurrentTimeHHMM(),
        requestId: aiCtx.requestId,
        sessionKey: aiCtx.sessionKey,
        ipKey: aiCtx.ipKey,
        abortSignal: aiCtx.abortSignal,
      });
      res.json({ ...result, requestId: aiCtx.requestId });
    } catch (err) {
      if (err instanceof V6DomainError) {
        res.status(err.statusCode).json({ error: err.message, requestId: aiCtx.requestId });
        return;
      }
      sendClassifiedAiError(res, err, "AI reservation-draft", aiCtx.requestId);
    } finally {
      aiCtx.cleanup();
    }
  });

  app.post("/api/ai/student-assistant", async (req: Request, res: Response) => {
    const aiCtx = extractAiRequestContext(req, res);
    try {
      const body = req.body as {
        query?: string;
        serviceDate?: string;
        datasetMode?: V6DatasetMode;
        language?: string;
        clientRequestId?: string;
        allowDemandAnalytics?: boolean;
      };
      if (!body.query || typeof body.query !== "string" || !body.query.trim()) {
        res.status(400).json({ error: "กรุณาพิมพ์งบประมาณ เมนู หรือเวลารับอาหารที่ต้องการ", requestId: aiCtx.requestId });
        return;
      }
      if (body.query.length > 400) {
        res.status(400).json({ error: "ข้อความยาวเกิน 400 ตัวอักษร", requestId: aiCtx.requestId });
        return;
      }
      const meta = v6Repo.getMeta();
      const serviceDate = body.serviceDate || meta.activeDemoServiceDate;
      const datasetMode: V6DatasetMode =
        body.datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo";
      const enrichedOffers = v6Repo.getStudentOffers({
        serviceDate,
        datasetMode,
      });

      const result = await runGroundedStudentAssistant({
        query: body.query,
        enrichedOffers,
        language: body.language || "th",
        requestId: aiCtx.requestId,
        sessionKey: aiCtx.sessionKey,
        ipKey: aiCtx.ipKey,
        abortSignal: aiCtx.abortSignal,
      });

      let intentEventId: string | null = null;
      let analyticsRecorded = false;
      let explicitInterestStatus: "none" | "expressed" | "waitlist_converted" = "none";

      if (body.allowDemandAnalytics !== false) {
        const reqId =
          typeof body.clientRequestId === "string" && body.clientRequestId.trim()
            ? body.clientRequestId.trim()
            : aiCtx.requestId;
        const stored = v6Repo.recordDemandIntentEvent({
          requestId: reqId,
          serviceDate,
          datasetMode,
          assistantResponse: result,
          isSeededDemo: false,
        });
        intentEventId = stored.event.eventId;
        explicitInterestStatus = stored.event.explicitInterestStatus;
        analyticsRecorded = true;
      }

      res.json({
        ...result,
        intentEventId,
        analyticsRecorded,
        explicitInterestStatus,
        requestId: aiCtx.requestId,
      });
    } catch (err) {
      sendClassifiedAiError(res, err, "AI student-assistant", aiCtx.requestId);
    } finally {
      aiCtx.cleanup();
    }
  });

  app.post("/api/ai/business-insight", async (req: Request, res: Response) => {
    const aiCtx = extractAiRequestContext(req, res);
    try {
      const body = req.body as {
        stallId?: string;
        slotId?: string;
        vendorMaxTrialIncrease?: number;
        actorRole?: "vendor" | "admin" | "student";
        authorizedStallId?: string;
      };
      if (body.actorRole === "student") {
        res.status(403).json({ error: "ไม่มีสิทธิ์เข้าถึงข้อมูลวิเคราะห์ร้านค้า", requestId: aiCtx.requestId });
        return;
      }
      const stallId = body.stallId || "stall_1";
      if (
        body.authorizedStallId &&
        body.authorizedStallId !== stallId &&
        body.actorRole !== "admin"
      ) {
        res.status(403).json({ error: "ไม่มีสิทธิ์ดูข้อมูลวิเคราะห์ของร้านอื่น", requestId: aiCtx.requestId });
        return;
      }
      if (!body.slotId) {
        res.status(400).json({ error: "กรุณาเลือกรอบเวลาที่ต้องการวิเคราะห์", requestId: aiCtx.requestId });
        return;
      }

      const facts = v6Repo.getBusinessInsightFacts({
        stallId,
        slotId: body.slotId,
        vendorMaxTrialIncrease: body.vendorMaxTrialIncrease,
      });
      const response = await generateGroundedBusinessInsight({
        facts,
        requestId: aiCtx.requestId,
        sessionKey: aiCtx.sessionKey,
        ipKey: aiCtx.ipKey,
      });
      res.json({ ...response, requestId: aiCtx.requestId });
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถวิเคราะห์ข้อมูลการจองได้");
    } finally {
      aiCtx.cleanup();
    }
  });

  app.post("/api/ai/business-opportunity", async (req: Request, res: Response) => {
    const aiCtx = extractAiRequestContext(req, res);
    try {
      const body = req.body as {
        stallId?: string;
        menuKey?: string;
        serviceDate?: string;
        filterServiceDate?: string | "all";
        datasetMode?: V6DatasetMode;
        actorRole?: "vendor" | "admin" | "student";
        authorizedStallId?: string;
      };
      if (body.actorRole === "student") {
        res.status(403).json({ error: "ไม่มีสิทธิ์เข้าถึงข้อมูลวิเคราะห์ร้านค้า", requestId: aiCtx.requestId });
        return;
      }
      const stallId = body.stallId || "stall_1";
      if (
        body.authorizedStallId &&
        body.authorizedStallId !== stallId &&
        body.actorRole !== "admin"
      ) {
        res.status(403).json({ error: "ไม่มีสิทธิ์ดูข้อมูลวิเคราะห์ของร้านอื่น", requestId: aiCtx.requestId });
        return;
      }
      if (!body.menuKey) {
        res.status(400).json({ error: "กรุณาเลือกเมนูที่ต้องการวิเคราะห์โอกาส", requestId: aiCtx.requestId });
        return;
      }

      const facts = v6Repo.getBusinessOpportunityFacts({
        stallId,
        menuKey: body.menuKey,
        serviceDate: body.serviceDate,
        filterServiceDate: body.filterServiceDate,
        datasetMode: body.datasetMode === "live_pilot" ? "live_pilot" : "synthetic_demo",
      });
      const response = await generateGroundedBusinessOpportunityInsight({
        facts,
        requestId: aiCtx.requestId,
        sessionKey: aiCtx.sessionKey,
        ipKey: aiCtx.ipKey,
      });
      res.json({ ...response, requestId: aiCtx.requestId });
    } catch (err) {
      handleV6Error(res, err, "ไม่สามารถวิเคราะห์โอกาสเมนูใหม่ได้");
    } finally {
      aiCtx.cleanup();
    }
  });

  app.get("/api/ai/usage-stats", (_req: Request, res: Response) => {
    res.json(getGeminiUsageSnapshot());
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
