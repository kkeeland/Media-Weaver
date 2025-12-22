const BLOTATO_API_BASE = "https://api.blotato.com/v1";

export interface BlotaoPostData {
  content: string;
  mediaUrls?: string[];
  scheduledAt?: string;
  networks?: string[];
}

export interface BlotatoResponse {
  success: boolean;
  postId?: string;
  error?: string;
}

export async function createBlotatoPost(apiKey: string, data: BlotaoPostData): Promise<BlotatoResponse> {
  try {
    const response = await fetch(`${BLOTATO_API_BASE}/posts`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const error = await response.text();
      return { success: false, error };
    }

    const result = await response.json();
    return { success: true, postId: result.id };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

export async function getBlotatoNetworks(apiKey: string): Promise<{ networks: string[]; error?: string }> {
  try {
    const response = await fetch(`${BLOTATO_API_BASE}/networks`, {
      headers: {
        "Authorization": `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      return { networks: [], error: "Failed to fetch networks" };
    }

    const result = await response.json();
    return { networks: result.networks || [] };
  } catch (error) {
    return { networks: [], error: String(error) };
  }
}

export async function testBlotatoConnection(apiKey: string): Promise<boolean> {
  try {
    const response = await fetch(`${BLOTATO_API_BASE}/me`, {
      headers: {
        "Authorization": `Bearer ${apiKey}`,
      },
    });
    return response.ok;
  } catch {
    return false;
  }
}
