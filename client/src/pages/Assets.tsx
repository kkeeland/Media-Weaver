import { Sidebar } from "@/components/layout/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Search, 
  Upload, 
  Filter, 
  MoreHorizontal, 
  Image as ImageIcon, 
  Video, 
  FileAudio,
  Download,
  Trash2,
  ExternalLink
} from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getAssets, deleteAsset } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

export default function Assets() {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const { data: assets = [], isLoading } = useQuery({
    queryKey: ["assets"],
    queryFn: getAssets,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAsset,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assets"] });
      toast({
        title: "Asset deleted",
        description: "The asset has been removed successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete asset.",
        variant: "destructive",
      });
    },
  });

  const filteredAssets = assets.filter(asset => {
    const matchesFilter = filter === "all" || asset.type === filter;
    const matchesSearch = asset.title.toLowerCase().includes(search.toLowerCase()) || 
                          asset.tags.some(tag => tag.toLowerCase().includes(search.toLowerCase()));
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-background text-foreground cyber-grid">
      <Sidebar />
      
      <main className="pl-64">
        <div className="p-8 max-w-7xl mx-auto space-y-8">
          
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-heading font-bold text-white mb-2">Asset Database</h1>
              <p className="text-muted-foreground">Manage your creative building blocks.</p>
            </div>
            <div className="flex items-center gap-3">
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                <Upload className="w-4 h-4 mr-2" /> Upload Assets
              </Button>
            </div>
          </div>

          {/* Toolbar */}
          <div className="flex items-center gap-4 bg-card/30 p-2 rounded-lg border border-white/5 backdrop-blur-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input 
                placeholder="Search assets by name or tag..." 
                className="pl-9 bg-black/20 border-white/10 focus:bg-black/40 transition-colors"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="h-6 w-px bg-white/10" />
            <div className="flex items-center gap-2">
              <Button 
                variant={filter === "all" ? "secondary" : "ghost"} 
                size="sm" 
                onClick={() => setFilter("all")}
                className="text-xs"
              >
                All
              </Button>
              <Button 
                variant={filter === "image" ? "secondary" : "ghost"} 
                size="sm" 
                onClick={() => setFilter("image")}
                className="text-xs"
              >
                Images
              </Button>
              <Button 
                variant={filter === "video" ? "secondary" : "ghost"} 
                size="sm" 
                onClick={() => setFilter("video")}
                className="text-xs"
              >
                Videos
              </Button>
            </div>
          </div>

          {/* Asset Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
            {/* Upload Placeholder */}
            <div className="aspect-square rounded-xl border border-dashed border-white/20 flex flex-col items-center justify-center gap-3 hover:bg-white/5 transition-colors cursor-pointer group bg-card/10">
              <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center group-hover:scale-110 transition-transform">
                <Upload className="w-6 h-6 text-muted-foreground group-hover:text-white" />
              </div>
              <span className="font-medium text-muted-foreground group-hover:text-white text-sm">Drop files to upload</span>
            </div>

            {filteredAssets.map((asset) => (
              <div key={asset.id} className="group relative aspect-square rounded-xl overflow-hidden bg-card border border-white/10 hover:border-primary/50 transition-all">
                <img 
                  src={asset.url} 
                  alt={asset.title}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                
                {/* Overlay */}
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-3">
                  <div className="flex justify-end">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/20">
                          <MoreHorizontal className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48 bg-card border-white/10">
                        <DropdownMenuLabel>Asset Actions</DropdownMenuLabel>
                        <DropdownMenuSeparator className="bg-white/10" />
                        <DropdownMenuItem>
                          <ExternalLink className="w-4 h-4 mr-2" /> Open Details
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <Download className="w-4 h-4 mr-2" /> Download
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="bg-white/10" />
                        <DropdownMenuItem 
                          className="text-red-500 focus:text-red-500"
                          onClick={() => deleteMutation.mutate(asset.id)}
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
            ))}
          </div>

        </div>
      </main>
    </div>
  );
}
