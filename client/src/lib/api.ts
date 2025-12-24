import type { Asset, InsertAsset, Project, InsertProject, IntegrationConfig, InsertIntegrationConfig, Render, InsertRender, Feedback, InsertFeedback, PromptTemplate, InsertPromptTemplate, CreativePrompt, ScheduledPost, InsertScheduledPost } from "@shared/schema";

const API_BASE = "/api";

// Generation APIs
export interface GeneratedImage {
  url: string;
  thumbnail?: string | null;
  mimeType?: string;
  revisedPrompt?: string;
}

export interface GenerateImagesOptions {
  prompt: string;
  n?: number;
  referenceImages?: string[];
  aspectRatio?: string;
  resolution?: string;
}

export async function generateImages(options: GenerateImagesOptions): Promise<{ images: GeneratedImage[]; error?: string; warning?: string; refProcessed?: number; refRequested?: number; model?: string; resolution?: string; actualDimensions?: string; details?: string }> {
  const res = await fetch(`${API_BASE}/generate/images`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options),
  });
  
  const data = await res.json();
  
  // If the response is not OK, ensure error is set
  if (!res.ok) {
    return {
      images: [],
      error: data.error || `Image generation failed (${res.status})`,
      details: data.details
    };
  }
  
  return data;
}

export async function generateVoice(text: string, voiceId: string): Promise<Blob> {
  const res = await fetch(`${API_BASE}/generate/voice`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voiceId }),
  });
  if (!res.ok) throw new Error("Failed to generate voice");
  return res.blob();
}

export async function getVoices(): Promise<{ voices: { voice_id: string; name: string }[] }> {
  const res = await fetch(`${API_BASE}/voices`);
  return res.json();
}

export async function generateVideo(prompt: string, aspectRatio: string = "16:9"): Promise<{ video?: { status: string; operationName?: string; videoUrl?: string }; error?: string }> {
  const res = await fetch(`${API_BASE}/generate/video`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, aspectRatio }),
  });
  return res.json();
}

export async function checkVideoStatus(operationName: string): Promise<{ video?: { status: string; videoUrl?: string }; error?: string }> {
  const res = await fetch(`${API_BASE}/generate/video/${encodeURIComponent(operationName)}`);
  return res.json();
}

export async function getBlotatoNetworks(): Promise<{ networks: string[]; error?: string }> {
  const res = await fetch(`${API_BASE}/blotato/networks`);
  return res.json();
}

export async function postToBlotato(content: string, mediaUrls?: string[]): Promise<{ postId?: string; error?: string }> {
  const res = await fetch(`${API_BASE}/blotato/post`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, mediaUrls }),
  });
  return res.json();
}

export async function testIntegration(integrationId: string): Promise<{ connected: boolean }> {
  const res = await fetch(`${API_BASE}/integrations/${integrationId}/test`, {
    method: "POST",
  });
  return res.json();
}

// Assets API
export async function getAssets(): Promise<Asset[]> {
  const res = await fetch(`${API_BASE}/assets`);
  if (!res.ok) throw new Error("Failed to fetch assets");
  return res.json();
}

export async function createAsset(asset: InsertAsset): Promise<Asset> {
  const res = await fetch(`${API_BASE}/assets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(asset),
  });
  if (!res.ok) throw new Error("Failed to create asset");
  return res.json();
}

export async function deleteAsset(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/assets/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete asset");
}

// Projects API
export async function getProjects(): Promise<Project[]> {
  const res = await fetch(`${API_BASE}/projects`);
  if (!res.ok) throw new Error("Failed to fetch projects");
  return res.json();
}

export async function getProject(id: number): Promise<Project> {
  const res = await fetch(`${API_BASE}/projects/${id}`);
  if (!res.ok) throw new Error("Failed to fetch project");
  return res.json();
}

export async function createProject(project: InsertProject): Promise<Project> {
  const res = await fetch(`${API_BASE}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(project),
  });
  if (!res.ok) throw new Error("Failed to create project");
  return res.json();
}

