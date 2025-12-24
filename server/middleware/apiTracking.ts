import { storage } from "../storage";
import type { InsertApiCallLog } from "@shared/schema";

// Google API Pricing (as of implementation date)
// These should be updated based on actual Google pricing documentation
const PRICING = {
  "gemini-3-pro-image-preview": {
    "1K": 0.05, // $0.05 per image at 1K resolution
    "2K": 0.10, // $0.10 per image at 2K resolution
    "4K": 0.20, // $0.20 per image at 4K resolution
    pricingDocUrl: "https://ai.google.dev/pricing",
  },
  "gemini-2.5-flash-image": {
    perImage: 0.01, // $0.01 per image
    pricingDocUrl: "https://ai.google.dev/pricing",
  },
  "gemini-2.5-flash": {
    inputTokens: 0.075 / 1_000_000, // $0.075 per 1M input tokens
    outputTokens: 0.30 / 1_000_000, // $0.30 per 1M output tokens
    pricingDocUrl: "https://ai.google.dev/pricing",
  },
  "gemini-2.5-pro": {
    inputTokens: 1.25 / 1_000_000, // $1.25 per 1M input tokens
    outputTokens: 5.00 / 1_000_000, // $5.00 per 1M output tokens
    pricingDocUrl: "https://ai.google.dev/pricing",
  },
  veo: {
    perSecond: 0.10, // $0.10 per second of video
    pricingDocUrl: "https://ai.google.dev/pricing",
  },
};

export interface ApiCallTrackingData {
  service: string;
  model: string;
  endpoint: string;
  method?: string;
  requestData?: any;
  responseStatus?: number;
  tokensUsed?: { input?: number; output?: number };
  metadata?: {
    resolution?: string;
    imageCount?: number;
    videoDuration?: number; // in seconds
    isTest?: boolean; // for test connection calls
  };
}

/**
 * Calculate cost for an API call based on service, model, and usage
 */
export function calculateCost(data: ApiCallTrackingData): { cost: number; breakdown: any; pricingDocUrl: string } {
  const { service, model, metadata } = data;
  let cost = 0;
  let breakdown: any = {};
  let pricingDocUrl = "https://ai.google.dev/pricing";

  if (service === "gemini-image") {
    if (model === "gemini-3-pro-image-preview") {
      const resolution = metadata?.resolution || "1K";
      const imageCount = metadata?.imageCount || 1;
      const pricePerImage = PRICING[model][resolution as keyof typeof PRICING.gemini-3-pro-image-preview] as number || PRICING[model]["1K"];
      cost = pricePerImage * imageCount;
      breakdown = {
        model,
        resolution,
        imageCount,
        pricePerImage,
        total: cost,
      };
      pricingDocUrl = PRICING[model].pricingDocUrl;
    } else if (model === "gemini-2.5-flash-image") {
      const imageCount = metadata?.imageCount || 1;
      cost = PRICING[model].perImage * imageCount;
      breakdown = {
        model,
        imageCount,
        pricePerImage: PRICING[model].perImage,
        total: cost,
      };
      pricingDocUrl = PRICING[model].pricingDocUrl;
    }
  } else if (service === "gemini-text") {
    const tokens = data.tokensUsed || {};
    const inputTokens = tokens.input || 0;
    const outputTokens = tokens.output || 0;
    
    if (model === "gemini-2.5-flash") {
      const inputCost = inputTokens * PRICING[model].inputTokens;
      const outputCost = outputTokens * PRICING[model].outputTokens;
      cost = inputCost + outputCost;
      breakdown = {
        model,
        inputTokens,
        outputTokens,
        inputCost,
        outputCost,
        total: cost,
      };
      pricingDocUrl = PRICING[model].pricingDocUrl;
    } else if (model === "gemini-2.5-pro") {
      const inputCost = inputTokens * PRICING[model].inputTokens;
      const outputCost = outputTokens * PRICING[model].outputTokens;
      cost = inputCost + outputCost;
      breakdown = {
        model,
        inputTokens,
        outputTokens,
        inputCost,
        outputCost,
        total: cost,
      };
      pricingDocUrl = PRICING[model].pricingDocUrl;
    }
  } else if (service === "veo") {
    const duration = metadata?.videoDuration || 0;
    cost = duration * PRICING.veo.perSecond;
    breakdown = {
      model: "veo",
      duration,
      pricePerSecond: PRICING.veo.perSecond,
      total: cost,
    };
    pricingDocUrl = PRICING.veo.pricingDocUrl;
  }

  return { cost, breakdown, pricingDocUrl };
}

/**
 * Log an API call to the database
 */
export async function logApiCall(data: ApiCallTrackingData): Promise<void> {
  try {
    const { cost, breakdown, pricingDocUrl } = calculateCost(data);
    
    const logData: InsertApiCallLog = {
      service: data.service,
      model: data.model,
      endpoint: data.endpoint,
      method: data.method || "POST",
      requestData: data.requestData ? JSON.parse(JSON.stringify(data.requestData)) : null,
      responseStatus: data.responseStatus || 200,
      tokensUsed: data.tokensUsed ? (data.tokensUsed.input || 0) + (data.tokensUsed.output || 0) : null,
      cost: cost.toFixed(6),
      costBreakdown: breakdown,
      pricingDocUrl,
    };
    
    await storage.createApiCallLog(logData);
  } catch (error) {
    // Don't throw - logging failures shouldn't break the API
    console.error("Failed to log API call:", error);
  }
}

