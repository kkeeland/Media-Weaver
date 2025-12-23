import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getDisplayImageUrl } from "@/lib/imageUtils";
import { 
  Search, 
  Upload, 
  MoreHorizontal, 
  Download,
  Trash2,
  ExternalLink,
  Loader2,
  Image,
  Building2,
  Package,
  AlertCircle
} from "lucide-react";
import { useState, useRef } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getAssets, deleteAsset, createAsset } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

export default function Assets() {
  const [filter, setFilter] = useState("all");
  const [category, setCategory] = useState<"render" | "company" | "product">("company");
  const [search, setSearch] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const { data: assets = [], isLoading } = useQuery({
    queryKey: ["/api/assets"],
    queryFn: getAssets,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAsset,
    onMutate: async (assetId) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ["/api/assets"] });
      
      // Snapshot the previous value
      const previousAssets = queryClient.getQueryData(["/api/assets"]);
      
      // Optimistically remove the asset from the list
      if (previousAssets) {
        queryClient.setQueryData(
          ["/api/assets"],
          (previousAssets as any[]).filter(a => a.id !== assetId)
        );
      }
      
      toast({ title: "Deleting..." });
      
      return { previousAssets };
    },
    onError: (err, assetId, context) => {
      // Rollback on error
      if (context?.previousAssets) {
        queryClient.setQueryData(["/api/assets"], context.previousAssets);
      }
      toast({
        title: "Error",
        description: "Failed to delete asset.",
        variant: "destructive",
      });
    },
    onSuccess: () => {
      toast({
        title: "Asset deleted",
        description: "The asset has been removed successfully.",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/assets"] });
    },
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    let successCount = 0;

    for (const file of Array.from(files)) {
      try {
        const reader = new FileReader();
        await new Promise<void>((resolve, reject) => {
          reader.onload = async (event) => {
            try {
              const dataUrl = event.target?.result as string;
              
              let type = "image";
              if (file.type.startsWith("video/")) {
                type = "video";
              } else if (file.type.startsWith("audio/")) {
                type = "audio";
              }

              await createAsset({
                title: file.name.replace(/\.[^/.]+$/, ""),
                type,
                url: dataUrl,
                tags: [],
                category,
                size: `${Math.round(file.size / 1024)}KB`
              });
              
              successCount++;
              resolve();
            } catch (err) {
              reject(err);
            }
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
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

    if (successCount > 0) {
      queryClient.invalidateQueries({ queryKey: ["/api/assets"] });
      toast({
        title: "Upload complete",
        description: `Successfully uploaded ${successCount} file(s).`,
      });
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;

    const input = fileInputRef.current;
    if (input) {
      const dataTransfer = new DataTransfer();
      Array.from(files).forEach(file => dataTransfer.items.add(file));
      input.files = dataTransfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const filteredAssets = assets.filter(asset => {
    const matchesFilter = filter === "all" || asset.type === filter;
    const assetCategory = asset.category || "company";
    const matchesCategory = assetCategory === category;
    const matchesSearch = asset.title.toLowerCase().includes(search.toLowerCase()) || 
                          asset.tags.some(tag => tag.toLowerCase().includes(search.toLowerCase()));
    return matchesFilter && matchesCategory && matchesSearch;
  });

  return (
    <Layout>
      <div className="min-h-screen bg-background text-foreground cyber-grid">
        <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 md:space-y-8">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-heading font-bold text-white mb-2" data-testid="text-assets-title">Asset Database</h1>
              <p className="text-muted-foreground text-sm md:text-base">Manage your creative building blocks.</p>
            </div>
            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*,audio/*"
                multiple
                onChange={handleFileUpload}
                className="hidden"
                data-testid="input-file-upload"
              />
              <Button 
                className="bg-primary text-primary-foreground hover:bg-primary/90 w-full sm:w-auto"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                data-testid="button-upload-assets"
              >
                {isUploading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 mr-2" />
                )}
                Upload Assets
              </Button>
            </div>
          </div>

          <Tabs value={category} onValueChange={(v) => setCategory(v as any)} className="mb-4">
            <TabsList className="grid w-full max-w-md grid-cols-3">
              <TabsTrigger value="render" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm" data-testid="tab-category-renders">
                <Image className="w-4 h-4" />
                <span className="hidden sm:inline">Renders</span>
                <span className="sm:hidden">Renders</span>
              </TabsTrigger>
              <TabsTrigger value="company" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm" data-testid="tab-category-company">
                <Building2 className="w-4 h-4" />
                <span className="hidden sm:inline">Company Assets</span>
                <span className="sm:hidden">Company</span>
              </TabsTrigger>
              <TabsTrigger value="product" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm" data-testid="tab-category-products">
                <Package className="w-4 h-4" />
                <span className="hidden sm:inline">Products</span>
                <span className="sm:hidden">Products</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-card/30 p-2 rounded-lg border border-white/5 backdrop-blur-sm">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input 
                placeholder="Search assets..." 
                className="pl-9 bg-black/20 border-white/10 focus:bg-black/40 transition-colors"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="input-search-assets"
              />
            </div>
            <div className="h-px sm:h-6 w-full sm:w-px bg-white/10" />
            <div className="flex items-center gap-2 overflow-x-auto">
              <Button 
                variant={filter === "all" ? "secondary" : "ghost"} 
                size="sm" 
                onClick={() => setFilter("all")}
                className="text-xs shrink-0"
                data-testid="button-filter-all"
              >
                All
              </Button>
              <Button 
                variant={filter === "image" ? "secondary" : "ghost"} 
                size="sm" 
                onClick={() => setFilter("image")}
                className="text-xs shrink-0"
                data-testid="button-filter-images"
              >
                Images
              </Button>
              <Button 
                variant={filter === "video" ? "secondary" : "ghost"} 
                size="sm" 
                onClick={() => setFilter("video")}
                className="text-xs shrink-0"
                data-testid="button-filter-videos"
              >
                Videos
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-6">
            <div 
              className="aspect-square rounded-xl border border-dashed border-white/20 flex flex-col items-center justify-center gap-3 hover:bg-white/5 transition-colors cursor-pointer group bg-card/10"
              onClick={() => fileInputRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              data-testid="dropzone-upload"
            >
              <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center group-hover:scale-110 transition-transform">
                {isUploading ? (
                  <Loader2 className="w-6 h-6 text-muted-foreground animate-spin" />
                ) : (
                  <Upload className="w-6 h-6 text-muted-foreground group-hover:text-white" />
                )}
              </div>
              <span className="font-medium text-muted-foreground group-hover:text-white text-sm">
                {isUploading ? "Uploading..." : "Drop files to upload"}
              </span>
            </div>

            {isLoading ? (
              Array(11).fill(0).map((_, i) => (
                <div key={i} className="aspect-square rounded-xl bg-muted/20 animate-pulse flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-muted-foreground/30 animate-spin" />
                </div>
              ))
            ) : (
              filteredAssets.map((asset) => (
                <div key={asset.id} className="group relative aspect-square rounded-xl overflow-hidden bg-muted/20 border border-white/10 hover:border-primary/50 transition-all" data-testid={`card-asset-${asset.id}`}>
                  <img 
                    src={getDisplayImageUrl(asset.thumbnail, asset.url)} 
                    alt={asset.title}
                    loading="lazy"
                    className="w-full h-full object-cover transition-all duration-500 group-hover:scale-105"
                    style={{ opacity: 0 }}
                    onLoad={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.style.opacity = '1';
                    }}
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.style.display = 'none';
                    }}
                  />
                  
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-3">
                    <div className="flex justify-end">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/20" data-testid={`button-asset-menu-${asset.id}`}>
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48 bg-card border-white/10">
                          <DropdownMenuLabel>Asset Actions</DropdownMenuLabel>
                          <DropdownMenuSeparator className="bg-white/10" />
                          <DropdownMenuItem data-testid={`menu-open-${asset.id}`}>
                            <ExternalLink className="w-4 h-4 mr-2" /> Open Details
                          </DropdownMenuItem>
                          <DropdownMenuItem 
                            onClick={async () => {
                              try {
                                // Fetch full asset data for download
                                const res = await fetch(`/api/assets/${asset.id}`);
                                if (!res.ok) throw new Error("Failed to fetch asset");
                                const fullAsset = await res.json();
                                const link = document.createElement("a");
                                link.href = fullAsset.url;
                                link.download = asset.title;
                                link.click();
                              } catch (err) {
                                toast({ title: "Download failed", variant: "destructive" });
                              }
                            }}
                            data-testid={`menu-download-${asset.id}`}
                          >
                            <Download className="w-4 h-4 mr-2" /> Download
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="bg-white/10" />
                          <DropdownMenuItem 
                            className="text-red-500 focus:text-red-500"
                            onClick={() => deleteMutation.mutate(asset.id)}
                            data-testid={`menu-delete-${asset.id}`}
                          >
                            <Trash2 className="w-4 h-4 mr-2" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    
                    <div>
                      <h3 className="text-sm font-bold text-white truncate">{asset.title}</h3>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[10px] text-white/70 uppercase tracking-wider bg-white/10 px-1.5 py-0.5 rounded">{asset.type}</span>
                        <span className="text-[10px] text-white/50">{asset.size}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

        </div>
      </div>
    </Layout>
  );
}
