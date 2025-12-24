import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertAssetSchema, insertProjectSchema, insertIntegrationConfigSchema, insertRenderSchema, insertFeedbackSchema, insertPromptTemplateSchema, insertCreativePromptSchema, insertScheduledPostSchema } from "@shared/schema";
import { ai, generateImage, generateImageWithResolution, is4KModelAvailable, directGoogleAI } from "./replit_integrations/image";
import { Modality, GoogleGenAI } from "@google/genai";
import { textToSpeech, getVoices, testElevenLabsConnection } from "./services/elevenlabs";
import { createBlotatoPost, getBlotatoNetworks, testBlotatoConnection, uploadMediaToBlotato, getBlotatoAccounts, updateBlotatoPost, deleteBlotatoPost, getBlotatoPostStatus } from "./services/blotato";
import { generateVideo, checkVideoStatus, testVeoConnection } from "./services/veo";
import { registerObjectStorageRoutes, ObjectStorageService } from "./replit_integrations/object_storage";
import { generateThumbnail, generatePreview, getImageDimensions } from "./utils/thumbnail";
import { requireAuth } from "./middleware/auth";
import { logApiCall } from "./middleware/apiTracking";

const textAi = new GoogleGenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY,
  httpOptions: {
    apiVersion: "",
    baseUrl: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
  },
});

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Ensure default admin user exists
  try {
    const adminUser = await storage.getUserByUsername("admin");
    if (!adminUser) {
      await storage.createUser({
        username: "admin",
        password: "123", // Plain text for dev - should be hashed in production
      });
      console.log("Created default admin user (username: admin, password: 123)");
    }
  } catch (error) {
    console.error("Error ensuring admin user exists:", error);
  }
  
  // Authentication routes
  app.post("/api/admin/login", async (req, res) => {
    try {
      const { username, password } = req.body;
      
      if (!username || !password) {
        return res.status(400).json({ error: "Username and password are required" });
      }
      
      const user = await storage.getUserByUsername(username);
      
      // For dev: simple password comparison (admin/123)
      // In production, use bcrypt to compare hashed passwords
      if (!user || user.password !== password) {
        return res.status(401).json({ error: "Invalid credentials" });
      }
      
      // Set session
      req.session.isAdmin = true;
      req.session.userId = user.id;
      req.session.username = user.username;
      
      res.json({ 
        success: true, 
        user: { 
          id: user.id, 
          username: user.username 
        } 
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ error: "Login failed" });
    }
  });
  
  app.post("/api/admin/logout", async (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ error: "Logout failed" });
      }
      res.json({ success: true });
    });
  });
  
  app.get("/api/admin/me", async (req, res) => {
    if (req.session?.isAdmin) {
      res.json({ 
        authenticated: true, 
        user: { 
          id: req.session.userId, 
          username: req.session.username 
        } 
      });
    } else {
      res.json({ authenticated: false });
    }
  });
  
  // Admin API routes (protected)
  app.get("/api/admin/calls", requireAuth, async (req, res) => {
    try {
      const service = req.query.service as string | undefined;
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;
      const offset = req.query.offset ? parseInt(req.query.offset as string) : 0;
      
      const logs = await storage.getApiCallLogs({
        service,
        startDate,
        endDate,
        limit,
        offset,
      });
      
      res.json(logs);
    } catch (error) {
      console.error("Error fetching API call logs:", error);
      res.status(500).json({ error: "Failed to fetch API call logs" });
    }
  });
  
  app.get("/api/admin/stats", requireAuth, async (req, res) => {
    try {
      const service = req.query.service as string | undefined;
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;
      
      const stats = await storage.getApiCallStats({
        service,
        startDate,
        endDate,
      });
      
      res.json(stats);
    } catch (error) {
      console.error("Error fetching API call stats:", error);
      res.status(500).json({ error: "Failed to fetch API call stats" });
    }
  });
  
  app.get("/api/admin/pricing", requireAuth, async (req, res) => {
    res.json({
      pricing: {
        "gemini-3-pro-image-preview": {
          "1K": 0.05,
          "2K": 0.10,
          "4K": 0.20,
          docUrl: "https://ai.google.dev/pricing",
        },
        "gemini-2.5-flash-image": {
          perImage: 0.01,
          docUrl: "https://ai.google.dev/pricing",
        },
        "gemini-2.5-flash": {
          inputTokens: 0.075 / 1_000_000,
          outputTokens: 0.30 / 1_000_000,
          docUrl: "https://ai.google.dev/pricing",
        },
        "gemini-2.5-pro": {
          inputTokens: 1.25 / 1_000_000,
          outputTokens: 5.00 / 1_000_000,
          docUrl: "https://ai.google.dev/pricing",
        },
        veo: {
          perSecond: 0.10,
          docUrl: "https://ai.google.dev/pricing",
        },
      },
    });
  });
  
  // Assets API
  app.get("/api/assets", async (req, res) => {
    try {
      const assets = await storage.getAssets();
      // Strip large base64 data for faster loading - only if thumbnail exists
      const optimizedAssets = assets.map(asset => ({
        ...asset,
        // Only strip base64 URL if thumbnail exists, otherwise keep URL for display
        url: (asset.url.startsWith('data:') && asset.thumbnail) ? '[base64-stripped]' : asset.url,
      }));
      res.json(optimizedAssets);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch assets" });
    }
  });
  
  // Get single asset with full data (for downloads)
  app.get("/api/assets/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const asset = await storage.getAsset(id);
      if (!asset) {
        return res.status(404).json({ error: "Asset not found" });
      }
      res.json(asset);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch asset" });
    }
  });
  
  app.post("/api/assets", async (req, res) => {
    try {
      const data = insertAssetSchema.parse(req.body);
      
      if (data.type === "image" && data.url.startsWith("data:image/") && !data.thumbnail) {
        const thumbnail = await generateThumbnail(data.url);
        if (thumbnail) {
          data.thumbnail = thumbnail;
        }
      }
      
      const asset = await storage.createAsset(data);
      res.status(201).json(asset);
    } catch (error) {
      res.status(400).json({ error: "Invalid asset data" });
    }
  });
  
  app.delete("/api/assets/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteAsset(id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete asset" });
    }
  });
  
  // Backfill better thumbnails for existing assets
  app.post("/api/assets/backfill-thumbnails", async (req, res) => {
    try {
      const assets = await storage.getAssets();
      let updated = 0;
      
      for (const asset of assets) {
        if (asset.type === "image" && asset.url.startsWith('data:')) {
          // Regenerate thumbnail with better quality
          const thumbnail = await generateThumbnail(asset.url);
          if (thumbnail) {
            await storage.updateAsset(asset.id, { thumbnail });
            updated++;
            console.log(`Backfilled asset ${asset.id} with better thumbnail`);
          }
        }
      }
      
      res.json({ message: `Updated ${updated} assets with better thumbnails` });
    } catch (error) {
      console.error("Asset backfill error:", error);
      res.status(500).json({ error: "Failed to backfill asset thumbnails" });
    }
  });
  
  // Projects API
  app.get("/api/projects", async (req, res) => {
    try {
      const projects = await storage.getProjects();
      res.json(projects);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch projects" });
    }
  });
  
  app.get("/api/projects/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const project = await storage.getProject(id);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }
      res.json(project);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch project" });
    }
  });
  
  app.post("/api/projects", async (req, res) => {
    try {
      const data = insertProjectSchema.parse(req.body);
      const project = await storage.createProject(data);
      res.status(201).json(project);
    } catch (error) {
      res.status(400).json({ error: "Invalid project data" });
    }
  });
  
  app.patch("/api/projects/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const data = insertProjectSchema.partial().parse(req.body);
      const project = await storage.updateProject(id, data);
      res.json(project);
    } catch (error) {
      res.status(400).json({ error: "Invalid project data" });
    }
  });
  
  app.delete("/api/projects/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteProject(id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete project" });
    }
  });
  
  // Integration Configs API
  app.get("/api/integrations", async (req, res) => {
    try {
      const configs = await storage.getIntegrationConfigs();
      res.json(configs);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch integration configs" });
    }
  });
  
  app.put("/api/integrations/:integrationId", async (req, res) => {
    try {
      const { integrationId } = req.params;
      const data = insertIntegrationConfigSchema.parse({ 
        ...req.body, 
        integrationId 
      });
      const config = await storage.upsertIntegrationConfig(data);
      res.json(config);
    } catch (error) {
      res.status(400).json({ error: "Invalid integration config" });
    }
  });

  // Renders API - optimized for Gallery (strips large base64 data)
  app.get("/api/renders", async (req, res) => {
    try {
      const renders = await storage.getRenders();
      // Strip base64 data from outputImages and referenceImages for faster loading
      // Gallery only needs thumbnails; detail view fetches full data
      // Keep thumbnails and previewImages for display
      const optimizedRenders = renders.map(render => ({
        ...render,
        outputImages: render.outputImages.map(img => 
          img.startsWith('data:') ? '[base64-stripped]' : img
        ),
        referenceImages: [], // Strip reference images entirely for listing
        // thumbnail and previewImages are preserved for display
      }));
      res.json(optimizedRenders);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch renders" });
    }
  });

  app.get("/api/renders/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const render = await storage.getRender(id);
      if (!render) {
        return res.status(404).json({ error: "Render not found" });
      }
      res.json(render);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch render" });
    }
  });

  app.post("/api/renders", async (req, res) => {
    try {
      const data = insertRenderSchema.parse(req.body);
      
      console.log(`[Render Create] Creating render with ${data.referenceImages?.length || 0} reference images`);
      if (data.referenceImages && data.referenceImages.length > 0) {
        console.log(`[Render Create] Reference image URLs (first 50 chars each):`, 
          data.referenceImages.map((url: string) => url.substring(0, 50)));
      }
      
      // Generate thumbnail and preview images from the first output image
      if (data.outputImages && data.outputImages.length > 0) {
        const previewImages: string[] = [];
        
        for (const image of data.outputImages) {
          // Generate preview for each output image
          if (image.startsWith('data:')) {
            const preview = await generatePreview(image);
            if (preview) {
              previewImages.push(preview);
            }
          } else if (image.startsWith('/objects/')) {
            // For object storage URLs, we need to fetch and generate preview
            try {
              const objectStorageService = new ObjectStorageService();
              const imageData = await objectStorageService.getObjectAsBase64(image);
              if (imageData) {
                const preview = await generatePreview(`data:${imageData.mimeType};base64,${imageData.base64}`);
                if (preview) {
                  previewImages.push(preview);
                }
              }
            } catch (err) {
              console.error('Failed to generate preview from object storage:', err);
            }
          }
        }
        
        if (previewImages.length > 0) {
          data.previewImages = previewImages;
        }
        
        // Generate thumbnail from first image if not already set
        if (!data.thumbnail) {
          const firstImage = data.outputImages[0];
          if (firstImage.startsWith('data:')) {
            data.thumbnail = await generateThumbnail(firstImage);
          } else if (firstImage.startsWith('/objects/')) {
            try {
              const objectStorageService = new ObjectStorageService();
              const imageData = await objectStorageService.getObjectAsBase64(firstImage);
              if (imageData) {
                data.thumbnail = await generateThumbnail(`data:${imageData.mimeType};base64,${imageData.base64}`);
              }
            } catch (err) {
              console.error('Failed to generate thumbnail from object storage:', err);
            }
          }
        }
      }
      
      const render = await storage.createRender(data);
      console.log(`[Render Create] ✓ Render created with ID ${render.id}, ${render.referenceImages?.length || 0} reference images saved`);
      res.status(201).json(render);
    } catch (error) {
      console.error("Error creating render:", error);
      res.status(400).json({ error: "Invalid render data" });
    }
  });

  app.delete("/api/renders/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteRender(id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete render" });
    }
  });

  // Backfill thumbnails and previews for existing renders
  app.post("/api/renders/backfill-thumbnails", async (req, res) => {
    try {
      const renders = await storage.getRenders();
      const objectStorageService = new ObjectStorageService();
      let updated = 0;
      
      for (const render of renders) {
        // Force regenerate for all renders that have output images
        if (render.outputImages.length > 0) {
          let thumbnailData: string | null = null;
          const previewImages: string[] = [];
          
          // Helper to get base64 data from various image sources
          const getImageBase64 = async (imageUrl: string): Promise<string | null> => {
            if (imageUrl.startsWith('data:')) {
              return imageUrl;
            } else if (imageUrl.startsWith('/objects/')) {
              try {
                const imageData = await objectStorageService.getObjectAsBase64(imageUrl);
                if (imageData) {
                  return `data:${imageData.mimeType};base64,${imageData.base64}`;
                }
              } catch (err) {
                console.error(`Failed to fetch object storage image:`, err);
              }
            } else if (imageUrl.startsWith('https://')) {
              try {
                const response = await fetch(imageUrl);
                if (response.ok) {
                  const arrayBuffer = await response.arrayBuffer();
                  const base64 = Buffer.from(arrayBuffer).toString('base64');
                  const contentType = response.headers.get('content-type') || 'image/png';
                  return `data:${contentType};base64,${base64}`;
                }
              } catch (err) {
                console.error(`Failed to fetch external image:`, err);
              }
            }
            return null;
          };
          
          // Generate thumbnail from first image
          const firstImageBase64 = await getImageBase64(render.outputImages[0]);
          if (firstImageBase64) {
            thumbnailData = await generateThumbnail(firstImageBase64);
          }
          
          // Generate previews for all output images
          for (const image of render.outputImages) {
            const imageBase64 = await getImageBase64(image);
            if (imageBase64) {
              const preview = await generatePreview(imageBase64);
              if (preview) {
                previewImages.push(preview);
              }
            }
          }
          
          // Update render with new thumbnail and previews
          const updateData: any = {};
          if (thumbnailData) {
            updateData.thumbnail = thumbnailData;
          }
          if (previewImages.length > 0) {
            updateData.previewImages = previewImages;
          }
          
          if (Object.keys(updateData).length > 0) {
            await storage.updateRender(render.id, updateData);
            updated++;
            console.log(`Backfilled render ${render.id} with thumbnail and ${previewImages.length} previews`);
          }
        }
      }
      
      res.json({ message: `Updated ${updated} renders with thumbnails and previews` });
    } catch (error) {
      console.error("Backfill error:", error);
      res.status(500).json({ error: "Failed to backfill thumbnails" });
    }
  });

  // Feedback API
  app.get("/api/renders/:renderId/feedback", async (req, res) => {
    try {
      const renderId = parseInt(req.params.renderId);
      const feedbackList = await storage.getFeedbackForRender(renderId);
      res.json(feedbackList);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch feedback" });
    }
  });

  app.post("/api/feedback", async (req, res) => {
    try {
      const data = insertFeedbackSchema.parse(req.body);
      const fb = await storage.createFeedback(data);
      res.status(201).json(fb);
    } catch (error) {
      console.error("Error creating feedback:", error);
      res.status(400).json({ error: "Invalid feedback data" });
    }
  });

  app.patch("/api/feedback/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const data = insertFeedbackSchema.partial().parse(req.body);
      const fb = await storage.updateFeedback(id, data);
      res.json(fb);
    } catch (error) {
      res.status(400).json({ error: "Invalid feedback data" });
    }
  });

  app.delete("/api/feedback/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteFeedback(id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete feedback" });
    }
  });

  // Prompt Template routes
  app.get("/api/prompt-templates", async (_req, res) => {
    try {
      const templates = await storage.getPromptTemplates();
      res.json(templates);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch prompt templates" });
    }
  });

  app.post("/api/prompt-templates", async (req, res) => {
    try {
      const data = insertPromptTemplateSchema.parse(req.body);
      const template = await storage.createPromptTemplate(data);
      res.status(201).json(template);
    } catch (error: any) {
      console.error("Error creating prompt template:", error);
      if (error?.name === "ZodError") {
        res.status(400).json({ error: "Invalid template data" });
      } else {
        res.status(500).json({ error: "Failed to create template" });
      }
    }
  });

  app.delete("/api/prompt-templates/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deletePromptTemplate(id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to delete template" });
    }
  });

  // Test integration connection
  app.post("/api/integrations/:integrationId/test", async (req, res) => {
    try {
      const { integrationId } = req.params;
      let connected = false;
      
      switch (integrationId) {
        case "gemini":
        case "openai":
          // Using managed Gemini - test connection
          try {
            const testResponse = await ai.models.generateContent({
              model: "gemini-2.5-flash",
              contents: "test",
            });
            connected = !!testResponse;
            
            // Track test API call (successful)
            try {
              const testText = "test";
              const responseText = testResponse.text || "";
              const estimatedInputTokens = Math.ceil(testText.length / 4);
              const estimatedOutputTokens = Math.ceil(responseText.length / 3);
              
              await logApiCall({
                service: "gemini-text",
                model: "gemini-2.5-flash",
                endpoint: "/api/integrations/:integrationId/test",
                method: "POST",
                requestData: { integrationId, test: true },
                responseStatus: 200,
                tokensUsed: {
                  input: estimatedInputTokens,
                  output: estimatedOutputTokens,
                },
                metadata: {
                  isTest: true,
                },
              });
            } catch (trackingError) {
              console.error("Failed to track test API call:", trackingError);
            }
          } catch (testError) {
            connected = false;
            
            // Track test API call (failed)
            try {
              const testText = "test";
              const estimatedInputTokens = Math.ceil(testText.length / 4);
              
              await logApiCall({
                service: "gemini-text",
                model: "gemini-2.5-flash",
                endpoint: "/api/integrations/:integrationId/test",
                method: "POST",
                requestData: { 
                  integrationId, 
                  test: true,
                  error: testError instanceof Error ? testError.message : String(testError)
                },
                responseStatus: 500,
                tokensUsed: {
                  input: estimatedInputTokens,
                  output: 0,
                },
                metadata: {
                  isTest: true,
                },
              });
            } catch (trackingError) {
              console.error("Failed to track test API call error:", trackingError);
            }
          }
          break;
        case "elevenlabs":
          const elevenLabsKey = process.env.ELEVENLABS_API_KEY;
          if (elevenLabsKey) {
            connected = await testElevenLabsConnection(elevenLabsKey);
          }
          break;
        case "blotato":
          const blotatoConfig = await storage.getIntegrationConfig("blotato");
          const blotatoKey = blotatoConfig?.apiKey || process.env.BLOTATO_API_KEY;
          if (blotatoKey) {
            connected = await testBlotatoConnection(blotatoKey);
          }
          break;
        case "veo":
          const veoKey = process.env.GOOGLE_AI_API_KEY;
          if (veoKey) {
            connected = await testVeoConnection(veoKey);
          }
          break;
      }
      
      res.json({ connected });
    } catch (error) {
      res.status(500).json({ error: "Connection test failed" });
    }
  });

  // Create object storage service instance for file uploads
  const objectStorageService = new ObjectStorageService();

  // Image Generation API - Gemini 3 Pro Image (Nano Banana Pro) with true 4K resolution
  
  app.post("/api/generate/images", async (req, res) => {
    let modelName = "gemini-2.5-flash-image"; // Default for error tracking
    let directGoogleAIClient: GoogleGenAI | null = null;
    
    try {
      const { prompt, n = 1, referenceImages = [], aspectRatio = "1:1", resolution = "1K" } = req.body;
      
      if (!prompt) {
        return res.status(400).json({ error: "Prompt is required" });
      }

      // Get API keys from database (configured via Integrations page) or environment variables
      // Check multiple possible integration IDs: "nano", "gemini", "openai"
      const nanoConfig = await storage.getIntegrationConfig("nano");
      const geminiConfig = await storage.getIntegrationConfig("gemini");
      const openaiConfig = await storage.getIntegrationConfig("openai");
      
      // Debug: Log what we found
      console.log("[IMAGE GEN] Checking API keys:");
      console.log(`[IMAGE GEN] - nano config: ${nanoConfig ? `found (has key: ${!!nanoConfig.apiKey})` : 'not found'}`);
      console.log(`[IMAGE GEN] - gemini config: ${geminiConfig ? `found (has key: ${!!geminiConfig.apiKey})` : 'not found'}`);
      console.log(`[IMAGE GEN] - openai config: ${openaiConfig ? `found (has key: ${!!openaiConfig.apiKey})` : 'not found'}`);
      console.log(`[IMAGE GEN] - GOOGLE_AI_API_KEY env: ${process.env.GOOGLE_AI_API_KEY ? 'set' : 'not set'}`);
      
      // Try database first, then fall back to environment variables
      const googleAIKey = nanoConfig?.apiKey || geminiConfig?.apiKey || openaiConfig?.apiKey || process.env.GOOGLE_AI_API_KEY;
      const replitApiKey = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
      const replitBaseUrl = process.env.AI_INTEGRATIONS_GEMINI_BASE_URL;
      
      const hasGoogleAIKey = !!googleAIKey;
      const hasReplitKey = !!(replitApiKey && replitBaseUrl);
      
      console.log(`[IMAGE GEN] - Final googleAIKey: ${hasGoogleAIKey ? 'available' : 'not available'}`);
      console.log(`[IMAGE GEN] - Replit keys: ${hasReplitKey ? 'available' : 'not available'}`);
      
      if (!hasGoogleAIKey && !hasReplitKey) {
        // Get all integration configs for better error message
        const allConfigs = await storage.getIntegrationConfigs();
        const configList = allConfigs.map(c => `${c.integrationId} (has key: ${!!c.apiKey})`).join(', ');
        console.log(`[IMAGE GEN] All integration configs: ${configList || 'none'}`);
        
        return res.status(400).json({ 
          error: "Image generation API keys not configured.",
          details: `Please configure your Google AI API key in the Integrations page (integration ID: "nano", "gemini", or "openai"), or set GOOGLE_AI_API_KEY environment variable. For Replit, set AI_INTEGRATIONS_GEMINI_API_KEY and AI_INTEGRATIONS_GEMINI_BASE_URL. Found configs: ${configList || 'none'}`
        });
      }

      const images: { url: string; thumbnail?: string | null; base64?: string; mimeType?: string; width?: number; height?: number }[] = [];
      const generateCount = Math.min(n, 4);
      
      // Create Google AI clients dynamically with keys from database or environment
      let replitAIClient: GoogleGenAI | null = null;
      
      if (googleAIKey) {
        directGoogleAIClient = new GoogleGenAI({ apiKey: googleAIKey });
      }
      
      if (replitApiKey && replitBaseUrl) {
        replitAIClient = new GoogleGenAI({
          apiKey: replitApiKey,
          httpOptions: {
            apiVersion: "",
            baseUrl: replitBaseUrl,
          },
        });
      }
      
      // Determine which model to use
      const use4KModel = !!directGoogleAIClient;
      modelName = use4KModel ? "gemini-3-pro-image-preview" : "gemini-2.5-flash-image";
      
      console.log(`[IMAGE GEN] ========================================`);
      console.log(`[IMAGE GEN] Model: ${modelName}`);
      console.log(`[IMAGE GEN] 4K Available: ${use4KModel}`);
      console.log(`[IMAGE GEN] Requested Resolution: ${resolution}`);
      console.log(`[IMAGE GEN] Aspect Ratio: ${aspectRatio}`);
      console.log(`[IMAGE GEN] Reference Images: ${referenceImages.length}`);
      console.log(`[IMAGE GEN] ========================================`);

      // Pre-process reference images to convert any URLs to base64
      const processedReferences: { mimeType: string; data: string }[] = [];
      console.log(`[Image Gen] Processing ${referenceImages.length} reference images...`);
      
      // Validation helper functions
      const validateBase64 = (data: string): boolean => {
        const clean = data.trim().replace(/\s/g, '');
        const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/;
        return base64Regex.test(clean);
      };
      
      const validateImageSize = (base64Data: string): { valid: boolean; sizeMB: number } => {
        const sizeInBytes = (base64Data.length * 3) / 4;
        const sizeInMB = sizeInBytes / (1024 * 1024);
        return { valid: sizeInMB <= 7, sizeMB: sizeInMB };
      };
      
      const validateMimeType = (mimeType: string): boolean => {
        const supportedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/heic', 'image/heif'];
        return supportedTypes.includes(mimeType.toLowerCase());
      };
      
      for (let i = 0; i < Math.min(referenceImages.length, 10); i++) {
        const refImage = referenceImages[i];
        console.log(`[Image Gen] Processing reference ${i + 1}/${referenceImages.length}: ${refImage.substring(0, 100)}...`);
        
        if (refImage.startsWith('data:')) {
          const matches = refImage.match(/^data:([^;]+);base64,(.+)$/);
          if (matches) {
            let base64Data = matches[2].trim();
            
            // Remove any whitespace/newlines that might have been added
            base64Data = base64Data.replace(/\s/g, '');
            
            // Validate base64 format
            if (!validateBase64(base64Data)) {
              console.error(`[Image Gen] ✗ Reference ${i + 1}: Invalid base64 encoding detected`);
              continue;
            }
            
            // Check size (7MB max)
            const sizeCheck = validateImageSize(base64Data);
            if (!sizeCheck.valid) {
              console.error(`[Image Gen] ✗ Reference ${i + 1}: Image too large (${sizeCheck.sizeMB.toFixed(2)}MB, max 7MB)`);
              continue;
            }
            
            // Validate MIME type
            if (!validateMimeType(matches[1])) {
              console.warn(`[Image Gen] ⚠️  Reference ${i + 1}: Unsupported MIME type: ${matches[1]} (will try anyway)`);
            }
            
            processedReferences.push({
              mimeType: matches[1],
              data: base64Data
            });
            console.log(`[Image Gen] ✓ Reference ${i + 1}: Extracted base64 data (${base64Data.length} chars, ${sizeInMB.toFixed(2)}MB, mimeType: ${matches[1]})`);
          } else {
            console.warn(`[Image Gen] ✗ Reference ${i + 1}: Invalid data: URL format`);
          }
        } else if (refImage.startsWith('/objects/')) {
          try {
            console.log(`[Image Gen] Fetching object storage image: ${refImage}`);
            const result = await objectStorageService.getObjectAsBase64(refImage);
            if (result) {
              // Clean and validate base64 format
              const cleanBase64 = result.base64.trim().replace(/\s/g, '');
              
              if (!validateBase64(cleanBase64)) {
                console.error(`[Image Gen] ✗ Reference ${i + 1}: Invalid base64 encoding from object storage`);
                continue;
              }
              
              // Check size
              const sizeCheck = validateImageSize(cleanBase64);
              if (!sizeCheck.valid) {
                console.error(`[Image Gen] ✗ Reference ${i + 1}: Image too large (${sizeCheck.sizeMB.toFixed(2)}MB, max 7MB)`);
                continue;
              }
              
              // Validate MIME type
              if (!validateMimeType(result.mimeType)) {
                console.warn(`[Image Gen] ⚠️  Reference ${i + 1}: Unsupported MIME type: ${result.mimeType} (will try anyway)`);
              }
              
              processedReferences.push({
                mimeType: result.mimeType,
                data: cleanBase64
              });
              console.log(`[Image Gen] ✓ Reference ${i + 1}: Fetched from object storage (${cleanBase64.length} chars, ${sizeInMB.toFixed(2)}MB, mimeType: ${result.mimeType})`);
            } else {
              console.warn(`[Image Gen] ✗ Reference ${i + 1}: Failed to fetch from object storage (returned null)`);
            }
          } catch (err) {
            console.error(`[Image Gen] ✗ Reference ${i + 1}: Error fetching from object storage:`, err);
          }
        } else if (refImage.startsWith('http://') || refImage.startsWith('https://')) {
          // Handle HTTP/HTTPS URLs by fetching and converting to base64
          try {
            console.log(`[Image Gen] Fetching HTTP image: ${refImage}`);
            const response = await fetch(refImage);
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            const arrayBuffer = await response.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);
            
            // Check size before encoding (7MB max)
            const sizeInMB = buffer.length / (1024 * 1024);
            if (sizeInMB > 7) {
              console.error(`[Image Gen] ✗ Reference ${i + 1}: Image too large (${sizeInMB.toFixed(2)}MB, max 7MB)`);
              continue;
            }
            
            const base64 = buffer.toString('base64');
            const contentType = response.headers.get('content-type') || 'image/png';
            
            // Validate base64 encoding
            if (!validateBase64(base64)) {
              console.error(`[Image Gen] ✗ Reference ${i + 1}: Failed to encode as valid base64`);
              continue;
            }
            
            // Validate MIME type
            if (!validateMimeType(contentType)) {
              console.warn(`[Image Gen] ⚠️  Reference ${i + 1}: Unsupported MIME type: ${contentType} (will try anyway)`);
            }
            
            processedReferences.push({
              mimeType: contentType,
              data: base64
            });
            console.log(`[Image Gen] ✓ Reference ${i + 1}: Fetched HTTP image (${base64.length} chars, ${sizeInMB.toFixed(2)}MB, mimeType: ${contentType})`);
          } catch (err) {
            console.error(`[Image Gen] ✗ Reference ${i + 1}: Error fetching HTTP image:`, err);
          }
        } else {
          console.warn(`[Image Gen] ✗ Reference ${i + 1}: Unrecognized URL format: ${refImage.substring(0, 100)}`);
        }
      }

      const requestedRefCount = referenceImages.length;
      const processedRefCount = processedReferences.length;
      
      // Detect invalid reference URLs (like [base64-stripped] placeholders)
      const invalidRefs = referenceImages.filter((url: string) => 
        !url.startsWith('data:') && !url.startsWith('/objects/') && !url.startsWith('http://') && !url.startsWith('https://')
      );
      if (invalidRefs.length > 0) {
        console.warn(`[Image Gen] WARNING: ${invalidRefs.length} invalid reference URL(s) detected:`, 
          invalidRefs.map((url: string) => url.substring(0, 50)));
      }
      
      const refWarning = requestedRefCount > 0 && processedRefCount < requestedRefCount 
        ? `${requestedRefCount - processedRefCount} of ${requestedRefCount} reference images could not be processed.`
        : null;
      
      console.log(`[Image Gen] ========================================`);
      console.log(`[Image Gen] Reference Image Summary:`);
      console.log(`[Image Gen] - Requested: ${requestedRefCount}`);
      console.log(`[Image Gen] - Successfully processed: ${processedRefCount}`);
      if (requestedRefCount > 0 && processedRefCount < requestedRefCount) {
        console.log(`[Image Gen] - ⚠️  WARNING: ${requestedRefCount - processedRefCount} reference(s) failed to process`);
      }
      if (requestedRefCount > 0) {
        console.log(`[Image Gen] - Reference URLs (first 100 chars each):`, referenceImages.map((url: string) => url.substring(0, 100)));
      }
      console.log(`[Image Gen] ========================================`);
      console.log(`[Image Gen] Processing ${generateCount} image(s) with ${processedRefCount} reference image(s)`);
      
      // Log actual dimensions of reference images
      for (let i = 0; i < processedReferences.length; i++) {
        const dims = await getImageDimensions(processedReferences[i].data);
        if (dims) {
          console.log(`[IMAGE GEN] Reference Image ${i + 1} dimensions: ${dims.width}x${dims.height}px`);
        }
      }

      // Build prompt with STRONG reference instruction at the START if references exist
      // The instruction must be forceful and mandatory to ensure the AI actually uses the references
      let enhancedPrompt: string;
      if (processedReferences.length > 0) {
        // Create explicit labeling for each reference
        const refLabels = processedReferences.map((_, i) => `Reference Image ${i + 1}`).join(", ");
        
        // STRONG mandatory instruction - be explicit about images in THIS request
        const referenceInstruction = `IMPORTANT: I am providing ${processedReferences.length} reference image(s) in this request. These images show EXACT products, designs, colors, logos, text, and branding that you MUST replicate in your generated image.

CRITICAL REQUIREMENTS:
1. Look at the ${processedReferences.length} image(s) provided in this request - these are your reference images
2. Copy the EXACT product designs, colors, logos, and text from those reference images - do not change, reinterpret, or modify them
3. Use the same visual style, art direction, lighting, and composition as shown in the reference images
4. If the prompt mentions products from the references, use the EXACT designs shown in those reference images
5. The generated image must look like it belongs in the same series as the reference images

Now generate this image based on the reference images provided and this description: ${prompt}

Remember: The images provided in this request are your reference - use them exactly as shown.`;
        
        enhancedPrompt = referenceInstruction;
        console.log(`[Image Gen] Using STRONG style transfer prompt with ${processedReferences.length} references`);
      } else {
        enhancedPrompt = prompt;
      }

      for (let i = 0; i < generateCount; i++) {
        let base64Data: string | null = null;
        let mimeType = "image/png";

        if (use4KModel && directGoogleAIClient) {
          // Use Gemini 3 Pro Image with true resolution parameter
          const contents: any[] = [];
          const parts: any[] = [];
          
          // Try alternative structure: Interleave images with explicit text labels
          // This helps the model understand these are reference images to copy from
          for (let refIdx = 0; refIdx < processedReferences.length; refIdx++) {
            const ref = processedReferences[refIdx];
            
            // Add explicit label before each image to help model understand
            parts.push({ 
              text: `[REFERENCE IMAGE ${refIdx + 1} - COPY THIS EXACT DESIGN AND STYLE]` 
            });
            
            // Structure matches @google/genai SDK: inlineData with mimeType (camelCase) and data
            parts.push({
              inlineData: {
                mimeType: ref.mimeType,
                data: ref.data
              }
            });
            
            console.log(`[Image Gen] ✓ Reference ${refIdx + 1}: Added with label (${ref.mimeType}, ${ref.data.length} chars base64)`);
            console.log(`[Image Gen]   Base64 preview: ${ref.data.substring(0, 50)}...`);
          }
          
          // Then add the prompt with instructions
          parts.push({ text: enhancedPrompt });
          contents.push({ role: "user", parts });
          
          console.log(`[Image Gen] Using INTERLEAVED structure: ${processedReferences.length} images with labels + 1 text prompt`);
          
          // Detailed logging of request structure
          console.log(`[Image Gen] ========================================`);
          console.log(`[Image Gen] API REQUEST STRUCTURE:`);
          console.log(`[Image Gen] - Model: gemini-3-pro-image-preview`);
          console.log(`[Image Gen] - Contents array length: ${contents.length}`);
          console.log(`[Image Gen] - Parts array length: ${parts.length}`);
          console.log(`[Image Gen] - Image parts: ${processedReferences.length}`);
          console.log(`[Image Gen] - Text parts: 1`);
          
          // Verify reference images are actually in the parts array
          const imagePartsCount = parts.filter(p => p.inlineData).length;
          const textPartsCount = parts.filter(p => p.text).length;
          console.log(`[Image Gen] - VERIFICATION: ${imagePartsCount} image parts, ${textPartsCount} text parts in array`);
          
          if (imagePartsCount !== processedReferences.length) {
            console.error(`[Image Gen] ⚠️  WARNING: Mismatch! Expected ${processedReferences.length} image parts, found ${imagePartsCount}`);
          }
          
          console.log(`[Image Gen] - Contents structure:`);
          console.log(`[Image Gen]   [`);
          console.log(`[Image Gen]     {`);
          console.log(`[Image Gen]       role: "user",`);
          console.log(`[Image Gen]       parts: [`);
          for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            if (part.inlineData) {
              console.log(`[Image Gen]         { inlineData: { mimeType: "${part.inlineData.mimeType}", data: "${part.inlineData.data.substring(0, 50)}..." } },`);
            } else if (part.text) {
              console.log(`[Image Gen]         { text: "${part.text.substring(0, 100)}..." },`);
            }
          }
          console.log(`[Image Gen]       ]`);
          console.log(`[Image Gen]     }`);
          console.log(`[Image Gen]   ]`);
          console.log(`[Image Gen] - Config:`);
          console.log(`[Image Gen]   {`);
          console.log(`[Image Gen]     responseModalities: [TEXT, IMAGE],`);
          console.log(`[Image Gen]     imageConfig: { aspectRatio: "${aspectRatio}", imageSize: "${resolution}" }`);
          console.log(`[Image Gen]   }`);
          console.log(`[Image Gen] ========================================`);
          
          // Final verification before API call
          console.log(`[Image Gen] FINAL PRE-API CHECK:`);
          console.log(`[Image Gen] - Parts array length: ${parts.length}`);
          console.log(`[Image Gen] - Image parts count: ${parts.filter(p => p.inlineData).length}`);
          console.log(`[Image Gen] - Text parts count: ${parts.filter(p => p.text).length}`);
          console.log(`[Image Gen] - First part is: ${parts[0]?.inlineData ? 'IMAGE' : parts[0]?.text ? 'TEXT' : 'UNKNOWN'}`);
          console.log(`[Image Gen] - Last part is: ${parts[parts.length - 1]?.inlineData ? 'IMAGE' : parts[parts.length - 1]?.text ? 'TEXT' : 'UNKNOWN'}`);
          console.log(`[Image Gen] - Contents structure: ${JSON.stringify(contents.map(c => ({
            role: c.role,
            partsCount: c.parts?.length || 0,
            partTypes: c.parts?.map((p: any) => p.inlineData ? 'image' : p.text ? 'text' : 'unknown')
          })), null, 2)}`);
          
          // Log sanitized request payload (no full base64)
          const sanitizedContents = contents.map((c: any) => ({
            role: c.role,
            parts: c.parts?.map((p: any) => {
              if (p.inlineData) {
                return {
                  inlineData: {
                    mimeType: p.inlineData.mimeType,
                    dataLength: p.inlineData.data?.length || 0,
                    dataPreview: p.inlineData.data?.substring(0, 20) + '...'
                  }
                };
              } else if (p.text) {
                return {
                  text: p.text.substring(0, 200) + (p.text.length > 200 ? '...' : '')
                };
              }
              return p;
            })
          }));
          console.log(`[Image Gen] - Sanitized request payload:`, JSON.stringify(sanitizedContents, null, 2));

          try {
            const response = await directGoogleAIClient.models.generateContent({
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

            console.log(`[Image Gen] ========================================`);
            console.log(`[Image Gen] ✓ API Response received`);
            console.log(`[Image Gen] - Response type: ${typeof response}`);
            console.log(`[Image Gen] - Candidates: ${response.candidates?.length || 0}`);
            
            // Log full response structure (sanitized)
            if (response.candidates && response.candidates.length > 0) {
              const candidate = response.candidates[0];
              console.log(`[Image Gen] - Candidate structure:`, {
                finishReason: candidate.finishReason,
                finishMessage: candidate.finishMessage,
                safetyRatings: candidate.safetyRatings,
                contentParts: candidate.content?.parts?.map((p: any) => 
                  p.inlineData ? 'image' : p.text ? `text(${p.text?.substring(0, 50)}...)` : 'unknown'
                ),
                tokenCount: candidate.tokenCount
              });
            }
            
            // Check for any warnings or filters
            if (response.promptFeedback) {
              console.log(`[Image Gen] - Prompt feedback:`, JSON.stringify(response.promptFeedback, null, 2));
              if (response.promptFeedback.blockReason) {
                console.warn(`[Image Gen] ⚠️  PROMPT BLOCKED: ${response.promptFeedback.blockReason}`);
              }
            }
            
            const candidate = response.candidates?.[0];
            if (!candidate) {
              console.error(`[Image Gen] ✗ No candidates in response`);
              console.log(`[Image Gen] - Full response:`, JSON.stringify(response, null, 2));
              throw new Error("No candidates in API response");
            }
            
            console.log(`[Image Gen] - Candidate finish reason: ${candidate.finishReason || 'unknown'}`);
            if (candidate.finishReason && candidate.finishReason !== 'STOP') {
              console.warn(`[Image Gen] ⚠️  Unexpected finish reason: ${candidate.finishReason}`);
              if (candidate.finishMessage) {
                console.warn(`[Image Gen] - Finish message: ${candidate.finishMessage}`);
              }
            }
            
            // Check safety ratings
            if (candidate.safetyRatings && candidate.safetyRatings.length > 0) {
              console.log(`[Image Gen] - Safety ratings:`, candidate.safetyRatings.map((r: any) => ({
                category: r.category,
                probability: r.probability,
                blocked: r.blocked
              })));
            }
            
            // Log all parts in response
            console.log(`[Image Gen] - Response parts breakdown:`, candidate?.content?.parts?.map((p: any, idx: number) => ({
              index: idx,
              type: p.inlineData ? 'image' : p.text ? 'text' : 'unknown',
              hasData: !!(p.inlineData?.data || p.text),
              dataLength: p.inlineData?.data?.length || p.text?.length || 0
            })));
            
            const imagePart = candidate?.content?.parts?.find(
              (part: any) => part.inlineData
            );

            if (imagePart?.inlineData?.data) {
              mimeType = imagePart.inlineData.mimeType || "image/png";
              base64Data = imagePart.inlineData.data;
              console.log(`[Image Gen] ✓ Image data extracted (${base64Data.length} chars, ${mimeType})`);
            } else {
              console.error(`[Image Gen] ✗ No image data in response parts`);
              console.log(`[Image Gen] - Available parts:`, candidate?.content?.parts?.map((p: any) => 
                p.inlineData ? 'inlineData' : p.text ? 'text' : 'unknown'
              ));
              throw new Error("No image data in API response");
            }
          } catch (apiError: any) {
            console.error(`[Image Gen] ✗ API Error:`, apiError);
            console.error(`[Image Gen] - Error message:`, apiError.message);
            console.error(`[Image Gen] - Error stack:`, apiError.stack);
            if (apiError.response) {
              console.error(`[Image Gen] - API Response status:`, apiError.response.status);
              console.error(`[Image Gen] - API Response data:`, JSON.stringify(apiError.response.data, null, 2));
            }
            throw apiError;
          }
        } else {
          // Fallback to Replit's gemini-2.5-flash-image (prompt engineering for quality)
          let qualityInstruction = "";
          if (resolution === "4K") {
            qualityInstruction = " [IMPORTANT: Generate this as an ultra high resolution image with maximum detail, extremely sharp focus, professional-grade clarity, intricate details, photorealistic textures.]";
          } else if (resolution === "2K") {
            qualityInstruction = " [Generate this as a high resolution image with excellent detail, sharp focus, professional quality.]";
          }
          
          const aspectInstruction = aspectRatio !== "1:1" 
            ? ` Generate this image in ${aspectRatio} aspect ratio.` 
            : "";
          
          const fallbackPrompt = enhancedPrompt + qualityInstruction + aspectInstruction;
          
          const contents: any[] = [];
          if (processedReferences.length > 0) {
            const parts: any[] = [];
            // Add all reference images FIRST (without text labels - cleaner structure)
            for (let refIdx = 0; refIdx < processedReferences.length; refIdx++) {
              const ref = processedReferences[refIdx];
              parts.push({
                inlineData: {
                  mimeType: ref.mimeType,
                  data: ref.data
                }
              });
              console.log(`[Image Gen] Added reference image ${refIdx + 1} to parts array (${ref.mimeType}, ${ref.data.length} chars)`);
            }
            // Then add the prompt with instructions
            parts.push({ text: fallbackPrompt });
            contents.push({ role: "user", parts });
            
            // Verify reference images are in the parts array
            const imagePartsCount = parts.filter(p => p.inlineData).length;
            const textPartsCount = parts.filter(p => p.text).length;
            console.log(`[Image Gen] Fallback API Request: ${parts.length} parts (${imagePartsCount} images, ${textPartsCount} text)`);
            if (imagePartsCount !== processedReferences.length) {
              console.error(`[Image Gen] ⚠️  WARNING: Mismatch! Expected ${processedReferences.length} image parts, found ${imagePartsCount}`);
            }
          } else {
            contents.push({ role: "user", parts: [{ text: fallbackPrompt }] });
          }

          // Use Replit AI client if available, otherwise throw error
          if (!replitAIClient) {
            throw new Error("No API client available for image generation");
          }

          const response = await replitAIClient.models.generateContent({
            model: "gemini-2.5-flash-image",
            contents,
            config: {
              responseModalities: [Modality.TEXT, Modality.IMAGE],
              // @ts-ignore - imageConfig for aspect ratio control
              imageConfig: {
                aspectRatio: aspectRatio,
              },
            },
          });

          const candidate = response.candidates?.[0];
          const imagePart = candidate?.content?.parts?.find(
            (part: any) => part.inlineData
          );

          if (imagePart?.inlineData?.data) {
            mimeType = imagePart.inlineData.mimeType || "image/png";
            base64Data = imagePart.inlineData.data;
          }
        }

        if (base64Data) {
          // Get actual dimensions of generated image
          const generatedDims = await getImageDimensions(base64Data);
          if (generatedDims) {
            console.log(`[IMAGE GEN] Generated Image ${i + 1} dimensions: ${generatedDims.width}x${generatedDims.height}px`);
          }
          
          // Upload to object storage
          try {
            const objectPath = await objectStorageService.uploadBase64Image(base64Data, mimeType);
            const thumbnailDataUrl = await generateThumbnail(`data:${mimeType};base64,${base64Data}`);
            images.push({
              url: objectPath,
              thumbnail: thumbnailDataUrl,
              mimeType,
              width: generatedDims?.width,
              height: generatedDims?.height,
            });
          } catch (uploadError) {
            console.error("Failed to upload to object storage, falling back to base64:", uploadError);
            const thumbnailDataUrl = await generateThumbnail(`data:${mimeType};base64,${base64Data}`);
            images.push({
              url: `data:${mimeType};base64,${base64Data}`,
              thumbnail: thumbnailDataUrl,
              mimeType,
              width: generatedDims?.width,
              height: generatedDims?.height,
            });
          }
        }
      }
      
      // Log final dimensions summary
      const dims = images.map(img => img.width && img.height ? `${img.width}x${img.height}` : 'unknown').join(', ');
      console.log(`[IMAGE GEN] ========================================`);
      console.log(`[IMAGE GEN] GENERATION COMPLETE`);
      console.log(`[IMAGE GEN] Model Used: ${modelName}`);
      console.log(`[IMAGE GEN] Resolution Param: ${resolution}`);
      console.log(`[IMAGE GEN] Actual Output Dimensions: ${dims}`);
      console.log(`[IMAGE GEN] Reference Images:`);
      console.log(`[IMAGE GEN]   - Requested: ${requestedRefCount}`);
      console.log(`[IMAGE GEN]   - Processed & Sent to API: ${processedRefCount}`);
      if (processedRefCount > 0) {
        console.log(`[IMAGE GEN]   - ✓ Reference images were included in API request`);
      } else if (requestedRefCount > 0) {
        console.log(`[IMAGE GEN]   - ✗ WARNING: ${requestedRefCount} reference images requested but NONE were sent to API!`);
      }
      console.log(`[IMAGE GEN] ========================================`);

      // Track API call for billing
      if (images.length > 0) {
        await logApiCall({
          service: "gemini-image",
          model: modelName,
          endpoint: "/api/generate/images",
          method: "POST",
          requestData: { prompt, n, aspectRatio, resolution, referenceImagesCount: referenceImages.length },
          responseStatus: 200,
          metadata: {
            resolution,
            imageCount: images.length,
          },
        });
      }

      res.json({ 
        images, 
        refProcessed: processedRefCount,
        refRequested: requestedRefCount,
        warning: refWarning,
        model: modelName,
        resolution: resolution,
        actualDimensions: images[0]?.width && images[0]?.height ? `${images[0].width}x${images[0].height}` : undefined
      });
    } catch (error) {
      console.error("Image generation error:", error);
      
      // Track failed API call
      try {
        const { prompt, n = 1, aspectRatio = "1:1", resolution = "1K" } = req.body || {};
        
        await logApiCall({
          service: "gemini-image",
          model: modelName,
          endpoint: "/api/generate/images",
          method: "POST",
          requestData: { 
            prompt, 
            n, 
            aspectRatio, 
            resolution, 
            error: error instanceof Error ? error.message : String(error)
          },
          responseStatus: 500,
          metadata: {
            resolution: resolution || "1K",
            imageCount: 0,
          },
        });
      } catch (trackingError) {
        console.error("Failed to track API call error:", trackingError);
      }
      
      // Provide more specific error messages
      let errorMessage = "Image generation failed";
      let errorDetails: string | undefined;
      
      if (error instanceof Error) {
        errorMessage = error.message;
        errorDetails = error.stack;
        
        // Check for common API errors
        if (error.message.includes("API key") || error.message.includes("authentication")) {
          errorMessage = "API key is invalid or missing. Please check your API key configuration.";
        } else if (error.message.includes("quota") || error.message.includes("rate limit")) {
          errorMessage = "API quota exceeded or rate limit reached. Please try again later.";
        } else if (error.message.includes("No image data")) {
          errorMessage = "The AI model did not return image data. Please try a different prompt.";
        }
      }
      
      res.status(500).json({ 
        error: errorMessage,
        details: process.env.NODE_ENV === "development" ? errorDetails : undefined
      });
    }
  });

  // Voice Generation API (ElevenLabs)
  app.get("/api/voices", async (req, res) => {
    try {
      const apiKey = process.env.ELEVENLABS_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: "ElevenLabs API key not configured" });
      }

      const result = await getVoices(apiKey);
      
      if (result.error) {
        return res.status(500).json({ error: result.error });
      }

      res.json({ voices: result.voices });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch voices" });
    }
  });

  app.post("/api/generate/voice", async (req, res) => {
    try {
      const apiKey = process.env.ELEVENLABS_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: "ElevenLabs API key not configured" });
      }

      const { text, voiceId } = req.body;
      
      if (!text || !voiceId) {
        return res.status(400).json({ error: "Text and voiceId are required" });
      }

      const result = await textToSpeech(apiKey, { text, voiceId });
      
      if (result.error) {
        return res.status(500).json({ error: result.error });
      }

      res.set({
        "Content-Type": "audio/mpeg",
        "Content-Length": result.audio!.length,
      });
      res.send(result.audio);
    } catch (error) {
      res.status(500).json({ error: "Voice generation failed" });
    }
  });

  // Video Generation API (Google Veo)
  app.post("/api/generate/video", async (req, res) => {
    try {
      const apiKey = process.env.GOOGLE_AI_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: "Google AI API key not configured" });
      }

      const { prompt, aspectRatio = "16:9" } = req.body;
      
      if (!prompt) {
        return res.status(400).json({ error: "Prompt is required" });
      }

      const result = await generateVideo(apiKey, { prompt, aspectRatio });
      
      if (result.error) {
        // Track failed API call
        try {
          await logApiCall({
            service: "veo",
            model: "veo",
            endpoint: "/api/generate/video",
            method: "POST",
            requestData: { prompt, aspectRatio, error: result.error },
            responseStatus: 500,
            metadata: {
              videoDuration: 0,
            },
          });
        } catch (trackingError) {
          console.error("Failed to track API call error:", trackingError);
        }
        return res.status(500).json({ error: result.error });
      }

      // Track API call for billing (video generation is async, estimate 5 seconds default)
      try {
        await logApiCall({
          service: "veo",
          model: "veo",
          endpoint: "/api/generate/video",
          method: "POST",
          requestData: { prompt, aspectRatio },
          responseStatus: 200,
          metadata: {
            videoDuration: 5, // Default estimate, actual duration will be known when video completes
          },
        });
      } catch (trackingError) {
        console.error("Failed to track API call:", trackingError);
      }

      res.json({ video: result.video });
    } catch (error) {
      // Track failed API call
      try {
        const { prompt, aspectRatio = "16:9" } = req.body || {};
        await logApiCall({
          service: "veo",
          model: "veo",
          endpoint: "/api/generate/video",
          method: "POST",
          requestData: { 
            prompt, 
            aspectRatio, 
            error: error instanceof Error ? error.message : String(error)
          },
          responseStatus: 500,
          metadata: {
            videoDuration: 0,
          },
        });
      } catch (trackingError) {
        console.error("Failed to track API call error:", trackingError);
      }
      res.status(500).json({ error: "Video generation failed" });
    }
  });

  app.get("/api/generate/video/:operationName", async (req, res) => {
    try {
      const apiKey = process.env.GOOGLE_AI_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: "Google AI API key not configured" });
      }

      const { operationName } = req.params;
      const result = await checkVideoStatus(apiKey, operationName);
      
      if (result.error) {
        return res.status(500).json({ error: result.error });
      }

      res.json({ video: result.video });
    } catch (error) {
      res.status(500).json({ error: "Failed to check video status" });
    }
  });

  // Social Media Posting API (Blotato)
  app.get("/api/blotato/networks", async (req, res) => {
    try {
      // Check database first, then fall back to environment variable
      const blotatoConfig = await storage.getIntegrationConfig("blotato");
      const apiKey = blotatoConfig?.apiKey || process.env.BLOTATO_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: "Blotato API key not configured" });
      }

      const result = await getBlotatoNetworks(apiKey);
      
      if (result.error) {
        return res.status(500).json({ error: result.error });
      }

      res.json({ networks: result.networks });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch networks" });
    }
  });

  app.post("/api/blotato/post", async (req, res) => {
    try {
      // Check database first, then fall back to environment variable
      const blotatoConfig = await storage.getIntegrationConfig("blotato");
      const apiKey = blotatoConfig?.apiKey || process.env.BLOTATO_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: "Blotato API key not configured" });
      }

      const { content, mediaUrls, scheduledAt, networks } = req.body;
      
      if (!content) {
        return res.status(400).json({ error: "Content is required" });
      }

      const result = await createBlotatoPost(apiKey, { content, mediaUrls, scheduledAt, networks });
      
      if (!result.success) {
        return res.status(500).json({ error: result.error });
      }

      res.json({ postId: result.postId });
    } catch (error) {
      res.status(500).json({ error: "Failed to create post" });
    }
  });

  // Get Blotato accounts
  app.get("/api/blotato/accounts", async (req, res) => {
    try {
      const blotatoConfig = await storage.getIntegrationConfig("blotato");
      const apiKey = blotatoConfig?.apiKey || process.env.BLOTATO_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: "Blotato API key not configured" });
      }

      const result = await getBlotatoAccounts(apiKey);
      
      if (result.error) {
        return res.status(500).json({ error: result.error });
      }

      res.json({ accounts: result.accounts });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch accounts" });
    }
  });

  // Scheduled Posts API
  app.get("/api/scheduled-posts", async (req, res) => {
    try {
      const { startDate, endDate, status } = req.query;
      
      const filters: { startDate?: Date; endDate?: Date; status?: string } = {};
      if (startDate) filters.startDate = new Date(startDate as string);
      if (endDate) filters.endDate = new Date(endDate as string);
      if (status) filters.status = status as string;
      
      const posts = await storage.getScheduledPosts(filters);
      res.json(posts);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch scheduled posts" });
    }
  });

  app.get("/api/scheduled-posts/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const post = await storage.getScheduledPost(id);
      if (!post) {
        return res.status(404).json({ error: "Scheduled post not found" });
      }
      res.json(post);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch scheduled post" });
    }
  });

  app.post("/api/scheduled-posts", async (req, res) => {
    try {
      const blotatoConfig = await storage.getIntegrationConfig("blotato");
      const apiKey = blotatoConfig?.apiKey || process.env.BLOTATO_API_KEY;
      
      const data = insertScheduledPostSchema.parse(req.body);
      
      // If status is not "draft", we need to upload media and create post in Blotato
      let blotatoPostId: string | undefined;
      let blotatoMediaUrl: string | undefined;
      
      if (data.status !== "draft" && apiKey) {
        // Upload media to Blotato
        const uploadResult = await uploadMediaToBlotato(apiKey, data.imageUrl);
        if (!uploadResult.success) {
          return res.status(500).json({ error: `Failed to upload media: ${uploadResult.error}` });
        }
        blotatoMediaUrl = uploadResult.mediaUrl;
        
        // Create post in Blotato
        const scheduledTime = data.scheduledAt.toISOString();
        const postResult = await createBlotatoPost(apiKey, {
          content: data.content || "",
          mediaUrls: [blotatoMediaUrl],
          scheduledAt: data.status === "scheduled" ? scheduledTime : undefined,
          networks: data.networks,
        });
        
        if (!postResult.success) {
          return res.status(500).json({ error: `Failed to create Blotato post: ${postResult.error}` });
        }
        
        blotatoPostId = postResult.postId;
      }
      
      // Store in database
      const post = await storage.createScheduledPost({
        ...data,
        blotatoPostId,
        blotatoMediaUrl,
      });
      
      res.json(post);
    } catch (error: any) {
      if (error.errors) {
        return res.status(400).json({ error: "Invalid scheduled post data", details: error.errors });
      }
      res.status(500).json({ error: "Failed to create scheduled post" });
    }
  });

  app.put("/api/scheduled-posts/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const existingPost = await storage.getScheduledPost(id);
      if (!existingPost) {
        return res.status(404).json({ error: "Scheduled post not found" });
      }
      
      // Don't allow updating if already published
      if (existingPost.status === "published") {
        return res.status(400).json({ error: "Cannot update published post" });
      }
      
      const blotatoConfig = await storage.getIntegrationConfig("blotato");
      const apiKey = blotatoConfig?.apiKey || process.env.BLOTATO_API_KEY;
      
      const updateData: any = {};
      const fieldsToUpdate = ['renderId', 'imageUrl', 'content', 'scheduledAt', 'networks', 'status'] as const;
      
      for (const field of fieldsToUpdate) {
        if (req.body[field] !== undefined) {
          updateData[field] = req.body[field];
        }
      }
      
      // If updating to scheduled/published and we have a Blotato post ID, update it
      if ((updateData.status === "scheduled" || updateData.status === "published") && existingPost.blotatoPostId && apiKey) {
        const postData: any = {};
        if (updateData.content !== undefined) postData.content = updateData.content;
        if (updateData.scheduledAt) {
          postData.scheduledAt = new Date(updateData.scheduledAt).toISOString();
        }
        if (updateData.networks) postData.networks = updateData.networks;
        
        const updateResult = await updateBlotatoPost(apiKey, existingPost.blotatoPostId, postData);
        if (!updateResult.success) {
          return res.status(500).json({ error: `Failed to update Blotato post: ${updateResult.error}` });
        }
      }
      
      // If updating image URL, re-upload to Blotato if post is already scheduled
      if (updateData.imageUrl && updateData.imageUrl !== existingPost.imageUrl && existingPost.blotatoPostId && apiKey) {
        const uploadResult = await uploadMediaToBlotato(apiKey, updateData.imageUrl);
        if (uploadResult.success && uploadResult.mediaUrl) {
          updateData.blotatoMediaUrl = uploadResult.mediaUrl;
        }
      }
      
      const updatedPost = await storage.updateScheduledPost(id, updateData);
      res.json(updatedPost);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to update scheduled post" });
    }
  });

  app.delete("/api/scheduled-posts/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const post = await storage.getScheduledPost(id);
      if (!post) {
        return res.status(404).json({ error: "Scheduled post not found" });
      }
      
      // Delete from Blotato if it exists
      if (post.blotatoPostId && post.status !== "published") {
        const blotatoConfig = await storage.getIntegrationConfig("blotato");
        const apiKey = blotatoConfig?.apiKey || process.env.BLOTATO_API_KEY;
        
        if (apiKey) {
          await deleteBlotatoPost(apiKey, post.blotatoPostId);
        }
      }
      
      await storage.deleteScheduledPost(id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete scheduled post" });
    }
  });

  app.post("/api/scheduled-posts/:id/publish-now", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const post = await storage.getScheduledPost(id);
      if (!post) {
        return res.status(404).json({ error: "Scheduled post not found" });
      }
      
      const blotatoConfig = await storage.getIntegrationConfig("blotato");
      const apiKey = blotatoConfig?.apiKey || process.env.BLOTATO_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: "Blotato API key not configured" });
      }
      
      // If post doesn't exist in Blotato yet, create it now
      if (!post.blotatoPostId) {
        const uploadResult = await uploadMediaToBlotato(apiKey, post.imageUrl);
        if (!uploadResult.success || !uploadResult.mediaUrl) {
          return res.status(500).json({ error: `Failed to upload media: ${uploadResult.error}` });
        }
        
        const postResult = await createBlotatoPost(apiKey, {
          content: post.content || "",
          mediaUrls: [uploadResult.mediaUrl],
          networks: post.networks,
        });
        
        if (!postResult.success || !postResult.postId) {
          return res.status(500).json({ error: `Failed to create Blotato post: ${postResult.error}` });
        }
        
        await storage.updateScheduledPost(id, {
          blotatoPostId: postResult.postId,
          blotatoMediaUrl: uploadResult.mediaUrl,
          status: "published",
        });
      } else {
        // Update existing post to publish now (remove scheduledAt)
        const updateResult = await updateBlotatoPost(apiKey, post.blotatoPostId, {
          content: post.content || "",
          scheduledAt: undefined, // Remove schedule to publish immediately
        });
        
        if (!updateResult.success) {
          return res.status(500).json({ error: `Failed to update Blotato post: ${updateResult.error}` });
        }
        
        await storage.updateScheduledPost(id, { status: "published" });
      }
      
      const updatedPost = await storage.getScheduledPost(id);
      res.json(updatedPost);
    } catch (error) {
      res.status(500).json({ error: "Failed to publish post" });
    }
  });

  // Register object storage routes for file uploads
  registerObjectStorageRoutes(app);

  // Extended upload endpoint that also creates an asset
  app.post("/api/uploads/with-asset", async (req, res) => {
    try {
      const { name, size, contentType, tags = [], source = "upload" } = req.body;

      if (!name) {
        return res.status(400).json({ error: "Missing required field: name" });
      }

      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);

      res.json({
        uploadURL,
        objectPath,
        metadata: { name, size, contentType, tags, source },
      });
    } catch (error) {
      console.error("Error generating upload URL:", error);
      res.status(500).json({ error: "Failed to generate upload URL" });
    }
  });

  // Finalize upload - create asset after file is uploaded
  app.post("/api/uploads/finalize", async (req, res) => {
    try {
      const { objectPath, name, contentType, tags = [], size, category = "company" } = req.body;

      if (!objectPath || !name) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      // Determine type from content type
      let type = "image";
      if (contentType?.startsWith("video/")) {
        type = "video";
      } else if (contentType?.startsWith("audio/")) {
        type = "audio";
      }

      // Create asset in database
      const asset = await storage.createAsset({
        title: name.replace(/\.[^/.]+$/, ""), // Remove extension for title
        type,
        url: objectPath,
        tags,
        category,
        size: size ? String(size) : null,
      });

      res.status(201).json(asset);
    } catch (error) {
      console.error("Error finalizing upload:", error);
      res.status(500).json({ error: "Failed to create asset" });
    }
  });

  // Migration endpoint to generate thumbnails for existing assets
  app.post("/api/admin/migrate-assets", async (req, res) => {
    try {
      const batchSize = req.body.batchSize || 5;
      const assetsToMigrate = await storage.getAssetsNeedingMigration(batchSize);
      
      if (assetsToMigrate.length === 0) {
        return res.json({ migrated: 0, remaining: 0, message: "All assets already migrated" });
      }

      let migrated = 0;
      const errors: string[] = [];

      for (const asset of assetsToMigrate) {
        try {
          // Generate thumbnail from base64 URL
          const thumbnailDataUrl = await generateThumbnail(asset.url);
          
          // Optionally upload to object storage
          let newUrl = asset.url;
          if (asset.url.startsWith('data:')) {
            const matches = asset.url.match(/^data:([^;]+);base64,(.+)$/);
            if (matches) {
              try {
                const objectPath = await objectStorageService.uploadBase64Image(matches[2], matches[1]);
                newUrl = objectPath;
              } catch (uploadErr) {
                console.log(`Could not upload asset ${asset.id} to object storage, keeping data URL`);
              }
            }
          }

          // Update asset with thumbnail and optionally new URL
          await storage.updateAsset(asset.id, {
            thumbnail: thumbnailDataUrl || undefined,
            url: newUrl,
          });
          migrated++;
        } catch (err) {
          console.error(`Failed to migrate asset ${asset.id}:`, err);
          errors.push(`Asset ${asset.id}: ${err}`);
        }
      }

      // Check remaining
      const remaining = await storage.getAssetsNeedingMigration(1);
      
      res.json({ 
        migrated, 
        remaining: remaining.length > 0 ? "more" : 0,
        errors: errors.length > 0 ? errors : undefined,
        message: `Migrated ${migrated} assets` 
      });
    } catch (error) {
      console.error("Migration error:", error);
      res.status(500).json({ error: "Migration failed" });
    }
  });

  // Creative Prompts API
  app.get("/api/creative-prompts", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const prompts = await storage.getCreativePrompts(limit);
      res.json(prompts);
    } catch (error) {
      console.error("Error fetching creative prompts:", error);
      res.status(500).json({ error: "Failed to fetch creative prompts" });
    }
  });

  app.get("/api/creative-prompts/fresh", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 5;
      const prompts = await storage.getUnusedCreativePrompts(limit);
      res.json(prompts);
    } catch (error) {
      console.error("Error fetching fresh creative prompts:", error);
      res.status(500).json({ error: "Failed to fetch fresh creative prompts" });
    }
  });

  app.post("/api/creative-prompts/generate", async (req, res) => {
    try {
      const { category = "energize", count = 5 } = req.body;
      
      const adaptaphoriaFlavors = {
        energize: ["Dragon Fruit Energize", "Blackberry Cola Energize"],
        unwind: ["White Peach Unwind", "Chill Berry Unwind"],
      };
      
      const categories: Record<string, string> = {
        energize: "high-energy, vibrant, dynamic scenes featuring Energize line cans (Dragon Fruit Energize with bold magenta/pink tones, Blackberry Cola Energize with deep purple/black tones)",
        unwind: "calm, relaxing, serene scenes featuring Unwind line cans (White Peach Unwind with soft peach/cream tones, Chill Berry Unwind with cool blue/purple berry tones)",
        lifestyle: "lifestyle and social moments featuring Adaptaphoria cans in real-world settings like beach parties, gaming sessions, workout scenes, or cozy evenings",
        product: "professional product photography showcasing Adaptaphoria cans with dramatic lighting, condensation, and premium beverage aesthetics",
        fantasy: "fantastical and surreal scenes where Adaptaphoria cans are the hero element in magical or dreamlike environments",
        seasonal: "seasonal and holiday-themed scenes featuring Adaptaphoria cans for summer vibes, winter chill, spring freshness, or autumn warmth",
        artistic: "artistic and abstract compositions with Adaptaphoria cans as the central focus using bold colors, splashes, and creative photography techniques",
        social: "social media ready shots of Adaptaphoria cans perfect for Instagram, TikTok, or influencer content"
      };
      
      const categoryDesc = categories[category] || categories.energize;
      const allFlavors = [...adaptaphoriaFlavors.energize, ...adaptaphoriaFlavors.unwind].join(", ");
      
      const systemPrompt = `You are the creative director for Adaptaphoria.com, a premium canned beverage brand. Generate ${count} diverse, inspiring image prompts for AI image generation.

BRAND CONTEXT:
- Adaptaphoria makes premium canned drinks in two lines:
  - ENERGIZE line: Dragon Fruit Energize (vibrant magenta/pink), Blackberry Cola Energize (deep purple/black)
  - UNWIND line: White Peach Unwind (soft peach/cream), Chill Berry Unwind (cool blue/berry)
- Every prompt MUST feature one or more Adaptaphoria cans as a central element
- The cans should be sleek, modern, with condensation droplets for freshness

STYLE FOCUS: ${categoryDesc}

REQUIREMENTS:
- Each prompt must explicitly mention "Adaptaphoria can" or "Adaptaphoria cans"
- Include specific flavor names when relevant
- Describe the can's appearance, positioning, and how it interacts with the scene
- Include lighting, mood, color palette, and composition details
- Prompts should be 50-150 words and ready for AI image generation

Return ONLY a JSON array of objects with "prompt" and "theme" fields. Example: [{"prompt": "A sleek Adaptaphoria Dragon Fruit Energize can...", "theme": "Summer Energy"}]`;
      
      const response = await textAi.models.generateContent({
        model: "gemini-2.5-flash",
        contents: systemPrompt,
      });
      
      const text = response.text || "";
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      
      if (!jsonMatch) {
        throw new Error("Failed to parse AI response");
      }
      
      const generatedPrompts = JSON.parse(jsonMatch[0]) as Array<{ prompt: string; theme: string }>;
      
      const savedPrompts = [];
      for (const p of generatedPrompts) {
        const saved = await storage.createCreativePrompt({
          prompt: p.prompt,
          category,
          theme: p.theme,
          used: false,
        });
        savedPrompts.push(saved);
      }
      
      // Track API call for billing
      // Estimate tokens: ~4 chars per token for input, ~3 chars per token for output
      const estimatedInputTokens = Math.ceil(systemPrompt.length / 4);
      const estimatedOutputTokens = Math.ceil(text.length / 3);
      try {
        await logApiCall({
          service: "gemini-text",
          model: "gemini-2.5-flash",
          endpoint: "/api/creative-prompts/generate",
          method: "POST",
          requestData: { category, count },
          responseStatus: 200,
          tokensUsed: {
            input: estimatedInputTokens,
            output: estimatedOutputTokens,
          },
        });
      } catch (trackingError) {
        console.error("Failed to track API call:", trackingError);
      }
      
      res.json(savedPrompts);
    } catch (error) {
      console.error("Error generating creative prompts:", error);
      
      // Track failed API call
      try {
        const { category = "energize", count = 5 } = req.body || {};
        const systemPrompt = `You are the creative director...`; // Estimate based on typical prompt
        const estimatedInputTokens = Math.ceil(systemPrompt.length / 4);
        
        await logApiCall({
          service: "gemini-text",
          model: "gemini-2.5-flash",
          endpoint: "/api/creative-prompts/generate",
          method: "POST",
          requestData: { 
            category, 
            count,
            error: error instanceof Error ? error.message : String(error)
          },
          responseStatus: 500,
          tokensUsed: {
            input: estimatedInputTokens,
            output: 0,
          },
        });
      } catch (trackingError) {
        console.error("Failed to track API call error:", trackingError);
      }
      
      res.status(500).json({ error: "Failed to generate creative prompts" });
    }
  });

  app.post("/api/creative-prompts/:id/use", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const prompt = await storage.markCreativePromptUsed(id);
      res.json(prompt);
    } catch (error) {
      console.error("Error marking prompt as used:", error);
      res.status(500).json({ error: "Failed to mark prompt as used" });
    }
  });

  app.delete("/api/creative-prompts/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteCreativePrompt(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting creative prompt:", error);
      res.status(500).json({ error: "Failed to delete creative prompt" });
    }
  });

  return httpServer;
}
