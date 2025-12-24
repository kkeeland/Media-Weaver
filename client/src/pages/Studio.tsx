import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useState, useRef, useEffect } from "react";
import { 
  Wand2, 
  Play, 
  SkipBack, 
  SkipForward, 
  Download, 
  Share2,
  Loader2,
  Trash2,
  Plus,
  Info,
  Upload,
  Database,
  Search,
  Check,
  History,
  RotateCcw,
  Clock,
  ChevronUp,
  ChevronDown,
  X
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { generateImages, createAsset, createRender, getAssets, getRenders, getPromptTemplates, createPromptTemplate, deletePromptTemplate } from "@/lib/api";
import { useLocation, useSearch } from "wouter";
import { useIsMobile } from "@/hooks/use-mobile";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import type { Render, PromptTemplate } from "@shared/schema";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save, FileText } from "lucide-react";
import { Maximize2 } from "lucide-react";

interface ReferenceImage {
  id: string;
  url: string;
  name: string;
}

const ASSET_CATEGORIES = ["render", "company", "product"] as const;

export default function Studio() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchString = useSearch();
  const isMobile = useIsMobile();
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [lastGenInfo, setLastGenInfo] = useState<{ model: string; resolution: string; actualDimensions?: string } | null>(null);
  const [prompt, setPrompt] = useState(() => {
    const params = new URLSearchParams(searchString);
    return params.get("prompt") || "";
  });
  const [aspectRatio, setAspectRatio] = useState(() => {
    const params = new URLSearchParams(searchString);
    return params.get("aspectRatio") || "1:1";
  });
  const [variationCount, setVariationCount] = useState(() => {
    const params = new URLSearchParams(searchString);
    return parseInt(params.get("variations") || "1");
  });
  const [resolution, setResolution] = useState(() => {
    const params = new URLSearchParams(searchString);
    return params.get("resolution") || "1K";
  });
  const [refImages, setRefImages] = useState<ReferenceImage[]>(() => {
    const params = new URLSearchParams(searchString);
    const refs = params.get("refs");
    if (refs) {
      try {
        const urls = JSON.parse(refs) as string[];
        return urls.map((url, i) => ({
          id: `ref-${i}`,
          url,
          name: `Reference ${i + 1}`
        }));
      } catch {
        return [];
      }
    }
    return [];
  });
  const [isUploading, setIsUploading] = useState(false);
  const [showAssetPicker, setShowAssetPicker] = useState(false);
  const [assetSearch, setAssetSearch] = useState("");
  const [selectedAssetIds, setSelectedAssetIds] = useState<Set<number>>(new Set());
  const [assetCategory, setAssetCategory] = useState<"render" | "company" | "product">("render");
  const [showSaveTemplateDialog, setShowSaveTemplateDialog] = useState(false);
  const [isPromptDialogOpen, setIsPromptDialogOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

  const { data: assets = [], isLoading: isLoadingAssets, isFetching: isFetchingAssets } = useQuery({
    queryKey: ["/api/assets"],
    queryFn: getAssets,
    staleTime: 30000,
  });

  const { data: renders = [] } = useQuery({
    queryKey: ["/api/renders"],
    queryFn: getRenders,
  });

  const { data: templates = [], refetch: refetchTemplates } = useQuery({
    queryKey: ["/api/prompt-templates"],
    queryFn: getPromptTemplates,
  });

  const imageAssets = assets.filter(a => a.type === "image");
  const categoryAssets = imageAssets.filter(a => (a.category || "company") === assetCategory);
  const filteredAssets = assetSearch 
    ? categoryAssets.filter(a => 
        a.title.toLowerCase().includes(assetSearch.toLowerCase()) ||
        a.tags.some(t => t.toLowerCase().includes(assetSearch.toLowerCase()))
      )
    : categoryAssets;

  const handleAddFromAssets = async () => {
    const selected = categoryAssets.filter(a => selectedAssetIds.has(a.id));
    const newRefs: { id: string; url: string; name: string }[] = [];
    let failedCount = 0;
    
    for (const asset of selected) {
      let url = asset.url || '';
      
      // If URL is stripped or invalid, fetch full asset data
      if (url.includes('[base64-stripped]') || !url || (!url.startsWith('/objects/') && !url.startsWith('data:') && !url.startsWith('http'))) {
        try {
          console.log(`[Studio] Fetching full asset data for asset ${asset.id} (URL was: ${url.substring(0, 50)})`);
          const fullAsset = await fetch(`/api/assets/${asset.id}`).then(r => r.json());
          if (fullAsset.url && (fullAsset.url.startsWith('/objects/') || fullAsset.url.startsWith('data:') || fullAsset.url.startsWith('http'))) {
            url = fullAsset.url;
            console.log(`[Studio] ✓ Got valid URL for asset ${asset.id}: ${url.substring(0, 50)}...`);
          } else {
            console.warn(`[Studio] ✗ Asset ${asset.id} has no valid URL even after fetching full data:`, fullAsset.url?.substring(0, 50));
            failedCount++;
            continue;
          }
        } catch (err) {
          console.error(`[Studio] ✗ Failed to fetch full asset ${asset.id}:`, err);
          failedCount++;
          continue;
        }
      }
      
      // Validate final URL before adding
      if (url.startsWith('/objects/') || url.startsWith('data:') || url.startsWith('http')) {
        newRefs.push({
          id: `asset-${asset.id}`,
          url: url,
          name: asset.title
        });
        console.log(`[Studio] ✓ Added asset ${asset.id} as reference with URL: ${url.substring(0, 50)}...`);
      } else {
        console.warn(`[Studio] ✗ Skipping asset ${asset.id} with invalid URL format: "${url.substring(0, 80)}"`);
        failedCount++;
      }
    }
    
    if (failedCount > 0) {
      toast({
        title: "Some assets unavailable",
        description: `${failedCount} asset(s) couldn't be added as references (missing source data).`,
        variant: "default"
      });
    }
    
    setRefImages(prev => [...prev, ...newRefs].slice(0, 10));
    setShowAssetPicker(false);
    setSelectedAssetIds(new Set());
    setAssetSearch("");
  };

  const toggleAssetSelection = (id: number) => {
    setSelectedAssetIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (refImages.length + next.size < 10) {
        next.add(id);
      }
      return next;
    });
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData("text/plain", `[[reference ${id}]]`);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    
    for (const file of Array.from(files)) {
      if (refImages.length >= 10) {
        toast({
          title: "Maximum reached",
          description: "You can only add up to 10 reference images.",
          variant: "destructive"
        });
        break;
      }

      try {
        const reader = new FileReader();
        reader.onload = async (event) => {
          const dataUrl = event.target?.result as string;
          const newId = `ref-${Date.now()}-${Math.random().toString(36).substring(7)}`;
          
          setRefImages(prev => [...prev, {
            id: newId,
            url: dataUrl,
            name: file.name
          }]);

          try {
            await createAsset({
              title: file.name.replace(/\.[^/.]+$/, ""),
              type: "image",
              url: dataUrl,
              tags: ["reference"],
              category: "company",
              size: `${Math.round(file.size / 1024)}KB`
            });
            queryClient.invalidateQueries({ queryKey: ["/api/assets"] });
          } catch (err) {
            console.error("Failed to save to asset database:", err);
          }
        };
        reader.readAsDataURL(file);
      } catch (err) {
        toast({
          title: "Upload failed",
          description: `Failed to upload ${file.name}`,
          variant: "destructive"
        });
      }
    }

    setIsUploading(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveRef = (id: string) => {
    setRefImages(prev => prev.filter(img => img.id !== id));
  };

  const handleGenerate = async () => {
    if (!prompt) {
      toast({
        title: "Prompt missing",
        description: "Please enter a description for your generation.",
        variant: "destructive"
      });
      return;
    }

    setIsGenerating(true);
    
    try {
      // Filter and validate reference images before sending
      const validRefImages = refImages
        .map(img => img.url)
        .filter(url => {
          // Accept data: URLs, /objects/ paths, or HTTP/HTTPS URLs
          const isValid = url.startsWith('data:') || url.startsWith('/objects/') || url.startsWith('http://') || url.startsWith('https://');
          if (!isValid) {
            console.warn(`[Studio] Skipping invalid reference image URL: ${url.substring(0, 100)}`);
          }
          return isValid;
        });
      
      console.log(`[Studio] Generating ${variationCount} variation(s) with ${validRefImages.length}/${refImages.length} valid reference images`);
      console.log(`[Studio] Reference image URLs (first 100 chars each):`, validRefImages.map(url => url.substring(0, 100)));
      
      // Generate variations sequentially, one at a time
      const allImages: string[] = [];
      const allThumbnails: (string | null)[] = [];
      
      for (let i = 0; i < variationCount; i++) {
        console.log(`[Studio] Generating variation ${i + 1}/${variationCount}...`);
        
        const result = await generateImages({
          prompt,
          n: 1, // Always generate 1 at a time
          referenceImages: validRefImages,
          aspectRatio,
          resolution
        });
        
        if (result.error) {
          toast({
            title: `Generation ${i + 1} failed`,
            description: result.details ? `${result.error}\n\n${result.details}` : result.error,
            variant: "destructive",
            duration: 10000
          });
          // Continue with next variation even if one fails
          continue;
        }

        if (result.images && result.images.length > 0) {
          const newImageUrl = result.images[0].url;
          const newThumbnail = result.images[0].thumbnail || null;
          
          allImages.push(newImageUrl);
          allThumbnails.push(newThumbnail);
          
          // Save as asset immediately
          try {
            await createAsset({
              title: `Generated ${i + 1}/${variationCount} - ${new Date().toLocaleString()}`,
              type: "image",
              url: newImageUrl,
              thumbnail: newThumbnail,
              tags: ["generated", "nano-banana"],
              category: "render",
              size: null
            });
          } catch (err) {
            console.error(`Failed to save generated image ${i + 1}:`, err);
          }
          
          // Update UI immediately as each image completes
          setGeneratedImages([...allImages]);
          setSelectedImage(newImageUrl);
          setMobilePreviewOpen(true);
          
          console.log(`[Studio] ✓ Variation ${i + 1}/${variationCount} completed`);
          
          // Store model/resolution info for display (use from last result)
          if (result.model && result.resolution) {
            setLastGenInfo({ 
              model: result.model, 
              resolution: result.resolution,
              actualDimensions: result.actualDimensions 
            });
          }
        }
      }
      
      if (allImages.length === 0) {
        toast({
          title: "Generation failed",
          description: "No images were generated successfully.",
          variant: "destructive"
        });
        setIsGenerating(false);
        return;
      }

      if (allImages.length > 0) {
        // Final update with all images
        setGeneratedImages(allImages);
        setSelectedImage(allImages[0]);
        setMobilePreviewOpen(true);
        
        // Invalidate assets query to refresh the list
        queryClient.invalidateQueries({ queryKey: ["/api/assets"] });

        // Save render to history with all generated images
        try {
          // Save reference images that were actually used in generation
          const referenceImagesToSave = validRefImages.length > 0 ? validRefImages : [];
          console.log(`[Studio] Saving render with ${referenceImagesToSave.length} reference images and ${allImages.length} output images`);
          
          // Get model info from a test call (they should all be the same)
          let modelInfo = { model: "Nano Pro v2", resolution: resolution };
          try {
            const testResult = await generateImages({
              prompt,
              n: 1,
              referenceImages: validRefImages,
              aspectRatio,
              resolution
            });
            if (testResult.model && testResult.resolution) {
              modelInfo = { model: testResult.model, resolution: testResult.resolution };
            }
          } catch (err) {
            console.warn("Could not fetch model info for render save:", err);
          }
          
          await createRender({
            prompt,
            aspectRatio,
            model: modelInfo.model,
            referenceImages: referenceImagesToSave,
            outputImages: allImages,
            thumbnail: allThumbnails[0] || null,
            settings: { variationCount, resolution: modelInfo.resolution, actualModel: modelInfo.model }
          });
          queryClient.invalidateQueries({ queryKey: ["/api/renders"] });
          console.log(`[Studio] ✓ Render saved successfully with ${referenceImagesToSave.length} reference images and ${allImages.length} output images`);
        } catch (err) {
          console.error("Failed to save render to history:", err);
        }
        
        // Show completion message
        if (allImages.length === variationCount) {
          toast({
            title: "Generation complete",
            description: `Successfully generated ${allImages.length} variation(s)`,
            variant: "default"
          });
        } else if (allImages.length > 0) {
          toast({
            title: "Generation partially complete",
            description: `Generated ${allImages.length} of ${variationCount} variation(s)`,
            variant: "default"
          });
        } else {
          const refInfo = (result.refProcessed ?? 0) > 0 ? ` using ${result.refProcessed} reference image(s)` : '';
          toast({
            title: "Generation Complete",
            description: `Nano Banana AI created ${result.images.length} image(s)${refInfo}.`,
          });
        }
      }
    } catch (error) {
      toast({
        title: "Generation failed",
        description: "An error occurred during generation.",
        variant: "destructive"
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLoadRender = async (render: Render) => {
    try {
      // Fetch full render data including reference images (list endpoint strips them)
      const { getRender } = await import("@/lib/api");
      const fullRender = await getRender(render.id);
      
      console.log(`[Studio] Loading render ${render.id}:`, {
        refImagesInRender: fullRender.referenceImages?.length || 0,
        refImageUrls: fullRender.referenceImages?.map((url: string) => url.substring(0, 50))
      });
      
      setPrompt(fullRender.prompt);
      setAspectRatio(fullRender.aspectRatio);
      setGeneratedImages(fullRender.outputImages);
      setSelectedImage(fullRender.outputImages[0] || null);
      setMobilePreviewOpen(true);
      
      if (fullRender.referenceImages?.length > 0) {
        // Filter out invalid URLs (like [base64-stripped] placeholders)
        // Also accept HTTP URLs as they can be fetched by the server
        const validUrls = fullRender.referenceImages.filter((url: string) => 
          url && (url.startsWith('/objects/') || url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://'))
        );
        const invalidCount = fullRender.referenceImages.length - validUrls.length;
        
        if (invalidCount > 0) {
          console.warn(`[Studio] Skipping ${invalidCount} invalid reference URLs from loaded render`);
        }
        
        const newRefImages = validUrls.map((url: string, i: number) => ({
          id: `loaded-${i}`,
          url,
          name: `Reference ${i + 1}`
        }));
        console.log(`[Studio] Loaded ${newRefImages.length}/${fullRender.referenceImages.length} valid reference images from render`);
        console.log(`[Studio] Reference URLs (first 100 chars):`, newRefImages.map((img: any) => img.url.substring(0, 100)));
        setRefImages(newRefImages);
        
        if (invalidCount > 0 && validUrls.length === 0) {
          toast({
            title: "Reference images unavailable",
            description: "The original reference images for this render are no longer available.",
            variant: "default"
          });
        }
      } else {
        console.log(`[Studio] No reference images in loaded render`);
        setRefImages([]);
      }
      
      const settings = fullRender.settings as { variationCount?: number; resolution?: string } | null;
      if (settings) {
        if (settings.variationCount) setVariationCount(settings.variationCount);
        if (settings.resolution) setResolution(settings.resolution);
      }
      
      toast({
        title: "Render loaded",
        description: "Settings restored. Make changes and regenerate!",
      });
    } catch (error) {
      toast({
        title: "Failed to load render",
        description: "Could not load render data. Please try again.",
        variant: "destructive"
      });
    }
  };

  const handleSaveTemplate = async () => {
    if (!templateName.trim() || !prompt.trim()) {
      toast({
        title: "Missing information",
        description: "Please enter a template name and prompt.",
        variant: "destructive"
      });
      return;
    }

    try {
      await createPromptTemplate({
        name: templateName.trim(),
        prompt: prompt.trim(),
        aspectRatio,
        resolution,
        variations: variationCount
      });
      refetchTemplates();
      setShowSaveTemplateDialog(false);
      setTemplateName("");
      toast({
        title: "Template saved",
        description: "Your prompt template has been saved for future use."
      });
    } catch (error) {
      toast({
        title: "Failed to save template",
        description: "Please try again.",
        variant: "destructive"
      });
    }
  };

  const handleLoadTemplate = (template: PromptTemplate) => {
    setPrompt(template.prompt);
    if (template.aspectRatio) setAspectRatio(template.aspectRatio);
    if (template.resolution) setResolution(template.resolution);
    if (template.variations) setVariationCount(template.variations);
    toast({
      title: "Template loaded",
      description: `Loaded "${template.name}" template.`
    });
  };

  const handleDeleteTemplate = async (id: number) => {
    try {
      await deletePromptTemplate(id);
      refetchTemplates();
      toast({
        title: "Template deleted",
        description: "The template has been removed."
      });
    } catch (error) {
      toast({
        title: "Failed to delete template",
        variant: "destructive"
      });
    }
  };

  const handlePostToBlotato = () => {
    toast({
      title: "Posting to Blotato",
      description: "Your content is being scheduled across all networks...",
    });
    setTimeout(() => {
      toast({
        title: "Success",
        description: "Content successfully queued in Blotato!",
        className: "bg-green-500/10 border-green-500/20 text-green-500",
      });
    }, 1500);
  };

  return (
    <Layout noPadding>
      <div className="bg-background text-foreground overflow-hidden flex flex-col lg:min-h-screen lg:h-[calc(100vh)]">
        <header className="h-14 md:h-16 border-b border-border bg-background/50 backdrop-blur-md flex items-center justify-between px-3 md:px-6 shrink-0 z-10">
          <div className="flex items-center gap-2 md:gap-4">
            <h1 className="font-heading font-bold text-base md:text-lg">Studio</h1>
            <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-muted-foreground hidden sm:inline">
              {renders.length} renders
            </span>
          </div>
          
          <div className="flex items-center gap-2 md:gap-3">
             <Button variant="outline" size="sm" className="gap-1 md:gap-2 text-xs md:text-sm" data-testid="button-export">
               <Download className="w-4 h-4" /> <span className="hidden sm:inline">Export</span>
             </Button>
             <Button size="sm" className="gap-1 md:gap-2 bg-accent hover:bg-accent/90 text-white text-xs md:text-sm" onClick={handlePostToBlotato} data-testid="button-post-blotato">
               <Share2 className="w-4 h-4" /> <span className="hidden sm:inline">Post to Blotato</span>
             </Button>
          </div>
        </header>

        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          
          <div className="w-full lg:w-80 border-b lg:border-b-0 lg:border-r border-border bg-card/30 flex flex-col overflow-y-auto lg:max-h-none">
            <Tabs defaultValue="generate" className="w-full">
              <TabsList className="w-full grid grid-cols-3 rounded-none bg-transparent border-b border-border p-0 h-12">
                <TabsTrigger value="generate" className="rounded-none data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary text-xs uppercase tracking-wider h-full" data-testid="tab-generate">Generate</TabsTrigger>
                <TabsTrigger value="edit" className="rounded-none data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary text-xs uppercase tracking-wider h-full" data-testid="tab-edit">Edit</TabsTrigger>
                <TabsTrigger value="audio" className="rounded-none data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary text-xs uppercase tracking-wider h-full" data-testid="tab-audio">Audio</TabsTrigger>
              </TabsList>
              
              <div className="p-4 space-y-6">
                
                <TabsContent value="generate" className="space-y-6 mt-0">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Prompt</Label>
                      <div className="flex items-center gap-2">
                        {templates.length > 0 && (
                          <Select onValueChange={(value) => {
                            const template = templates.find(t => t.id.toString() === value);
                            if (template) handleLoadTemplate(template);
                          }}>
                            <SelectTrigger className="h-7 w-[140px] text-xs bg-secondary/50 border-white/10" data-testid="select-template">
                              <FileText className="w-3 h-3 mr-1" />
                              <SelectValue placeholder="Load template" />
                            </SelectTrigger>
                            <SelectContent>
                              {templates.map(t => (
                                <SelectItem key={t.id} value={t.id.toString()}>
                                  {t.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => setShowSaveTemplateDialog(true)}
                          disabled={!prompt.trim()}
                          data-testid="button-save-template"
                        >
                          <Save className="w-3 h-3 mr-1" />
                          Save
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => setIsPromptDialogOpen(true)}
                          title="Open large prompt editor"
                          data-testid="button-open-prompt-modal"
                        >
                          <Maximize2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                    <Textarea 
                      placeholder="Describe your Nano Banana masterpiece..." 
                      className="min-h-[120px] bg-secondary/50 border-white/10 resize-none focus:border-primary/50 transition-colors"
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      data-testid="textarea-prompt"
                    />
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                       <Label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Reference Images ({refImages.length}/10)</Label>
                       <Tooltip>
                         <TooltipTrigger>
                            <Info className="w-3 h-3 text-muted-foreground" />
                         </TooltipTrigger>
                         <TooltipContent>
                           <p>Add reference images to guide the AI.</p>
                         </TooltipContent>
                       </Tooltip>
                    </div>
                    
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleFileSelect}
                      className="hidden"
                      data-testid="input-file-reference"
                    />
                    
                    <div className="grid grid-cols-4 gap-2">
                      {refImages.map((img) => (
                        <div 
                          key={img.id} 
                          className="aspect-square rounded-md overflow-hidden relative group border border-white/10 cursor-grab active:cursor-grabbing"
                          draggable
                          onDragStart={(e) => handleDragStart(e, img.id)}
                          data-testid={`ref-image-${img.id}`}
                        >
                          <img src={img.url} className="w-full h-full object-cover" alt={img.name} />
                          <button 
                            className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white"
                            onClick={() => handleRemoveRef(img.id)}
                            data-testid={`button-remove-ref-${img.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                      {refImages.length < 10 && (
                        <div className="aspect-square rounded-md border border-dashed border-white/20 flex flex-col items-center justify-center hover:bg-white/5 transition-colors gap-1">
                          <button 
                            className="flex-1 w-full flex items-center justify-center hover:bg-white/10 rounded-t-md transition-colors"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isUploading}
                            data-testid="button-upload-reference"
                            title="Upload from device"
                          >
                            {isUploading ? (
                              <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
                            ) : (
                              <Upload className="w-4 h-4 text-muted-foreground" />
                            )}
                          </button>
                          <div className="w-full h-px bg-white/10" />
                          <button 
                            className="flex-1 w-full flex items-center justify-center hover:bg-white/10 rounded-b-md transition-colors"
                            onClick={() => setShowAssetPicker(true)}
                            data-testid="button-pick-from-assets"
                            title="Choose from Asset Database"
                          >
                            <Database className="w-4 h-4 text-muted-foreground" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4 pt-4 border-t border-border">
                    <div className="flex items-center justify-between">
                      <Label>Model</Label>
                      <span className="text-xs text-primary font-mono">Nano Pro v2</span>
                    </div>
                    
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label>Variations</Label>
                        <span className="text-xs text-primary font-mono">{variationCount}</span>
                      </div>
                      <div className="flex gap-2">
                        {[1, 2, 3, 4].map((n) => (
                          <button
                            key={n}
                            onClick={() => setVariationCount(n)}
                            className={`flex-1 py-2 rounded text-sm font-medium transition-all ${
                              variationCount === n 
                                ? 'bg-primary text-black' 
                                : 'bg-secondary/50 text-muted-foreground hover:bg-secondary'
                            }`}
                            data-testid={`button-variation-${n}`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <Label>Aspect Ratio</Label>
                      <select 
                        className="bg-secondary/50 border border-white/10 rounded text-sm p-1.5" 
                        data-testid="select-aspect-ratio"
                        value={aspectRatio}
                        onChange={(e) => setAspectRatio(e.target.value)}
                      >
                        <option value="1:1">1:1 Square</option>
                        <option value="16:9">16:9 Landscape</option>
                        <option value="9:16">9:16 Portrait</option>
                        <option value="4:3">4:3 Standard</option>
                        <option value="3:4">3:4 Portrait</option>
                      </select>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <Label>Resolution</Label>
                      <select 
                        className="bg-secondary/50 border border-white/10 rounded text-sm p-1.5" 
                        data-testid="select-resolution"
                        value={resolution}
                        onChange={(e) => setResolution(e.target.value)}
                      >
                        <option value="1K">1K (1024px)</option>
                        <option value="2K">2K (2048px)</option>
                        <option value="4K">4K (4096px)</option>
                      </select>
                    </div>
                  </div>

                  <Button 
                    className="w-full bg-gradient-to-r from-primary to-yellow-400 text-black font-bold hover:shadow-lg hover:shadow-primary/20 transition-all"
                    size="lg"
                    onClick={handleGenerate}
                    disabled={isGenerating}
                    data-testid="button-generate"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Generating {variationCount}...
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4 mr-2" /> Generate {variationCount} Variation{variationCount > 1 ? 's' : ''}
                      </>
                    )}
                  </Button>
                </TabsContent>

                <TabsContent value="edit" className="mt-0 space-y-6">
                  <div className="space-y-4">
                     <Label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Video Settings (Veo 3.1)</Label>
                     
                     <div className="space-y-2">
                       <Label>Motion Intensity</Label>
                       <Slider defaultValue={[50]} max={100} step={1} className="py-2" />
                     </div>
                     
                     <div className="flex items-center justify-between">
                        <Label>Loop Video</Label>
                        <Switch />
                     </div>
                  </div>
                </TabsContent>

                 <TabsContent value="audio" className="mt-0 space-y-6">
                   <div className="space-y-4">
                     <Label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">ElevenLabs Voice</Label>
                     
                     <div className="space-y-2">
                       <Label>Voice Character</Label>
                       <select className="w-full bg-secondary/50 border border-white/10 rounded p-2 text-sm">
                         <option>Rachel - Calm Female</option>
                         <option>Adam - Deep Male</option>
                         <option>Bella - Young Female</option>
                       </select>
                     </div>
                     
                     <div className="space-y-2">
                       <Label>Script</Label>
                       <Textarea placeholder="Enter your voiceover script..." className="min-h-[100px]" />
                     </div>
                   </div>
                 </TabsContent>
              </div>
            </Tabs>
          </div>

          {/* Desktop output preview - always visible */}
          <div className="hidden lg:flex flex-1 flex-col relative">
            <div className="flex-1 flex items-center justify-center p-8 overflow-hidden">
               <AnimatePresence mode="wait">
                 {selectedImage ? (
                   <motion.div
                     key={selectedImage}
                     initial={{ opacity: 0, scale: 0.95 }}
                     animate={{ opacity: 1, scale: 1 }}
                     exit={{ opacity: 0, scale: 0.95 }}
                     className="relative max-h-full"
                   >
                     <img 
                       src={selectedImage} 
                       alt="Generated" 
                       className="max-h-[70vh] max-w-full rounded-xl shadow-2xl object-contain"
                       data-testid="img-selected-output"
                     />
                     {lastGenInfo && (
                       <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-sm text-white text-xs px-2 py-1 rounded-md font-mono" data-testid="badge-model-info">
                         {lastGenInfo.model} · {lastGenInfo.actualDimensions || lastGenInfo.resolution}
                       </div>
                     )}
                     <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
                        <Button size="icon" variant="secondary" className="rounded-full h-8 w-8 shadow-lg" data-testid="button-download-selected">
                          <Download className="w-4 h-4" />
                        </Button>
                     </div>
                   </motion.div>
                 ) : (
                   <div className="text-center text-muted-foreground">
                     <Wand2 className="w-16 h-16 mx-auto mb-4 opacity-20" />
                     <p className="text-base">Ready to create. Enter a prompt to begin.</p>
                   </div>
                 )}
               </AnimatePresence>
            </div>

            {generatedImages.length > 1 && (
              <div className="border-t border-border bg-card/50 p-4">
                <div className="flex gap-3 justify-center flex-wrap">
                  {generatedImages.map((img, i) => (
                    <button
                      key={i}
                      className={`w-16 h-16 rounded-lg overflow-hidden border-2 transition-all ${
                        selectedImage === img ? 'border-primary ring-2 ring-primary/30' : 'border-white/10 opacity-70 hover:opacity-100'
                      }`}
                      onClick={() => setSelectedImage(img)}
                      data-testid={`button-select-variation-${i}`}
                    >
                      <img src={img} className="w-full h-full object-cover" alt={`Variation ${i + 1}`} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Mobile slide-up preview panel */}
          <AnimatePresence>
            {mobilePreviewOpen && (
              <motion.div
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 300 }}
                className="lg:hidden fixed inset-x-0 bottom-0 z-50 bg-card border-t border-border rounded-t-2xl shadow-2xl"
                style={{ maxHeight: "85vh" }}
                data-testid="mobile-preview-panel"
              >
                {/* Handle bar and close button */}
                <div className="flex items-center justify-between p-3 border-b border-border">
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-1 bg-muted-foreground/30 rounded-full" />
                    <span className="text-xs text-muted-foreground uppercase tracking-wider font-bold">Preview</span>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={() => setMobilePreviewOpen(false)}
                    data-testid="button-close-mobile-preview"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>

                {/* Preview content */}
                <div className="flex-1 flex items-center justify-center p-4 overflow-hidden" style={{ maxHeight: "calc(85vh - 120px)" }}>
                  <AnimatePresence mode="wait">
                    {selectedImage ? (
                      <motion.div
                        key={selectedImage}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="relative max-h-full"
                      >
                        <img 
                          src={selectedImage} 
                          alt="Generated" 
                          className="max-h-[50vh] max-w-full rounded-xl shadow-2xl object-contain"
                          data-testid="img-mobile-selected-output"
                        />
                        {lastGenInfo && (
                          <div className="absolute top-2 left-2 bg-black/70 backdrop-blur-sm text-white text-[10px] px-1.5 py-0.5 rounded font-mono" data-testid="badge-mobile-model-info">
                            {lastGenInfo.model} · {lastGenInfo.actualDimensions || lastGenInfo.resolution}
                          </div>
                        )}
                        <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
                          <Button size="icon" variant="secondary" className="rounded-full h-8 w-8 shadow-lg" data-testid="button-download-mobile">
                            <Download className="w-4 h-4" />
                          </Button>
                        </div>
                      </motion.div>
                    ) : (
                      <div className="text-center text-muted-foreground">
                        <Wand2 className="w-12 h-12 mx-auto mb-4 opacity-20" />
                        <p className="text-sm">No image generated yet</p>
                      </div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Variations selector */}
                {generatedImages.length > 1 && (
                  <div className="border-t border-border bg-card/50 p-3">
                    <div className="flex gap-2 justify-center flex-wrap">
                      {generatedImages.map((img, i) => (
                        <button
                          key={i}
                          className={`w-12 h-12 rounded-lg overflow-hidden border-2 transition-all ${
                            selectedImage === img ? 'border-primary ring-2 ring-primary/30' : 'border-white/10 opacity-70 hover:opacity-100'
                          }`}
                          onClick={() => setSelectedImage(img)}
                          data-testid={`button-mobile-variation-${i}`}
                        >
                          <img src={img} className="w-full h-full object-cover" alt={`Variation ${i + 1}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Mobile preview toggle button - shows when panel is closed and there's an image */}
          {!mobilePreviewOpen && selectedImage && (
            <motion.button
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-primary text-primary-foreground px-4 py-2 rounded-full shadow-lg flex items-center gap-2"
              onClick={() => setMobilePreviewOpen(true)}
              data-testid="button-open-mobile-preview"
            >
              <ChevronUp className="w-4 h-4" />
              <span className="text-sm font-medium">View Result</span>
            </motion.button>
          )}

          <div className="hidden lg:flex w-72 border-l border-border bg-card/30 flex-col">
            <div className="h-12 border-b border-border flex items-center px-4 gap-2">
              <History className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs uppercase tracking-wider font-bold text-muted-foreground">Render History</span>
            </div>
            
            <ScrollArea className="flex-1">
              <div className="p-3 space-y-3">
                {renders.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Wand2 className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">No renders yet</p>
                  </div>
                ) : (
                  renders.map((render) => (
                    <button
                      key={render.id}
                      onClick={() => handleLoadRender(render)}
                      className="w-full text-left bg-secondary/30 rounded-lg overflow-hidden border border-white/5 hover:border-primary/30 transition-all group"
                      data-testid={`button-load-render-${render.id}`}
                    >
                      <div className="aspect-video relative overflow-hidden">
                        {(() => {
                          // Prefer thumbnail or preview image, then fall back to output images
                          let imageUrl: string | null = null;
                          
                          if (render.thumbnail) {
                            imageUrl = render.thumbnail;
                          } else if (render.previewImages && render.previewImages.length > 0) {
                            imageUrl = render.previewImages[0];
                          } else {
                            // Filter out [base64-stripped] placeholders and get first valid image
                            const validImages = render.outputImages.filter(img => 
                              img && !img.startsWith('[base64') && (img.startsWith('/objects/') || img.startsWith('data:') || img.startsWith('http'))
                            );
                            imageUrl = validImages[0] || null;
                          }
                          
                          if (imageUrl) {
                            return (
                              <img 
                                src={imageUrl} 
                                alt="" 
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                onError={(e) => {
                                  // If image fails to load, show placeholder
                                  const target = e.target as HTMLImageElement;
                                  target.style.display = 'none';
                                  const parent = target.parentElement;
                                  if (parent && !parent.querySelector('.error-placeholder')) {
                                    const placeholder = document.createElement('div');
                                    placeholder.className = 'error-placeholder w-full h-full bg-muted/20 flex items-center justify-center';
                                    placeholder.innerHTML = '<svg class="w-6 h-6 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>';
                                    parent.appendChild(placeholder);
                                  }
                                }}
                              />
                            );
                          }
                          return (
                            <div className="w-full h-full bg-muted/20 flex items-center justify-center">
                              <Wand2 className="w-6 h-6 text-muted-foreground" />
                            </div>
                          );
                        })()}
                        {render.outputImages.length > 1 && (
                          <div className="absolute top-1 right-1 bg-black/70 rounded px-1.5 py-0.5 text-[10px] text-white">
                            +{render.outputImages.length - 1}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <RotateCcw className="w-5 h-5 text-white" />
                        </div>
                      </div>
                      <div className="p-2">
                        <p className="text-xs text-white line-clamp-2 mb-1">{render.prompt}</p>
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                          <Clock className="w-3 h-3" />
                          {format(new Date(render.createdAt), "MMM d, h:mm a")}
                          <span className="ml-auto bg-white/10 px-1.5 py-0.5 rounded">{render.aspectRatio}</span>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </ScrollArea>
          </div>

        </div>

      <Dialog open={showAssetPicker} onOpenChange={setShowAssetPicker}>
        <DialogContent className="max-w-3xl bg-card border-white/10">
          <DialogHeader>
            <DialogTitle>Select from Asset Database</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <Tabs value={assetCategory} onValueChange={(v) => setAssetCategory(v as any)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="render" data-testid="tab-renders">
                  Renders
                </TabsTrigger>
                <TabsTrigger value="company" data-testid="tab-company">
                  Company Assets
                </TabsTrigger>
                <TabsTrigger value="product" data-testid="tab-products">
                  Products
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search assets..."
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                className="pl-10"
                data-testid="input-asset-search"
              />
            </div>

            <motion.div 
              className="max-h-[400px] overflow-y-auto touch-pan-y"
              drag={isMobile ? "x" : false}
              dragSnapToOrigin
              dragElastic={0.5}
              onDragEnd={(_, info) => {
                const threshold = 80;
                const velocity = info.velocity.x;
                const offset = info.offset.x;
                const currentIndex = ASSET_CATEGORIES.indexOf(assetCategory);
                
                if ((offset < -threshold || velocity < -500) && currentIndex < ASSET_CATEGORIES.length - 1) {
                  setAssetCategory(ASSET_CATEGORIES[currentIndex + 1]);
                } else if ((offset > threshold || velocity > 500) && currentIndex > 0) {
                  setAssetCategory(ASSET_CATEGORIES[currentIndex - 1]);
                }
              }}
            >
              {isLoadingAssets && assets.length === 0 ? (
                <div className="grid grid-cols-4 gap-3">
                  {Array(8).fill(0).map((_, i) => (
                    <div key={i} className="aspect-square rounded-lg bg-muted/20 animate-pulse" />
                  ))}
                </div>
              ) : filteredAssets.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Database className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>No {assetCategory === "render" ? "renders" : assetCategory === "company" ? "company assets" : "products"} found</p>
                  <p className="text-sm">Upload images to the Asset Database first</p>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-3">
                  {filteredAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 cursor-pointer transition-all bg-muted/20 ${
                        selectedAssetIds.has(asset.id) 
                          ? 'border-primary ring-2 ring-primary/30' 
                          : 'border-white/10 hover:border-white/30'
                      }`}
                      onClick={() => toggleAssetSelection(asset.id)}
                      data-testid={`asset-option-${asset.id}`}
                    >
                      {asset.thumbnail ? (
                        <img 
                          src={asset.thumbnail} 
                          alt={asset.title} 
                          className="w-full h-full object-cover" 
                        />
                      ) : asset.url.startsWith('/objects/') ? (
                        <img 
                          src={asset.url} 
                          alt={asset.title} 
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                          <Database className="w-8 h-8 opacity-50" />
                        </div>
                      )}
                      {selectedAssetIds.has(asset.id) && (
                        <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-primary flex items-center justify-center">
                          <Check className="w-3 h-3 text-black" />
                        </div>
                      )}
                      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-2">
                        <p className="text-xs text-white truncate">{asset.title}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>

            <div className="flex items-center justify-between pt-4 border-t border-border">
              <span className="text-sm text-muted-foreground">
                {selectedAssetIds.size} selected (max {10 - refImages.length} more)
              </span>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setShowAssetPicker(false)} data-testid="button-cancel-asset-picker">
                  Cancel
                </Button>
                <Button 
                  onClick={handleAddFromAssets} 
                  disabled={selectedAssetIds.size === 0}
                  data-testid="button-confirm-assets"
                >
                  Add {selectedAssetIds.size} Image{selectedAssetIds.size !== 1 ? 's' : ''}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showSaveTemplateDialog} onOpenChange={setShowSaveTemplateDialog}>
        <DialogContent className="max-w-md bg-card border-white/10">
          <DialogHeader>
            <DialogTitle>Save Prompt Template</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Template Name</Label>
              <Input
                placeholder="e.g., Product Hero Shot"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                data-testid="input-template-name"
              />
            </div>
            
            <div className="space-y-2">
              <Label className="text-muted-foreground text-sm">Prompt Preview</Label>
              <p className="text-sm bg-secondary/50 p-3 rounded-lg line-clamp-3">{prompt}</p>
            </div>

            <div className="text-xs text-muted-foreground">
              Also saves: {aspectRatio} aspect ratio, {resolution} resolution, {variationCount} variation{variationCount > 1 ? 's' : ''}
            </div>

            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowSaveTemplateDialog(false)} className="flex-1" data-testid="button-cancel-save-template">
                Cancel
              </Button>
              <Button onClick={handleSaveTemplate} className="flex-1" disabled={!templateName.trim()} data-testid="button-confirm-save-template">
                Save Template
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Prompt fullscreen dialog */}
      <Dialog open={isPromptDialogOpen} onOpenChange={setIsPromptDialogOpen}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Edit Prompt</DialogTitle>
            <p className="text-sm text-muted-foreground">
              Expand the prompt for more visibility. Changes here update the main prompt.
            </p>
          </DialogHeader>
          <div className="space-y-3">
            <Label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Prompt</Label>
            <Textarea
              autoFocus
              placeholder="Describe your Nano Banana masterpiece..."
              className="min-h-[320px] bg-secondary/50 border-white/10 resize-none focus:border-primary/50 transition-colors"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              data-testid="textarea-prompt-modal"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsPromptDialogOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      </div>
    </Layout>
  );
}
