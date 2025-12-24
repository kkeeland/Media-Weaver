import { GoogleGenAI, Modality } from "@google/genai";

// Replit AI Integrations client (for fallback with gemini-2.5-flash-image)
export const ai = new GoogleGenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY,
  httpOptions: {
    apiVersion: "",
    baseUrl: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
  },
});

// Direct Google AI client for Gemini 3 Pro Image (Nano Banana Pro) with 4K support
const googleAiKey = process.env.GOOGLE_AI_API_KEY;
export const directGoogleAI = googleAiKey ? new GoogleGenAI({
  apiKey: googleAiKey,
}) : null;

// Check if 4K-capable model is available
export function is4KModelAvailable(): boolean {
  return !!directGoogleAI;
}

// Resolution mapping for the API
type Resolution = "1K" | "2K" | "4K";

/**
 * Generate an image using Gemini 3 Pro Image (Nano Banana Pro) with true resolution control.
 * Falls back to gemini-2.5-flash-image if GOOGLE_AI_API_KEY is not available.
 */
export async function generateImageWithResolution(
  prompt: string,
  options: {
    aspectRatio?: string;
    resolution?: Resolution;
    referenceImages?: { mimeType: string; data: string }[];
  } = {}
): Promise<string> {
  const { aspectRatio = "1:1", resolution = "1K", referenceImages = [] } = options;
  
  // Use Gemini 3 Pro Image with real resolution if available
  if (directGoogleAI) {
    const contents: any[] = [];
    const parts: any[] = [];
    
    // Add reference images first
    for (const ref of referenceImages) {
      parts.push({
        inlineData: {
          mimeType: ref.mimeType,
          data: ref.data,
        },
      });
    }
    
    parts.push({ text: prompt });
    contents.push({ role: "user", parts });

    const response = await directGoogleAI.models.generateContent({
      model: "gemini-3-pro-image-preview",
      contents,
      config: {
        responseModalities: [Modality.TEXT, Modality.IMAGE],
        // @ts-ignore - imageConfig with imageSize parameter for Gemini 3 Pro Image (Nano Banana Pro)
        imageConfig: {
          aspectRatio: aspectRatio,
          // imageSize uses uppercase K format: "1K", "2K", "4K"
          imageSize: resolution,
        },
      },
    });

    const candidate = response.candidates?.[0];
    const imagePart = candidate?.content?.parts?.find(
      (part: { inlineData?: { data?: string; mimeType?: string } }) => part.inlineData
    );

    if (!imagePart?.inlineData?.data) {
      throw new Error("No image data in response from gemini-3-pro-image-preview");
    }

    const mimeType = imagePart.inlineData.mimeType || "image/png";
    return `data:${mimeType};base64,${imagePart.inlineData.data}`;
  }
  
  // Fallback to Replit's gemini-2.5-flash-image (no real resolution control)
  return generateImage(prompt);
}

/**
 * Generate an image and return as base64 data URL.
 * Uses gemini-2.5-flash-image model via Replit AI Integrations.
 */
export async function generateImage(prompt: string): Promise<string> {
  // Check if API keys are configured
  if (!process.env.AI_INTEGRATIONS_GEMINI_API_KEY || !process.env.AI_INTEGRATIONS_GEMINI_BASE_URL) {
    throw new Error("Replit AI Integrations API keys not configured. Please set AI_INTEGRATIONS_GEMINI_API_KEY and AI_INTEGRATIONS_GEMINI_BASE_URL environment variables.");
  }

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      responseModalities: [Modality.TEXT, Modality.IMAGE],
    },
  });

  const candidate = response.candidates?.[0];
  const imagePart = candidate?.content?.parts?.find(
    (part: { inlineData?: { data?: string; mimeType?: string } }) => part.inlineData
  );

  if (!imagePart?.inlineData?.data) {
    throw new Error("No image data in response");
  }

  const mimeType = imagePart.inlineData.mimeType || "image/png";
  return `data:${mimeType};base64,${imagePart.inlineData.data}`;
}
