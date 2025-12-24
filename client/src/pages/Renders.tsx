import { Sidebar } from "@/components/layout/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Search, 
  MoreHorizontal, 
  Download,
  Trash2,
  Wand2,
  Copy,
  X,
  ChevronRight,
  Clock
} from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getRenders, deleteRender } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import type { Render } from "@shared/schema";

export default function Renders() {
  const [search, setSearch] = useState("");
  const [selectedRender, setSelectedRender] = useState<Render | null>(null);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const { data: renders = [], isLoading } = useQuery({
    queryKey: ["/api/renders"],
    queryFn: getRenders,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteRender,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/renders"] });
      toast({
        title: "Render deleted",
        description: "The render has been removed from history.",
      });
      setSelectedRender(null);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete render.",
        variant: "destructive",
      });
    },
  });

  const handleRegenerate = (render: Render) => {
    const params = new URLSearchParams({
      prompt: render.prompt,
      aspectRatio: render.aspectRatio,
    });
    if (render.referenceImages?.length) {
      params.set("refs", JSON.stringify(render.referenceImages));
    }
    setLocation(`/studio?${params.toString()}`);
  };

  const handleDownload = (url: string, index: number) => {
    const link = document.createElement("a");
    link.href = url;
    link.download = `render-${index + 1}.png`;
    link.click();
  };

  const handleDownloadAll = (render: Render) => {
    render.outputImages.forEach((url, i) => {
      setTimeout(() => handleDownload(url, i), i * 200);
    });
  };

  const filteredRenders = renders.filter(render =>
    render.prompt.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background text-foreground cyber-grid">
      <Sidebar />
      
      <main className="pl-64">
        <div className="p-8 max-w-7xl mx-auto space-y-8">
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-heading font-bold text-white mb-2" data-testid="text-renders-title">Render History</h1>
              <p className="text-muted-foreground">View and manage all your generated images.</p>
            </div>
            <div className="flex items-center gap-3">
              <Button 
                className="bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => setLocation("/studio")}
                data-testid="button-new-render"
              >
                <Wand2 className="w-4 h-4 mr-2" />
                New Render
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-4 bg-card/30 p-2 rounded-lg border border-white/5 backdrop-blur-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input 
                placeholder="Search by prompt..." 
                className="pl-9 bg-black/20 border-white/10 focus:bg-black/40 transition-colors"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="input-search-renders"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {Array(8).fill(0).map((_, i) => (
                <div key={i} className="aspect-square rounded-xl bg-muted/20 animate-pulse" />
              ))}
            </div>
          ) : filteredRenders.length === 0 ? (
            <div className="text-center py-16">
              <div className="w-20 h-20 mx-auto rounded-full bg-white/5 flex items-center justify-center mb-4">
                <Wand2 className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">No renders yet</h3>
              <p className="text-muted-foreground mb-6">Generate your first image in the Studio</p>
              <Button onClick={() => setLocation("/studio")} data-testid="button-go-to-studio">
                <Wand2 className="w-4 h-4 mr-2" /> Go to Studio
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {filteredRenders.map((render) => (
                <div 
                  key={render.id} 
                  className="group relative rounded-xl overflow-hidden bg-card border border-white/10 hover:border-primary/50 transition-all cursor-pointer"
                  onClick={() => setSelectedRender(render)}
                  data-testid={`card-render-${render.id}`}
                >
                  <div className="aspect-square">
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
                            alt={render.prompt}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            onError={(e) => {
                              // If image fails to load, show placeholder
                              const target = e.target as HTMLImageElement;
                              target.style.display = 'none';
                              const parent = target.parentElement;
                              if (parent && !parent.querySelector('.error-placeholder')) {
                                const placeholder = document.createElement('div');
                                placeholder.className = 'error-placeholder w-full h-full bg-muted/20 flex items-center justify-center';
                                placeholder.innerHTML = '<svg class="w-8 h-8 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>';
                                parent.appendChild(placeholder);
                              }
                            }}
                          />
                        );
                      }
                      return (
                        <div className="w-full h-full bg-muted/20 flex items-center justify-center">
                          <Wand2 className="w-8 h-8 text-muted-foreground" />
                        </div>
                      );
                    })()}
                  </div>
                  
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
                    <p className="text-sm text-white line-clamp-2">{render.prompt}</p>
                    <div className="flex items-center gap-2 mt-2 text-xs text-white/60">
                      <Clock className="w-3 h-3" />
                      {format(new Date(render.createdAt), "MMM d, yyyy")}
                    </div>
                  </div>

                  {render.outputImages.length > 1 && (
                    <div className="absolute top-2 right-2 bg-black/60 rounded px-2 py-1 text-xs text-white">
                      +{render.outputImages.length - 1}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      <Dialog open={!!selectedRender} onOpenChange={() => setSelectedRender(null)}>
        <DialogContent className="max-w-4xl bg-card border-white/10">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Render Details</DialogTitle>
          </DialogHeader>
          
          {selectedRender && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {selectedRender.outputImages.map((url, i) => (
                  <div 
                    key={i} 
                    className="relative aspect-square rounded-lg overflow-hidden border border-white/10 group"
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Button 
                        size="icon" 
                        variant="ghost" 
                        className="text-white hover:bg-white/20"
                        onClick={() => handleDownload(url, i)}
                        data-testid={`button-download-output-${i}`}
                      >
                        <Download className="w-5 h-5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-4 bg-secondary/30 rounded-lg p-4">
                <div>
                  <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Prompt</label>
                  <p className="text-white mt-1">{selectedRender.prompt}</p>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Aspect Ratio</label>
                    <p className="text-white mt-1">{selectedRender.aspectRatio}</p>
                  </div>
                  <div>
                    <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Model</label>
                    <p className="text-white mt-1">{selectedRender.model}</p>
                  </div>
                </div>

                <div>
                  <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Created</label>
                  <p className="text-white mt-1">{format(new Date(selectedRender.createdAt), "MMMM d, yyyy 'at' h:mm a")}</p>
                </div>

                {selectedRender.referenceImages?.length > 0 && (
                  <div>
                    <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Reference Images ({selectedRender.referenceImages.length})</label>
                    <div className="flex gap-2 mt-2">
                      {selectedRender.referenceImages.slice(0, 4).map((url, i) => (
                        <div key={i} className="w-12 h-12 rounded border border-white/10 overflow-hidden">
                          <img src={url} alt="" className="w-full h-full object-cover" />
                        </div>
                      ))}
                      {selectedRender.referenceImages.length > 4 && (
                        <div className="w-12 h-12 rounded border border-white/10 bg-secondary flex items-center justify-center text-xs text-muted-foreground">
                          +{selectedRender.referenceImages.length - 4}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-3 justify-end">
                <Button 
                  variant="outline" 
                  onClick={() => handleDownloadAll(selectedRender)}
                  data-testid="button-download-all"
                >
                  <Download className="w-4 h-4 mr-2" /> Download All
                </Button>
                <Button 
                  variant="outline"
                  onClick={() => handleRegenerate(selectedRender)}
                  data-testid="button-regenerate"
                >
                  <Wand2 className="w-4 h-4 mr-2" /> Regenerate
                </Button>
                <Button 
                  variant="destructive"
                  onClick={() => deleteMutation.mutate(selectedRender.id)}
                  data-testid="button-delete-render"
                >
                  <Trash2 className="w-4 h-4 mr-2" /> Delete
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
