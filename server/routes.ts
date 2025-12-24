import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertAssetSchema, insertProjectSchema, insertIntegrationConfigSchema, insertRenderSchema, insertFeedbackSchema, insertPromptTemplateSchema, insertCreativePromptSchema } from "@shared/schema";
import { ai, generateImage, generateImageWithResolution, is4KModelAvailable, directGoogleAI } from "./replit_integrations/image";
import { Modality, GoogleGenAI } from "@google/genai";
import { textToSpeech, getVoices, testElevenLabsConnection } from "./services/elevenlabs";
import { createBlotatoPost, getBlotatoNetworks, testBlotatoConnection } from "./services/blotato";
import { generateVideo, checkVideoStatus, testVeoConnection } from "./services/veo";
import { registerObjectStorageRoutes, ObjectStorageService } from "./replit_integrations/object_storage";
import { generateThumbnail, generatePreview, getImageDimensions } from "./utils/thumbnail";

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
      const optimizedRenders = renders.map(render => ({
        ...render,
        outputImages: render.outputImages.map(img => 
          img.startsWith('data:') ? '[base64-stripped]' : img
        ),
        referenceImages: [] // Strip reference images entirely for listing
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
          } catch {
            connected = false;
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

  // Create object storage service instance for file uploads
  const objectStorageService = new ObjectStorageService();

  // Image Generation API - Gemini 3 Pro Image (Nano Banana Pro) with true 4K resolution
  
  app.post("/api/generate/images", async (req, res) => {
    try {
      const { prompt, n = 1, referenceImages = [], aspectRatio = "1:1", resolution = "1K" } = req.body;
      
      if (!prompt) {
        return res.status(400).json({ error: "Prompt is required" });
      }

      const images: { url: string; thumbnail?: string | null; base64?: string; mimeType?: string; width?: number; height?: number }[] = [];
      const generateCount = Math.min(n, 4);
      
      // Determine which model to use
      const use4KModel = is4KModelAvailable();
      const modelName = use4KModel ? "gemini-3-pro-image-preview" : "gemini-2.5-flash-image";
      
      console.log(`[IMAGE GEN] ========================================`);
      console.log(`[IMAGE GEN] Model: ${modelName}`);
      console.log(`[IMAGE GEN] 4K Available: ${use4KModel}`);
      console.log(`[IMAGE GEN] Requested Resolution: ${resolution}`);
      console.log(`[IMAGE GEN] Aspect Ratio: ${aspectRatio}`);
      console.log(`[IMAGE GEN] Reference Images: ${referenceImages.length}`);
      console.log(`[IMAGE GEN] ========================================`);

      // Pre-process reference images to convert any URLs to base64
      const processedReferences: { mimeType: string; data: string }[] = [];
      for (const refImage of referenceImages.slice(0, 10)) {
        if (refImage.startsWith('data:')) {
          const matches = refImage.match(/^data:([^;]+);base64,(.+)$/);
          if (matches) {
            processedReferences.push({
              mimeType: matches[1],
              data: matches[2]
            });
          }
        } else if (refImage.startsWith('/objects/')) {
          try {
            const result = await objectStorageService.getObjectAsBase64(refImage);
            if (result) {
              processedReferences.push({
                mimeType: result.mimeType,
                data: result.base64
              });
            }
          } catch (err) {
            console.error(`Failed to fetch reference image ${refImage}:`, err);
          }
        }
      }

      const requestedRefCount = referenceImages.length;
      const processedRefCount = processedReferences.length;
      
      // Detect invalid reference URLs (like [base64-stripped] placeholders)
      const invalidRefs = referenceImages.filter((url: string) => 
        !url.startsWith('data:') && !url.startsWith('/objects/')
      );
      if (invalidRefs.length > 0) {
        console.warn(`[Image Gen] WARNING: ${invalidRefs.length} invalid reference URL(s) detected:`, 
          invalidRefs.map((url: string) => url.substring(0, 50)));
      }
      
      const refWarning = requestedRefCount > 0 && processedRefCount < requestedRefCount 
        ? `${requestedRefCount - processedRefCount} of ${requestedRefCount} reference images could not be processed.`
        : null;
      
      console.log(`[Image Gen] Request received with ${requestedRefCount} reference images`);
      if (requestedRefCount > 0) {
        console.log(`[Image Gen] Reference URLs (first 100 chars each):`, referenceImages.map((url: string) => url.substring(0, 100)));
      }
      console.log(`[Image Gen] Processing ${generateCount} images with ${processedRefCount}/${requestedRefCount} processed references`);
      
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
        
        // STRONG mandatory instruction at START of prompt - this is critical for style transfer
        const referenceInstruction = `[CRITICAL STYLE TRANSFER INSTRUCTION: I am providing ${processedReferences.length} reference image(s) (${refLabels}). You MUST:
1. COPY the exact visual style, art direction, lighting, and color palette from these reference images
2. REPLICATE the composition, framing, and aesthetic of the references
3. MATCH any product designs, logos, text styles, or branding shown in the references
4. MAINTAIN consistency with the reference images - the output should look like it belongs in the same series
5. The following text description should be rendered IN THE STYLE OF the reference images:]

${prompt}

[REMINDER: The generated image MUST visually match the style and aesthetic of the provided reference images. Do NOT ignore the references.]`;
        
        enhancedPrompt = referenceInstruction;
        console.log(`[Image Gen] Using STRONG style transfer prompt with ${processedReferences.length} references`);
      } else {
        enhancedPrompt = prompt;
      }

      for (let i = 0; i < generateCount; i++) {
        let base64Data: string | null = null;
        let mimeType = "image/png";

        if (use4KModel && directGoogleAI) {
          // Use Gemini 3 Pro Image with true resolution parameter
          const contents: any[] = [];
          const parts: any[] = [];
          
          // Add each reference image with an explicit label to help the model understand
          for (let refIdx = 0; refIdx < processedReferences.length; refIdx++) {
            const ref = processedReferences[refIdx];
            // Add text label before each image
            parts.push({ text: `[Reference Image ${refIdx + 1} - COPY THIS STYLE]:` });
            parts.push({
              inlineData: {
                mimeType: ref.mimeType,
                data: ref.data
              }
            });
          }
          parts.push({ text: enhancedPrompt });
          contents.push({ role: "user", parts });

          const response = await directGoogleAI.models.generateContent({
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

          const candidate = response.candidates?.[0];
          const imagePart = candidate?.content?.parts?.find(
            (part: any) => part.inlineData
          );

          if (imagePart?.inlineData?.data) {
            mimeType = imagePart.inlineData.mimeType || "image/png";
            base64Data = imagePart.inlineData.data;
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
            // Add each reference image with an explicit label to help the model understand
            for (let refIdx = 0; refIdx < processedReferences.length; refIdx++) {
              const ref = processedReferences[refIdx];
              // Add text label before each image
              parts.push({ text: `[Reference Image ${refIdx + 1} - COPY THIS STYLE]:` });
              parts.push({
                inlineData: {
                  mimeType: ref.mimeType,
                  data: ref.data
                }
              });
            }
            parts.push({ text: fallbackPrompt });
            contents.push({ role: "user", parts });
          } else {
            contents.push({ role: "user", parts: [{ text: fallbackPrompt }] });
          }

          const response = await ai.models.generateContent({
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
      console.log(`[IMAGE GEN] ========================================`);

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
      
      res.json(savedPrompts);
    } catch (error) {
      console.error("Error generating creative prompts:", error);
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