export async function updateProject(id: number, project: Partial<InsertProject>): Promise<Project> {
  const res = await fetch(`${API_BASE}/projects/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(project),
  });
  if (!res.ok) throw new Error("Failed to update project");
  return res.json();
}

export async function deleteProject(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/projects/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete project");
}

// Integration Configs API
export async function getIntegrationConfigs(): Promise<IntegrationConfig[]> {
  const res = await fetch(`${API_BASE}/integrations`);
  if (!res.ok) throw new Error("Failed to fetch integration configs");
  return res.json();
}

export async function updateIntegrationConfig(integrationId: string, config: Omit<InsertIntegrationConfig, 'integrationId'>): Promise<IntegrationConfig> {
  const res = await fetch(`${API_BASE}/integrations/${integrationId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error("Failed to update integration config");
  return res.json();
}

// Renders API
export async function getRenders(): Promise<Render[]> {
  const res = await fetch(`${API_BASE}/renders`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch renders");
  return res.json();
}

export async function getRender(id: number): Promise<Render> {
  const res = await fetch(`${API_BASE}/renders/${id}`);
  if (!res.ok) throw new Error("Failed to fetch render");
  return res.json();
}

export async function createRender(render: InsertRender): Promise<Render> {
  const res = await fetch(`${API_BASE}/renders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(render),
  });
  if (!res.ok) throw new Error("Failed to create render");
  return res.json();
}

export async function deleteRender(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/renders/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete render");
}

// Feedback API
export async function getFeedbackForRender(renderId: number): Promise<Feedback[]> {
  const res = await fetch(`${API_BASE}/renders/${renderId}/feedback`);
  if (!res.ok) throw new Error("Failed to fetch feedback");
  return res.json();
}

export async function createFeedback(fb: InsertFeedback): Promise<Feedback> {
  const res = await fetch(`${API_BASE}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fb),
  });
  if (!res.ok) throw new Error("Failed to create feedback");
  return res.json();
}

export async function updateFeedback(id: number, fb: Partial<InsertFeedback>): Promise<Feedback> {
  const res = await fetch(`${API_BASE}/feedback/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fb),
  });
  if (!res.ok) throw new Error("Failed to update feedback");
  return res.json();
}

export async function deleteFeedback(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/feedback/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete feedback");
}

// Prompt Templates API
export async function getPromptTemplates(): Promise<PromptTemplate[]> {
  const res = await fetch(`${API_BASE}/prompt-templates`);
  if (!res.ok) throw new Error("Failed to fetch prompt templates");
  return res.json();
}

export async function createPromptTemplate(template: InsertPromptTemplate): Promise<PromptTemplate> {
  const res = await fetch(`${API_BASE}/prompt-templates`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(template),
  });
  if (!res.ok) throw new Error("Failed to create prompt template");
  return res.json();
}

export async function deletePromptTemplate(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/prompt-templates/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete prompt template");
}

// Creative Prompts API
export async function getCreativePrompts(limit: number = 10): Promise<CreativePrompt[]> {
  const res = await fetch(`${API_BASE}/creative-prompts?limit=${limit}`);
  if (!res.ok) throw new Error("Failed to fetch creative prompts");
  return res.json();
}

export async function generateCreativePrompts(category: string, count: number = 5): Promise<CreativePrompt[]> {
  const res = await fetch(`${API_BASE}/creative-prompts/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category, count }),
  });
  if (!res.ok) throw new Error("Failed to generate creative prompts");
  return res.json();
}

