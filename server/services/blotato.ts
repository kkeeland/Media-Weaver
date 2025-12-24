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

export interface BlotatoMediaUploadResponse {
  success: boolean;
  mediaUrl?: string;
  error?: string;
}

export async function uploadMediaToBlotato(
  apiKey: string, 
  imageUrl: string
): Promise<BlotatoMediaUploadResponse> {
  try {
    // Check if it's a base64 data URL or a regular URL
    let uploadData: { url?: string; data?: string } = {};
    
    if (imageUrl.startsWith('data:')) {
      // Base64 data URL
      const base64Match = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (!base64Match) {
        return { success: false, error: "Invalid base64 data URL format" };
      }
      uploadData.data = base64Match[2];
    } else {
      // Regular URL - should be publicly accessible
      uploadData.url = imageUrl;
    }
    
    const response = await fetch(`${BLOTATO_API_BASE}/media/upload`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(uploadData),
    });

    if (!response.ok) {
      const error = await response.text();
      return { success: false, error: error || "Failed to upload media" };
    }

    const result = await response.json();
    return { success: true, mediaUrl: result.url || result.mediaUrl };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

export interface BlotatoAccount {
  id: string;
  name?: string;
  platform?: string;
  network?: string;
}

export async function getBlotatoAccounts(apiKey: string): Promise<{ accounts: BlotatoAccount[]; error?: string }> {
  try {
    const response = await fetch(`${BLOTATO_API_BASE}/accounts`, {
      headers: {
        "Authorization": `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      return { accounts: [], error: "Failed to fetch accounts" };
    }

    const result = await response.json();
    // Handle different response formats
    if (Array.isArray(result)) {
      return { accounts: result };
    } else if (result.accounts) {
      return { accounts: result.accounts };
    } else if (result.networks) {
      // Fallback to networks format if accounts endpoint doesn't exist
      return { accounts: result.networks.map((n: string) => ({ id: n, network: n })) };
    }
    
    return { accounts: [] };
  } catch (error) {
    return { accounts: [], error: String(error) };
  }
}

export async function updateBlotatoPost(
  apiKey: string,
  postId: string,
  data: Partial<BlotaoPostData>
): Promise<BlotatoResponse> {
  try {
    const response = await fetch(`${BLOTATO_API_BASE}/posts/${postId}`, {
      method: "PUT",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const error = await response.text();
      return { success: false, error: error || "Failed to update post" };
    }

    const result = await response.json();
    return { success: true, postId: result.id || postId };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

export async function deleteBlotatoPost(apiKey: string, postId: string): Promise<BlotatoResponse> {
  try {
    const response = await fetch(`${BLOTATO_API_BASE}/posts/${postId}`, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      const error = await response.text();
      return { success: false, error: error || "Failed to delete post" };
    }

    return { success: true, postId };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

export interface BlotatoPostStatus {
  id: string;
  status?: string; // scheduled, published, failed
  publishedAt?: string;
}

export async function getBlotatoPostStatus(
  apiKey: string,
  postId: string
): Promise<{ success: boolean; post?: BlotatoPostStatus; error?: string }> {
  try {
    const response = await fetch(`${BLOTATO_API_BASE}/posts/${postId}`, {
      headers: {
        "Authorization": `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      return { success: false, error: "Failed to fetch post status" };
    }

    const result = await response.json();
    return {
      success: true,
      post: {
        id: result.id || postId,
        status: result.status,
        publishedAt: result.publishedAt || result.published_at,
      },
    };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}
