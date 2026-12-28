import { MenuItem } from "../types";
import { Language } from "./lang";
import {
  buildAiHeaders,
  createClientRequestId,
  safeParseApiResponse,
} from "./aiRequestHelper";

export interface AiRecommendationItem {
  menuItemId: string;
  reason: string;
  quantity: number;
  matchedOptionNames: string[];
  noteForChef: string;
}

export interface AiRecommendResponse {
  assistantReply: string;
  recommendations: AiRecommendationItem[];
}

export async function askAiMealAssistant(
  query: string,
  menuItems: MenuItem[],
  language: Language,
  options?: { signal?: AbortSignal; clientRequestId?: string }
): Promise<AiRecommendResponse> {
  const reqId = options?.clientRequestId || createClientRequestId("meal");
  const response = await fetch("/api/ai/recommend-or-order", {
    method: "POST",
    headers: buildAiHeaders(reqId),
    body: JSON.stringify({ query, menuItems, language, clientRequestId: reqId }),
    signal: options?.signal,
  });

  const data = await safeParseApiResponse<{
    assistantReply?: string;
    recommendations?: AiRecommendationItem[];
  }>(response);

  return {
    assistantReply: data.assistantReply || "",
    recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
  };
}

export interface AiPromoCopyResponse {
  title: string;
  description: string;
}

export async function generateAiPromoCopy(
  params: {
    itemName?: string;
    stallName?: string;
    originalPrice?: number;
    promoPrice?: number;
    promoType?: string;
    discountValue?: number;
    language: Language;
  },
  options?: { signal?: AbortSignal; clientRequestId?: string }
): Promise<AiPromoCopyResponse> {
  const reqId = options?.clientRequestId || createClientRequestId("promo");
  const response = await fetch("/api/ai/promo-copy", {
    method: "POST",
    headers: buildAiHeaders(reqId),
    body: JSON.stringify({ ...params, clientRequestId: reqId }),
    signal: options?.signal,
  });

  const data = await safeParseApiResponse<{
    title?: string;
    description?: string;
  }>(response);

  return {
    title: data.title || "",
    description: data.description || "",
  };
}

export interface DishForecastItem {
  menuName: string;
  stallName: string;
  todaySignal: string;
  tomorrowPrepQty: number;
  confidence: string;
  reason: string;
}

export interface IngredientPlanItem {
  ingredient: string;
  amount: string;
  unit: string;
  note: string;
}

export interface NextDayForecastResponse {
  summaryInsight: string;
  totalEstimatedDishes: number;
  estimatedRevenue: number;
  wasteReductionTip: string;
  dishForecasts: DishForecastItem[];
  ingredientPlan: IngredientPlanItem[];
}

export async function fetchNextDayFoodForecast(
  params: {
    stallFilter: string;
    tomorrowContext?: string;
    language: Language;
    todayOrders: Array<{
      queueNumber: string;
      stallName: string;
      totalAmount: number;
      status: string;
      createdAt: string;
      items: Array<{ name: string; quantity: number; price: number }>;
    }>;
    menuStock: Array<{
      name: string;
      stallName: string;
      price: number;
      stock: number;
      maxStock: number;
      available: boolean;
    }>;
    votingData: Array<{
      name: string;
      stallName: string;
      price: number;
      votes: number;
      preOrdersCount: number;
    }>;
  },
  options?: { signal?: AbortSignal; clientRequestId?: string }
): Promise<NextDayForecastResponse> {
  const reqId = options?.clientRequestId || createClientRequestId("forecast");
  const response = await fetch("/api/ai/next-day-forecast", {
    method: "POST",
    headers: buildAiHeaders(reqId),
    body: JSON.stringify({ ...params, clientRequestId: reqId }),
    signal: options?.signal,
  });

  const data = await safeParseApiResponse<Partial<NextDayForecastResponse>>(response);

  return {
    summaryInsight: data.summaryInsight || "",
    totalEstimatedDishes: Number(data.totalEstimatedDishes) || 0,
    estimatedRevenue: Number(data.estimatedRevenue) || 0,
    wasteReductionTip: data.wasteReductionTip || "",
    dishForecasts: Array.isArray(data.dishForecasts) ? data.dishForecasts : [],
    ingredientPlan: Array.isArray(data.ingredientPlan) ? data.ingredientPlan : [],
  };
}

export interface TomorrowSpecialSuggestion {
  name: string;
  stallName: string;
  suggestedPrice: number;
  reason: string;
  imageCategory: string;
  image: string;
}

export interface SuggestTomorrowSpecialsResponse {
  strategyNote: string;
  suggestions: TomorrowSpecialSuggestion[];
}

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  thai_stirfry: "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&q=80&w=500",
  chicken_rice: "https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&q=80&w=500",
  noodles: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&q=80&w=500",
  drink_dessert: "https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&q=80&w=500",
  curry_rice: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=500",
};

export async function suggestTomorrowSpecials(
  params: {
    stallFilter: string;
    leftoverIngredients?: string;
    language: Language;
    todayOrders: Array<{
      stallName: string;
      items: Array<{ name: string; quantity: number }>;
    }>;
    menuStock: Array<{
      name: string;
      stallName: string;
      price: number;
      stock: number;
    }>;
    existingVotingNames: string[];
  },
  options?: { signal?: AbortSignal; clientRequestId?: string }
): Promise<SuggestTomorrowSpecialsResponse> {
  const reqId = options?.clientRequestId || createClientRequestId("specials");
  const response = await fetch("/api/ai/suggest-tomorrow-specials", {
    method: "POST",
    headers: buildAiHeaders(reqId),
    body: JSON.stringify({ ...params, clientRequestId: reqId }),
    signal: options?.signal,
  });

  const data = await safeParseApiResponse<{
    strategyNote?: string;
    suggestions?: Array<Record<string, unknown>>;
  }>(response);

  const rawSuggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
  return {
    strategyNote: data.strategyNote || "",
    suggestions: rawSuggestions.map((s) => ({
      name: String(s.name || ""),
      stallName: String(s.stallName || "ครัวเจ๊สมศรี อาหารตามสั่ง"),
      suggestedPrice: Math.max(25, Math.min(200, Math.round(Number(s.suggestedPrice) || 50))),
      reason: String(s.reason || ""),
      imageCategory: String(s.imageCategory || "thai_stirfry"),
      image:
        CATEGORY_IMAGE_MAP[String(s.imageCategory || "")] || CATEGORY_IMAGE_MAP.thai_stirfry,
    })),
  };
}


