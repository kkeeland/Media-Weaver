const GOOGLE_AI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export interface ImageGenerationOptions {
  prompt: string;
  n?: number;
  aspectRatio?: "1:1" | "16:9" | "9:16" | "4:3" | "3:4";
  referenceImages?: string[];
}

export interface GeneratedImage {
  url: string;
  base64?: string;
  mimeType?: string;
}

export async function generateImagesWithGemini(
  apiKey: string,
  options: ImageGenerationOptions
): Promise<{ images: GeneratedImage[]; error?: string }> {
  try {
    const contents: any[] = [];
    
    if (options.referenceImages && options.referenceImages.length > 0) {
      const parts: any[] = [];
      
      for (const refImage of options.referenceImages.slice(0, 10)) {
        if (refImage.startsWith('data:')) {
          const matches = refImage.match(/^data:([^;]+);base64,(.+)$/);
          if (matches) {
            parts.push({
              inlineData: {
                mimeType: matches[1],
                data: matches[2]
              }
            });
          }
        } else {
          parts.push({
            inlineData: {
              mimeType: "image/jpeg",
              data: refImage
            }
          });
        }
      }
      
      parts.push({ text: options.prompt });
      contents.push({ role: "user", parts });
    } else {
      contents.push({
        role: "user",
        parts: [{ text: options.prompt }]
      });
    }

    const response = await fetch(
      `${GOOGLE_AI_API_BASE}/models/gemini-2.0-flash-exp-image-generation:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents,
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
            candidateCount: Math.min(options.n || 1, 4),
          },
        }),
      }
    );

    if (!response.ok) {
      const error = await response.json();
      return { images: [], error: error.error?.message || "Image generation failed" };
    }

    const result = await response.json();
    const images: GeneratedImage[] = [];

    if (result.candidates) {
      for (const candidate of result.candidates) {
        if (candidate.content?.parts) {
          for (const part of candidate.content.parts) {
            if (part.inlineData) {
              const base64Data = part.inlineData.data;
              const mimeType = part.inlineData.mimeType || "image/png";
              images.push({
                url: `data:${mimeType};base64,${base64Data}`,
                base64: base64Data,
                mimeType,
              });
            }
          }
        }
      }
    }

    return { images };
  } catch (error) {
    return { images: [], error: String(error) };
  }
}

export async function testGeminiImageConnection(apiKey: string): Promise<boolean> {
  try {
    const response = await fetch(
      `${GOOGLE_AI_API_BASE}/models?key=${apiKey}`,
      {
        headers: {
          "Content-Type": "application/json",
        },
      }
    );
    return response.ok;
  } catch {
    return false;
  }
}
