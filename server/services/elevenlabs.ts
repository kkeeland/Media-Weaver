const ELEVENLABS_API_BASE = "https://api.elevenlabs.io/v1";

export interface Voice {
  voice_id: string;
  name: string;
  category: string;
}

export interface TextToSpeechOptions {
  text: string;
  voiceId: string;
  modelId?: string;
  stability?: number;
  similarityBoost?: number;
}

export async function getVoices(apiKey: string): Promise<{ voices: Voice[]; error?: string }> {
  try {
    const response = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
      headers: {
        "xi-api-key": apiKey,
      },
    });

    if (!response.ok) {
      return { voices: [], error: "Failed to fetch voices" };
    }

    const result = await response.json();
    return { voices: result.voices || [] };
  } catch (error) {
    return { voices: [], error: String(error) };
  }
}

export async function textToSpeech(apiKey: string, options: TextToSpeechOptions): Promise<{ audio?: Buffer; error?: string }> {
  try {
    const response = await fetch(`${ELEVENLABS_API_BASE}/text-to-speech/${options.voiceId}`, {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: options.text,
        model_id: options.modelId || "eleven_monolingual_v1",
        voice_settings: {
          stability: options.stability || 0.5,
          similarity_boost: options.similarityBoost || 0.75,
        },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      return { error };
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());
    return { audio: audioBuffer };
  } catch (error) {
    return { error: String(error) };
  }
}

export async function testElevenLabsConnection(apiKey: string): Promise<boolean> {
  try {
    const response = await fetch(`${ELEVENLABS_API_BASE}/user`, {
      headers: {
        "xi-api-key": apiKey,
      },
    });
    return response.ok;
  } catch {
    return false;
  }
}
