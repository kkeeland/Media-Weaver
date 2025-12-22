const GOOGLE_AI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export interface VideoGenerationOptions {
  prompt: string;
  aspectRatio?: "16:9" | "9:16" | "1:1";
  durationSeconds?: number;
  startImage?: string;
  endImage?: string;
}

export interface GeneratedVideo {
  videoUrl: string;
  status: "pending" | "processing" | "completed" | "failed";
  operationName?: string;
}

export async function generateVideo(
  apiKey: string,
  options: VideoGenerationOptions
): Promise<{ video?: GeneratedVideo; error?: string }> {
  try {
    const response = await fetch(
      `${GOOGLE_AI_API_BASE}/models/veo-2.0-generate-001:predictLongRunning?key=${apiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          instances: [{
            prompt: options.prompt,
          }],
          parameters: {
            aspectRatio: options.aspectRatio || "16:9",
            personGeneration: "dont_allow",
            sampleCount: 1,
          },
        }),
      }
    );

    if (!response.ok) {
      const error = await response.json();
      return { error: error.error?.message || "Video generation failed" };
    }

    const result = await response.json();
    return {
      video: {
        status: "pending",
        operationName: result.name,
        videoUrl: "",
      },
    };
  } catch (error) {
    return { error: String(error) };
  }
}

export async function checkVideoStatus(
  apiKey: string,
  operationName: string
): Promise<{ video?: GeneratedVideo; error?: string }> {
  try {
    const response = await fetch(
      `${GOOGLE_AI_API_BASE}/${operationName}?key=${apiKey}`,
      {
        headers: {
          "Content-Type": "application/json",
        },
      }
    );

    if (!response.ok) {
      const error = await response.json();
      return { error: error.error?.message || "Failed to check status" };
    }

    const result = await response.json();
    
    if (result.done) {
      if (result.response?.generatedSamples?.[0]?.video?.uri) {
        return {
          video: {
            status: "completed",
            videoUrl: result.response.generatedSamples[0].video.uri,
            operationName,
          },
        };
      }
      return { error: "Video generation completed but no video found" };
    }

    return {
      video: {
        status: "processing",
        videoUrl: "",
        operationName,
      },
    };
  } catch (error) {
    return { error: String(error) };
  }
}

export async function testVeoConnection(apiKey: string): Promise<boolean> {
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