export async function markCreativePromptUsed(id: number): Promise<CreativePrompt> {
  const res = await fetch(`${API_BASE}/creative-prompts/${id}/use`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to mark prompt as used");
  return res.json();
}

// Admin API
export interface ApiCallLog {
  id: number;
  service: string;
  model: string;
  endpoint: string;
  method: string;
  requestData: any;
  responseStatus: number | null;
  tokensUsed: number | null;
  cost: string;
  costBreakdown: any;
  pricingDocUrl: string | null;
  createdAt: string;
}

export interface ApiCallStats {
  totalCost: number;
  callCount: number;
  byService: Record<string, { cost: number; count: number }>;
}

export interface AdminUser {
  id: string;
  username: string;
}

export async function adminLogin(username: string, password: string): Promise<{ success: boolean; user?: AdminUser }> {
  const res = await fetch(`${API_BASE}/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Login failed");
  }
  return res.json();
}

export async function adminLogout(): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/logout`, {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) throw new Error("Logout failed");
  return res.json();
}

export async function getAdminMe(): Promise<{ authenticated: boolean; user?: AdminUser }> {
  const res = await fetch(`${API_BASE}/admin/me`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to check authentication");
  return res.json();
}

export async function getApiCallLogs(filters?: {
  service?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}): Promise<ApiCallLog[]> {
  const params = new URLSearchParams();
  if (filters?.service) params.append("service", filters.service);
  if (filters?.startDate) params.append("startDate", filters.startDate);
  if (filters?.endDate) params.append("endDate", filters.endDate);
  if (filters?.limit) params.append("limit", filters.limit.toString());
  if (filters?.offset) params.append("offset", filters.offset.toString());
  
  const res = await fetch(`${API_BASE}/admin/calls?${params.toString()}`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to fetch API call logs");
  return res.json();
}

export async function getApiCallStats(filters?: {
  service?: string;
  startDate?: string;
  endDate?: string;
}): Promise<ApiCallStats> {
  const params = new URLSearchParams();
  if (filters?.service) params.append("service", filters.service);
  if (filters?.startDate) params.append("startDate", filters.startDate);
  if (filters?.endDate) params.append("endDate", filters.endDate);
  
  const res = await fetch(`${API_BASE}/admin/stats?${params.toString()}`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to fetch API call stats");
  return res.json();
}

// Blotato Accounts API
export interface BlotatoAccount {
  id: string;
  name?: string;
  platform?: string;
  network?: string;
}

export async function getBlotatoAccounts(): Promise<{ accounts: BlotatoAccount[]; error?: string }> {
  const res = await fetch(`${API_BASE}/blotato/accounts`);
  if (!res.ok) {
    const error = await res.json();
    return { accounts: [], error: error.error || "Failed to fetch Blotato accounts" };
  }
  return res.json();
}

// Scheduled Posts API
export async function getScheduledPosts(filters?: {
  startDate?: string;
  endDate?: string;
  status?: string;
}): Promise<ScheduledPost[]> {
  const params = new URLSearchParams();
  if (filters?.startDate) params.append("startDate", filters.startDate);
  if (filters?.endDate) params.append("endDate", filters.endDate);
  if (filters?.status) params.append("status", filters.status);
  
  const res = await fetch(`${API_BASE}/scheduled-posts?${params.toString()}`);
  if (!res.ok) throw new Error("Failed to fetch scheduled posts");
  return res.json();
}

export async function getScheduledPost(id: number): Promise<ScheduledPost> {
  const res = await fetch(`${API_BASE}/scheduled-posts/${id}`);
  if (!res.ok) throw new Error("Failed to fetch scheduled post");
  return res.json();
}

export async function createScheduledPost(post: InsertScheduledPost): Promise<ScheduledPost> {
  const res = await fetch(`${API_BASE}/scheduled-posts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(post),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to create scheduled post");
  }
  return res.json();
}

export async function updateScheduledPost(id: number, post: Partial<InsertScheduledPost>): Promise<ScheduledPost> {
  const res = await fetch(`${API_BASE}/scheduled-posts/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(post),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to update scheduled post");
  }
  return res.json();
}

export async function deleteScheduledPost(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/scheduled-posts/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete scheduled post");
}

export async function publishScheduledPostNow(id: number): Promise<ScheduledPost> {
  const res = await fetch(`${API_BASE}/scheduled-posts/${id}/publish-now`, {
    method: "POST",
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to publish post");
  }
  return res.json();
}
