import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { getAssets } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Search, Grid3X3, LayoutGrid, Calendar, ArrowUpDown, Download, X, ImageIcon } from "lucide-react";

type SortOption = "newest" | "oldest" | "name-asc" | "name-desc";

export default function Gallery() {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [gridSize, setGridSize] = useState<"small" | "large">("large");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const { data: assets = [], isLoading } = useQuery({
    queryKey: ["/api/assets"],
    queryFn: getAssets,
  });

  const filteredAndSortedAssets = useMemo(() => {
    // Start with image assets only (this is an image gallery)
    let result = assets.filter((asset) => asset.type === "image");

    // Filter by search
    if (search) {
      const searchLower = search.toLowerCase();
      result = result.filter(
        (asset) =>
          asset.title.toLowerCase().includes(searchLower) ||
          asset.tags.some((tag) => tag.toLowerCase().includes(searchLower))
      );
    }

    // Sort
    switch (sortBy) {
      case "newest":
        result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      case "oldest":
        result.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        break;
      case "name-asc":
        result.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case "name-desc":
        result.sort((a, b) => b.title.localeCompare(a.title));
        break;
    }

    return result;
  }, [assets, search, sortBy]);

  const imageAssets = filteredAndSortedAssets;

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <main className="ml-64 p-8">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-3xl font-heading font-bold text-white" data-testid="text-gallery-title">
                Image Gallery
              </h1>
              <p className="text-muted-foreground mt-1">
                Browse all your generated images
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {imageAssets.length} images
              </span>
            </div>
          </div>

          {/* Filters and Controls */}
          <div className="glass-card p-4 mb-6 flex flex-wrap items-center gap-4">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by name or tag..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 bg-background/50"
                data-testid="input-gallery-search"
              />
            </div>

            {/* Sort */}
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
              <SelectTrigger className="w-[150px]" data-testid="select-sort-by">
                <ArrowUpDown className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest First</SelectItem>
                <SelectItem value="oldest">Oldest First</SelectItem>
                <SelectItem value="name-asc">Name A-Z</SelectItem>
                <SelectItem value="name-desc">Name Z-A</SelectItem>
              </SelectContent>
            </Select>

            {/* Grid size toggle */}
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

          {/* Gallery Grid */}
          {isLoading ? (
            <div className="grid gap-4" style={{ gridTemplateColumns: gridSize === "large" ? "repeat(3, 1fr)" : "repeat(5, 1fr)" }}>
              {[...Array(9)].map((_, i) => (
                <div
                  key={i}
                  className="aspect-square bg-muted/20 rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : imageAssets.length === 0 ? (
            <div className="glass-card p-12 text-center">
              <ImageIcon className="w-16 h-16 mx-auto text-muted-foreground/30 mb-4" />
              <h3 className="text-lg font-medium text-white mb-2">No images yet</h3>
              <p className="text-muted-foreground">
                Generate some images in the Studio to see them here
              </p>
            </div>
          ) : (
            <div
              className="grid gap-4"
              style={{
                gridTemplateColumns: gridSize === "large" ? "repeat(3, 1fr)" : "repeat(5, 1fr)",
              }}
            >
              {imageAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="group relative aspect-square rounded-xl overflow-hidden border border-border/50 hover:border-primary/50 transition-all cursor-pointer"
                  onClick={() => setSelectedImage(asset.url)}
                  data-testid={`card-gallery-image-${asset.id}`}
                >
                  <img
                    src={asset.url}
                    alt={asset.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="absolute bottom-0 left-0 right-0 p-4">
                      <h4 className="text-white font-medium truncate">{asset.title}</h4>
                      <div className="flex items-center gap-2 text-xs text-white/60 mt-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(asset.createdAt).toLocaleDateString()}
                      </div>
                      {asset.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {asset.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 bg-white/10 rounded text-xs text-white/70"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Lightbox Dialog */}
          <Dialog open={!!selectedImage} onOpenChange={() => setSelectedImage(null)}>
            <DialogContent className="max-w-4xl bg-background/95 backdrop-blur-xl border-border p-0">
              <div className="relative">
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute top-4 right-4 z-10 bg-black/50 hover:bg-black/70"
                  onClick={() => setSelectedImage(null)}
                  data-testid="button-close-lightbox"
                >
                  <X className="w-4 h-4" />
                </Button>
                {selectedImage && (
                  <img
                    src={selectedImage}
                    alt="Full size"
                    className="w-full max-h-[80vh] object-contain rounded-lg"
                    data-testid="img-lightbox"
                  />
                )}
                <div className="absolute bottom-4 right-4 flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      if (selectedImage) {
                        const link = document.createElement("a");
                        link.href = selectedImage;
                        link.download = "generated-image.png";
                        link.click();
                      }
                    }}
                    data-testid="button-download-image"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Download
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </main>
    </div>
  );
}
