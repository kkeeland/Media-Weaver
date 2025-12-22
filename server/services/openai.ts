const OPENAI_API_BASE = "https://api.openai.com/v1";

export interface ImageGenerationOptions {
  prompt: string;
  n?: number;
  size?: "1024x1024" | "1792x1024" | "1024x1792";
  quality?: "standard" | "hd";
  style?: "vivid" | "natural";
}

export interface GeneratedImage {
  url: string;
  revisedPrompt?: string;
}

export async function generateImages(
  apiKey: string, 
  options: ImageGenerationOptions
): Promise<{ images: GeneratedImage[]; error?: string }> {
  try {
    const response = await fetch(`${OPENAI_API_BASE}/images/generations`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "dall-e-3",
        prompt: options.prompt,
        n: options.n || 1,
        size: options.size || "1024x1024",
        quality: options.quality || "standard",
        style: options.style || "vivid",
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      return { images: [], error: error.error?.message || "Image generation failed" };
    }

    const result = await response.json();
    const images = result.data.map((img: any) => ({
      url: img.url,
      revisedPrompt: img.revised_prompt,
    }));

    return { images };
  } catch (error) {
    return { images: [], error: String(error) };
  }
}

export async function testOpenAIConnection(apiKey: string): Promise<boolean> {
  try {
    const response = await fetch(`${OPENAI_API_BASE}/models`, {
      headers: {
        "Authorization": `Bearer ${apiKey}`,
      },
    });
    return response.ok;
  } catch {
    return false;
  }
}
