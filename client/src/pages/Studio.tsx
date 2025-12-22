import { Sidebar } from "@/components/layout/Sidebar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useState, useRef } from "react";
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
  Check
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { generateImages, createAsset, createRender, getAssets } from "@/lib/api";
import { useLocation, useSearch } from "wouter";
import { useQueryClient, useQuery } from "@tanstack/react-query";

interface ReferenceImage {
  id: string;
  url: string;
  name: string;
}

export default function Studio() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchString = useSearch();
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [prompt, setPrompt] = useState(() => {
    const params = new URLSearchParams(searchString);
    return params.get("prompt") || "";
  });
  const [aspectRatio, setAspectRatio] = useState(() => {
    const params = new URLSearchParams(searchString);
    return params.get("aspectRatio") || "1:1";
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

  const { data: assets = [] } = useQuery({
    queryKey: ["/api/assets"],
    queryFn: getAssets,
    enabled: showAssetPicker,
  });

  const imageAssets = assets.filter(a => a.type === "image");
  const filteredAssets = assetSearch 
    ? imageAssets.filter(a => 
        a.title.toLowerCase().includes(assetSearch.toLowerCase()) ||
        a.tags.some(t => t.toLowerCase().includes(assetSearch.toLowerCase()))
      )
    : imageAssets;

  const handleAddFromAssets = () => {
    const selected = imageAssets.filter(a => selectedAssetIds.has(a.id));
    const newRefs = selected.map(a => ({
      id: `asset-${a.id}`,
      url: a.url,
      name: a.title
    }));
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

          // Save to asset database
          try {
            await createAsset({
              title: file.name.replace(/\.[^/.]+$/, ""),
              type: "image",
              url: dataUrl,
              tags: ["reference"],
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
      const referenceBase64 = refImages.map(img => img.url);
      const result = await generateImages(prompt, 1, referenceBase64);
      
      if (result.error) {
        toast({
          title: "Generation failed",
          description: result.error,
          variant: "destructive"
        });
        return;
      }

      if (result.images && result.images.length > 0) {
        const imageUrls = result.images.map(img => img.url);
        setGeneratedImages(imageUrls);
        setSelectedImage(imageUrls[0]);

        // Save generated images to asset database
        for (const img of result.images) {
          try {
            await createAsset({
              title: `Generated - ${new Date().toLocaleString()}`,
              type: "image",
              url: img.url,
              tags: ["generated", "nano-banana"],
              size: null
            });
          } catch (err) {
            console.error("Failed to save generated image:", err);
          }
        }
        queryClient.invalidateQueries({ queryKey: ["/api/assets"] });

        // Save render to history
        try {
          await createRender({
            prompt,
            aspectRatio,
            model: "Nano Pro v2",
            referenceImages: referenceBase64,
            outputImages: imageUrls,
            settings: null
          });
          queryClient.invalidateQueries({ queryKey: ["/api/renders"] });
        } catch (err) {
          console.error("Failed to save render to history:", err);
        }
        
        toast({
          title: "Generation Complete",
          description: `Nano Banana AI created ${result.images.length} image(s).`,
        });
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
    <div className="min-h-screen bg-background text-foreground overflow-hidden flex">
      <Sidebar />
      
      <main className="flex-1 ml-64 flex flex-col h-screen">
        <header className="h-16 border-b border-border bg-background/50 backdrop-blur-md flex items-center justify-between px-6 shrink-0 z-10">
          <div className="flex items-center gap-4">
            <h1 className="font-heading font-bold text-lg">Untitled Project</h1>
            <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-muted-foreground">Draft</span>
          </div>
          
          <div className="flex items-center gap-3">
             <Button variant="outline" size="sm" className="gap-2">
               <Download className="w-4 h-4" /> Export
             </Button>
             <Button size="sm" className="gap-2 bg-accent hover:bg-accent/90 text-white" onClick={handlePostToBlotato}>
               <Share2 className="w-4 h-4" /> Post to Blotato
             </Button>
          </div>
        </header>

        <div className="flex-1 flex overflow-hidden">
          
          <div className="w-80 border-r border-border bg-card/30 flex flex-col overflow-y-auto">
            <Tabs defaultValue="generate" className="w-full">
              <TabsList className="w-full grid grid-cols-3 rounded-none bg-transparent border-b border-border p-0 h-12">
                <TabsTrigger value="generate" className="rounded-none data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary text-xs uppercase tracking-wider h-full">Generate</TabsTrigger>
                <TabsTrigger value="edit" className="rounded-none data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary text-xs uppercase tracking-wider h-full">Edit</TabsTrigger>
                <TabsTrigger value="audio" className="rounded-none data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary text-xs uppercase tracking-wider h-full">Audio</TabsTrigger>
              </TabsList>
              
              <div className="p-4 space-y-6">
                
                <TabsContent value="generate" className="space-y-6 mt-0">
                  <div className="space-y-3">
                    <Label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Prompt</Label>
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
                           <p>Drag images into prompt to use as reference.</p>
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
                          <div className="absolute top-1 left-1 px-1 py-0.5 bg-black/70 rounded text-[8px] text-white/70 font-mono opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                            ID: {img.id.slice(0, 6)}
                          </div>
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
                    <div className="flex items-center justify-between">
                      <Label>Aspect Ratio</Label>
                      <select 
                        className="bg-transparent border border-white/10 rounded text-sm p-1" 
                        data-testid="select-aspect-ratio"
                        value={aspectRatio}
                        onChange={(e) => setAspectRatio(e.target.value)}
                      >
                        <option value="1:1">1:1 Square</option>
                        <option value="16:9">16:9 Landscape</option>
                        <option value="9:16">9:16 Portrait</option>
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
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Generating...
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4 mr-2" /> Generate Variations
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
                     <Label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Voiceover (ElevenLabs)</Label>
                     
                     <div className="space-y-2">
                       <Label>Voice Model</Label>
                       <select className="w-full bg-secondary/50 border border-white/10 rounded-md p-2 text-sm">
                         <option>Adam (American, Deep)</option>
                         <option>Rachel (British, Clear)</option>
                         <option>Mimi (Australian, Playful)</option>
                       </select>
                     </div>
                     
                     <div className="space-y-2">
                       <Label>Script</Label>
                       <Textarea className="min-h-[100px] bg-secondary/50 border-white/10" placeholder="Type what you want the AI to say..." />
                     </div>

                     <Button variant="secondary" className="w-full">
                       <Play className="w-4 h-4 mr-2" /> Preview Voice
                     </Button>
                  </div>
                 </TabsContent>

              </div>
            </Tabs>
          </div>

          <div className="flex-1 bg-[#0a0a0a] relative flex flex-col">
            
            <div className="flex-1 flex items-center justify-center p-8 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-gray-900/50 to-transparent">
               <AnimatePresence mode="wait">
                 {selectedImage ? (
                   <motion.img 
                     initial={{ opacity: 0, scale: 0.95 }}
                     animate={{ opacity: 1, scale: 1 }}
                     exit={{ opacity: 0 }}
                     key={selectedImage}
                     src={selectedImage}
                     className="max-h-full max-w-full object-contain rounded-lg shadow-2xl shadow-black/50 border border-white/5"
                     data-testid="img-generated-preview"
                   />
                 ) : (
                   <div className="text-center text-muted-foreground flex flex-col items-center gap-4">
                     <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center">
                       <Wand2 className="w-8 h-8 opacity-50" />
                     </div>
                     <p>Ready to create. Enter a prompt to begin.</p>
                   </div>
                 )}
               </AnimatePresence>
            </div>

            <div className="h-48 border-t border-border bg-card/50 backdrop-blur-sm p-4 flex flex-col gap-2 shrink-0">
               <div className="flex items-center justify-between mb-2">
                 <div className="flex items-center gap-2">
                   <Button size="icon" variant="ghost" className="h-8 w-8"><SkipBack className="w-4 h-4" /></Button>
                   <Button size="icon" className="h-8 w-8 rounded-full bg-primary text-black hover:bg-primary/90"><Play className="w-4 h-4 fill-current" /></Button>
                   <Button size="icon" variant="ghost" className="h-8 w-8"><SkipForward className="w-4 h-4" /></Button>
                   <span className="text-xs font-mono text-muted-foreground ml-2">00:00:00 / 00:00:15</span>
                 </div>
                 <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground uppercase">Keyframes</span>
                 </div>
               </div>
               
               <div className="flex-1 bg-black/40 rounded-lg border border-white/5 relative overflow-hidden group">
                  <div className="absolute inset-0 flex items-center px-2 gap-1 opacity-30">
                     {Array(20).fill(0).map((_, i) => (
                       <div key={i} className="h-12 flex-1 bg-white/10 rounded-sm" />
                     ))}
                  </div>
                  
                  <div className="absolute top-0 bottom-0 left-[20%] w-[1px] bg-primary z-10">
                    <div className="absolute -top-1 -left-1.5 w-3 h-3 bg-primary rounded-full" />
                  </div>
               </div>
            </div>

          </div>

          {generatedImages.length > 0 && (
             <div className="w-20 border-l border-border bg-card/30 flex flex-col gap-4 py-4 items-center">
                {generatedImages.map((img, i) => (
                  <div 
                    key={i} 
                    className={`w-14 h-14 rounded-md overflow-hidden cursor-pointer border-2 transition-all ${selectedImage === img ? 'border-primary shadow-[0_0_10px_rgba(255,215,0,0.3)]' : 'border-transparent opacity-60 hover:opacity-100'}`}
                    onClick={() => setSelectedImage(img)}
                    data-testid={`button-select-generated-${i}`}
                  >
                    <img src={img} className="w-full h-full object-cover" />
                  </div>
                ))}
             </div>
          )}

        </div>
      </main>

      <Dialog open={showAssetPicker} onOpenChange={setShowAssetPicker}>
        <DialogContent className="max-w-3xl bg-card border-white/10">
          <DialogHeader>
            <DialogTitle>Select from Asset Database</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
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

            <div className="max-h-[400px] overflow-y-auto">
              {filteredAssets.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Database className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>No images in your Asset Database</p>
                  <p className="text-sm">Upload images to the Asset Database first</p>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-3">
                  {filteredAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                        selectedAssetIds.has(asset.id) 
                          ? 'border-primary ring-2 ring-primary/30' 
                          : 'border-white/10 hover:border-white/30'
                      }`}
                      onClick={() => toggleAssetSelection(asset.id)}
                      data-testid={`asset-option-${asset.id}`}
                    >
                      <img src={asset.url} alt={asset.title} className="w-full h-full object-cover" />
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
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-border">
              <span className="text-sm text-muted-foreground">
                {selectedAssetIds.size} selected (max {10 - refImages.length} more)
              </span>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setShowAssetPicker(false)}>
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
    </div>
  );
}
