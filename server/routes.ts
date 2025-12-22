import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertAssetSchema, insertProjectSchema, insertIntegrationConfigSchema } from "@shared/schema";
import { generateImagesWithGemini, testGeminiImageConnection } from "./services/gemini-image";
import { textToSpeech, getVoices, testElevenLabsConnection } from "./services/elevenlabs";
import { createBlotatoPost, getBlotatoNetworks, testBlotatoConnection } from "./services/blotato";
import { generateVideo, checkVideoStatus, testVeoConnection } from "./services/veo";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Assets API
  app.get("/api/assets", async (req, res) => {
    try {
      const assets = await storage.getAssets();
      res.json(assets);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch assets" });
    }
  });
  
  app.post("/api/assets", async (req, res) => {
    try {
      const data = insertAssetSchema.parse(req.body);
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

  // Test integration connection
  app.post("/api/integrations/:integrationId/test", async (req, res) => {
    try {
      const { integrationId } = req.params;
      let connected = false;
      
      switch (integrationId) {
        case "gemini":
        case "openai":
          const geminiKey = process.env.GOOGLE_AI_API_KEY;
          if (geminiKey) {
            connected = await testGeminiImageConnection(geminiKey);
          }
          break;
        case "elevenlabs":
          const elevenLabsKey = process.env.ELEVENLABS_API_KEY;
          if (elevenLabsKey) {
            connected = await testElevenLabsConnection(elevenLabsKey);
          }
          break;
        case "blotato":
          const blotatoKey = process.env.BLOTATO_API_KEY;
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

  // Image Generation API (Gemini Nano Banana)
  app.post("/api/generate/images", async (req, res) => {
    try {
      const apiKey = process.env.GOOGLE_AI_API_KEY;
      if (!apiKey) {
        return res.status(400).json({ error: "Google AI API key not configured" });
      }

      const { prompt, n = 1, referenceImages = [] } = req.body;
      
      if (!prompt) {
        return res.status(400).json({ error: "Prompt is required" });
      }

      const result = await generateImagesWithGemini(apiKey, { 
        prompt, 
        n: Math.min(n, 4),
        referenceImages: referenceImages.slice(0, 10)
      });
      
      if (result.error) {
        return res.status(500).json({ error: result.error });
      }

      res.json({ images: result.images });
    } catch (error) {
      res.status(500).json({ error: "Image generation failed" });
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
        return res.status(500).json({ error: result.error });
      }

      res.json({ video: result.video });
    } catch (error) {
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
      const apiKey = process.env.BLOTATO_API_KEY;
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
      const apiKey = process.env.BLOTATO_API_KEY;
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

  return httpServer;
}
