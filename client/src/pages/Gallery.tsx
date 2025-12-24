import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Layout } from "@/components/layout/Layout";
import { deleteRender, getFeedbackForRender, createFeedback } from "@/lib/api";
import { normalizeImageUrl } from "@/lib/imageUtils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { 
  Search, 
  Grid3X3, 
  LayoutGrid, 
  Clock, 
  ArrowUpDown, 
  Download, 
  ImageIcon, 
  Wand2,
  Trash2,
  Copy,
  Star,
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  Send
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import type { Render, Feedback } from "@shared/schema";

type SortOption = "newest" | "oldest";

export default function Gallery() {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [gridSize, setGridSize] = useState<"small" | "large">("large");
  const [selectedRender, setSelectedRender] = useState<Render | null>(null);
  const [feedbackImageIndex, setFeedbackImageIndex] = useState<number | null>(null);
  const [feedbackRating, setFeedbackRating] = useState<number>(0);
  const [feedbackSuggestion, setFeedbackSuggestion] = useState("");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: renders = [], isLoading } = useQuery<Render[]>({
    queryKey: ["/api/renders"],
  });

  // Fetch full render data when a render is selected (listing strips large data)
  const { data: fullRenderData } = useQuery<Render>({
    queryKey: ["/api/renders", selectedRender?.id],
    queryFn: async () => {
      const res = await fetch(`/api/renders/${selectedRender!.id}`);
      if (!res.ok) throw new Error("Failed to fetch render");
      return res.json();
    },
    enabled: !!selectedRender,
  });

  const { data: feedbackList = [] } = useQuery({
    queryKey: ["/api/renders", selectedRender?.id, "feedback"],
    queryFn: () => selectedRender ? getFeedbackForRender(selectedRender.id) : Promise.resolve([]),
    enabled: !!selectedRender,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteRender,
    onMutate: async (renderId) => {
      // Close the dialog immediately for instant feedback
      setSelectedRender(null);
      
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ["/api/renders"] });
      
      // Snapshot the previous value
      const previousRenders = queryClient.getQueryData<Render[]>(["/api/renders"]);
      
      // Optimistically remove the render from the list
      if (previousRenders) {
        queryClient.setQueryData<Render[]>(
          ["/api/renders"],
          previousRenders.filter(r => r.id !== renderId)
        );
      }
      
      toast({ title: "Deleting...", description: "Removing render from gallery" });
      
      return { previousRenders };
    },
    onError: (err, renderId, context) => {
      // Rollback on error
      if (context?.previousRenders) {
        queryClient.setQueryData(["/api/renders"], context.previousRenders);
      }
      toast({ title: "Failed to delete", description: "Please try again", variant: "destructive" });
    },
    onSuccess: () => {
      toast({ title: "Render deleted" });
    },
    onSettled: () => {
      // Refetch to ensure consistency
      queryClient.invalidateQueries({ queryKey: ["/api/renders"] });
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: createFeedback,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/renders", selectedRender?.id, "feedback"] });
      toast({ title: "Feedback submitted! Thank you." });
      setFeedbackImageIndex(null);
      setFeedbackRating(0);
      setFeedbackSuggestion("");
    },
  });

  const filteredAndSortedRenders = useMemo(() => {
    let result = [...renders];

    if (search) {
      const searchLower = search.toLowerCase();
      result = result.filter((render) =>
        render.prompt.toLowerCase().includes(searchLower)
      );
    }

    switch (sortBy) {
      case "newest":
        result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      case "oldest":
        result.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        break;
    }

    return result;
  }, [renders, search, sortBy]);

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
    // Use full render data if available for full-resolution downloads
    const imagesToDownload = (fullRenderData?.outputImages || render.outputImages)
      .filter(url => !url.startsWith('[base64'));
    imagesToDownload.forEach((url, i) => {
      setTimeout(() => handleDownload(url, i), i * 200);
    });
  };

  const handleCopyPrompt = (prompt: string) => {
    navigator.clipboard.writeText(prompt);
    toast({ title: "Prompt copied to clipboard" });
  };

  const handleSubmitFeedback = () => {
    if (!selectedRender || feedbackImageIndex === null || feedbackRating === 0) return;
    
    feedbackMutation.mutate({
      renderId: selectedRender.id,
      imageIndex: feedbackImageIndex,
      rating: feedbackRating,
      suggestion: feedbackSuggestion || null,
    });
  };

  const getImageFeedback = (imageIndex: number): Feedback | undefined => {
    return feedbackList.find(fb => fb.imageIndex === imageIndex);
  };

  const renderStars = (rating: number, onClick?: (r: number) => void, testIdPrefix?: string) => {
    return (
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onClick?.(star)}
            className={`transition-colors ${onClick ? 'cursor-pointer hover:text-yellow-400' : 'cursor-default'}`}
            disabled={!onClick}
            data-testid={testIdPrefix ? `${testIdPrefix}-star-${star}` : undefined}
          >
            <Star
              className={`w-5 h-5 ${star <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground'}`}
            />
          </button>
        ))}
      </div>
    );
  };

  return (
    <Layout>
      <div className="min-h-screen bg-background p-4 md:p-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 md:mb-8">
            <div>
              <h1 className="text-2xl md:text-3xl font-heading font-bold text-white" data-testid="text-gallery-title">
                Gallery
              </h1>
              <p className="text-muted-foreground mt-1 text-sm md:text-base">
                All your generated images with prompts and settings
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground hidden sm:inline">
                {filteredAndSortedRenders.length} renders
              </span>
              <Button onClick={() => setLocation("/studio")} className="w-full sm:w-auto" data-testid="button-new-render">
                <Wand2 className="w-4 h-4 mr-2" /> New Render
              </Button>
            </div>
          </div>

          <div className="glass-card p-3 md:p-4 mb-6 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 md:gap-4">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by prompt..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 bg-background/50"
                data-testid="input-gallery-search"
              />
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
                <SelectTrigger className="w-[140px] sm:w-[150px]" data-testid="select-sort-by">
                  <ArrowUpDown className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest First</SelectItem>
                  <SelectItem value="oldest">Oldest First</SelectItem>
                </SelectContent>
              </Select>

              <div className="flex items-center gap-1 border border-border rounded-lg p-1">
                <Button
                  variant={gridSize === "large" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setGridSize("large")}
                  data-testid="button-grid-large"
                >
                  <LayoutGrid className="w-4 h-4" />
                </Button>
                <Button
                  variant={gridSize === "small" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setGridSize("small")}
                  data-testid="button-grid-small"
                >
                  <Grid3X3 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>

          {isLoading ? (
            <div className={`columns-1 sm:columns-2 ${gridSize === "large" ? "lg:columns-3" : "lg:columns-4 xl:columns-5"} gap-3 md:gap-4`}>
              {[...Array(9)].map((_, i) => (
                <div key={i} className="mb-3 md:mb-4 bg-muted/20 rounded-xl animate-pulse" style={{ height: `${150 + (i % 3) * 50}px` }} />
              ))}
            </div>
          ) : filteredAndSortedRenders.length === 0 ? (
            <div className="glass-card p-12 text-center">
              <ImageIcon className="w-16 h-16 mx-auto text-muted-foreground/30 mb-4" />
              <h3 className="text-lg font-medium text-white mb-2">No renders yet</h3>
              <p className="text-muted-foreground mb-4">
                Generate some images in the Studio to see them here
              </p>
              <Button onClick={() => setLocation("/studio")}>
                <Wand2 className="w-4 h-4 mr-2" /> Go to Studio
              </Button>
            </div>
          ) : (
            <div
              className={`columns-1 sm:columns-2 ${
                gridSize === "large" 
                  ? "lg:columns-3" 
                  : "lg:columns-4 xl:columns-5"
              } gap-3 md:gap-4`}
            >
              {filteredAndSortedRenders.map((render) => (
                <div
                  key={render.id}
                  className="group relative rounded-xl overflow-hidden border border-border/50 hover:border-primary/50 transition-all cursor-pointer bg-card mb-3 md:mb-4 break-inside-avoid"
                  onClick={() => setSelectedRender(render)}
                  data-testid={`card-render-${render.id}`}
                  draggable
                  onDragStart={(e) => {
                    const imageUrl = render.thumbnail || normalizeImageUrl(render.outputImages[0]);
                    e.dataTransfer.setData("text/plain", JSON.stringify({
                      type: "gallery-image",
                      renderId: render.id,
                      imageUrl: imageUrl,
                      prompt: render.prompt,
                    }));
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                >
                  <div className="bg-muted/20">
                    {(render.thumbnail || render.outputImages[0]) ? (
                      <img
                        src={render.thumbnail || normalizeImageUrl(render.outputImages[0])}
                        alt={render.prompt}
                        loading="lazy"
                        className="w-full h-auto"
                      />
                    ) : (
                      <div className="w-full aspect-square flex items-center justify-center">
                        <Wand2 className="w-8 h-8 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="absolute bottom-0 left-0 right-0 p-4">
                      <p className="text-white text-sm line-clamp-2 mb-2">{render.prompt}</p>
                      <div className="flex items-center gap-2 text-xs text-white/60">
                        <Clock className="w-3 h-3" />
                        {format(new Date(render.createdAt), "MMM d, yyyy")}
                        <span className="ml-auto bg-white/10 px-2 py-0.5 rounded">{render.aspectRatio}</span>
                      </div>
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

          <Dialog open={!!selectedRender} onOpenChange={() => { setSelectedRender(null); setFeedbackImageIndex(null); }}>
            <DialogContent className="w-[95vw] max-w-4xl bg-card border-white/10 max-h-[85vh] overflow-y-auto p-4 md:p-6">
              <DialogHeader>
                <DialogTitle className="text-lg md:text-xl font-bold">Render Details</DialogTitle>
              </DialogHeader>
              
              {selectedRender && (
                <div className="space-y-4 md:space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
                    {(() => {
                      // Always iterate over output images to ensure all images are shown
                      const outputImages = (fullRenderData?.outputImages || selectedRender.outputImages).filter(url => !url.startsWith('[base64'));
                      // Preview images for display (may be shorter than output images)
                      const previewImages = fullRenderData?.previewImages || [];
                      
                      return outputImages.map((outputUrl, i) => {
                        const existingFeedback = getImageFeedback(i);
                        // Use preview if available at this index, otherwise fall back to output
                        const displayUrl = previewImages[i] || outputUrl;
                        const downloadUrl = outputUrl;
                        return (
                          <div 
                            key={i} 
                            className={`relative rounded-lg overflow-hidden border-2 transition-all ${
                              feedbackImageIndex === i ? 'border-primary ring-2 ring-primary/30' : 'border-white/10'
                            } group`}
                          >
                            <img 
                              src={normalizeImageUrl(displayUrl)} 
                              alt="" 
                              loading="lazy"
                              className="w-full h-auto transition-opacity duration-300"
                              onLoad={(e) => {
                                const target = e.target as HTMLImageElement;
                                target.style.opacity = '1';
                              }}
                              onError={(e) => {
                                const target = e.target as HTMLImageElement;
                                target.style.display = 'none';
                              }}
                              style={{ opacity: 0 }}
                            />
                            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                              <Button 
                                size="icon" 
                                variant="ghost" 
                                className="text-white hover:bg-white/20"
                                onClick={(e) => { e.stopPropagation(); handleDownload(downloadUrl, i); }}
                                data-testid={`button-download-image-${i}`}
                              >
                                <Download className="w-5 h-5" />
                              </Button>
                              <Button
                                size="sm"
                                variant={feedbackImageIndex === i ? "default" : "outline"}
                                className="text-xs"
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  setFeedbackImageIndex(feedbackImageIndex === i ? null : i);
                                  if (existingFeedback) {
                                    setFeedbackRating(existingFeedback.rating);
                                    setFeedbackSuggestion(existingFeedback.suggestion || "");
                                  } else {
                                    setFeedbackRating(0);
                                    setFeedbackSuggestion("");
                                  }
                                }}
                                data-testid={`button-rate-image-${i}`}
                              >
                                <MessageSquare className="w-3 h-3 mr-1" /> Rate
                              </Button>
                            </div>
                            {existingFeedback && (
                              <div className="absolute top-2 left-2 bg-black/70 rounded px-2 py-1 flex items-center gap-1">
                                <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                                <span className="text-xs text-white">{existingFeedback.rating}</span>
                              </div>
                            )}
                          </div>
                        );
                      });
                    })()}
                  </div>

                  {feedbackImageIndex !== null && (
                    <div className="bg-secondary/50 rounded-lg p-3 md:p-4 space-y-3 md:space-y-4 border border-primary/30">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-primary" />
                        <span className="font-medium text-white text-sm md:text-base">Rate Image {feedbackImageIndex + 1}</span>
                      </div>
                      
                      <div className="space-y-2">
                        <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Rating</label>
                        {renderStars(feedbackRating, setFeedbackRating, "button-feedback-rating")}
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">
                          Suggestions (optional)
                        </label>
                        <Textarea
                          placeholder="What could make this better?"
                          value={feedbackSuggestion}
                          onChange={(e) => setFeedbackSuggestion(e.target.value)}
                          className="bg-background/50 min-h-[60px] md:min-h-[80px] text-sm"
                          data-testid="textarea-feedback-suggestion"
                        />
                      </div>

                      <div className="flex gap-2 justify-end">
                        <Button variant="outline" size="sm" onClick={() => setFeedbackImageIndex(null)} data-testid="button-cancel-feedback">
                          Cancel
                        </Button>
                        <Button 
                          size="sm"
                          onClick={handleSubmitFeedback}
                          disabled={feedbackRating === 0 || feedbackMutation.isPending}
                          data-testid="button-submit-feedback"
                        >
                          <Send className="w-4 h-4 mr-1" /> Submit
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3 md:space-y-4 bg-secondary/30 rounded-lg p-3 md:p-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Prompt</label>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-6 text-xs"
                          onClick={() => handleCopyPrompt(selectedRender.prompt)}
                        >
                          <Copy className="w-3 h-3 mr-1" /> Copy
                        </Button>
                      </div>
                      <p className="text-white mt-1 text-sm md:text-base">{selectedRender.prompt}</p>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3 md:gap-4">
                      <div>
                        <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Aspect Ratio</label>
                        <p className="text-white mt-1 text-sm">{selectedRender.aspectRatio}</p>
                      </div>
                      <div>
                        <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Model</label>
                        <p className="text-white mt-1 text-sm truncate">{selectedRender.model}</p>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">Created</label>
                      <p className="text-white mt-1 text-sm">{format(new Date(selectedRender.createdAt), "MMM d, yyyy h:mm a")}</p>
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

                    {feedbackList.length > 0 && (
                      <div className="pt-4 border-t border-border">
                        <label className="text-xs uppercase text-muted-foreground font-bold tracking-wider">
                          Your Feedback ({feedbackList.length})
                        </label>
                        <div className="mt-2 space-y-2">
                          {feedbackList.map((fb) => (
                            <div key={fb.id} className="flex items-start gap-3 bg-background/30 rounded p-2">
                              <div className="flex-shrink-0">
                                <span className="text-xs text-muted-foreground">Image {fb.imageIndex + 1}</span>
                                <div className="flex gap-0.5 mt-1">
                                  {[1, 2, 3, 4, 5].map(s => (
                                    <Star key={s} className={`w-3 h-3 ${s <= fb.rating ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/30'}`} />
                                  ))}
                                </div>
                              </div>
                              {fb.suggestion && (
                                <p className="text-sm text-white/80 flex-1">{fb.suggestion}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 sm:justify-end">
                    <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => handleDownloadAll(selectedRender)}>
                      <Download className="w-4 h-4 mr-2" /> Download All
                    </Button>
                    <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => handleRegenerate(selectedRender)}>
                      <Wand2 className="w-4 h-4 mr-2" /> Edit in Studio
                    </Button>
                    <Button variant="destructive" size="sm" className="w-full sm:w-auto" onClick={() => deleteMutation.mutate(selectedRender.id)}>
                      <Trash2 className="w-4 h-4 mr-2" /> Delete
                    </Button>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </Layout>
  );
}
