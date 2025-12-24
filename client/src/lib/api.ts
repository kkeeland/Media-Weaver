import type { Asset, InsertAsset, Project, InsertProject, IntegrationConfig, InsertIntegrationConfig, Render, InsertRender, Feedback, InsertFeedback, PromptTemplate, InsertPromptTemplate, CreativePrompt } from "@shared/schema";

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

export async function generateImages(options: GenerateImagesOptions): Promise<{ images: GeneratedImage[]; error?: string; warning?: string; refProcessed?: number; refRequested?: number; model?: string; resolution?: string; actualDimensions?: string }> {
  const res = await fetch(`${API_BASE}/generate/images`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options),
  });
  return res.json();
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
