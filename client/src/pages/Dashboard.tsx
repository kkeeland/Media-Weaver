import { Layout } from "@/components/layout/Layout";
import { assets } from "@/lib/mockData";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, ArrowUpRight, Zap, Image as ImageIcon, Video, Sparkles, RefreshCw, Copy, Lightbulb, ChevronRight } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getProjects, getCreativePrompts, generateCreativePrompts, markCreativePromptUsed } from "@/lib/api";
import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import type { CreativePrompt } from "@shared/schema";

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const [promptCategory, setPromptCategory] = useState("general");
  const queryClient = useQueryClient();
  
  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: getProjects,
  });

  const { data: creativePrompts = [], isLoading: promptsLoading } = useQuery<CreativePrompt[]>({
    queryKey: ["creative-prompts"],
    queryFn: () => getCreativePrompts(6),
  });

  const generatePromptsMutation = useMutation({
    mutationFn: (category: string) => generateCreativePrompts(category, 5),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["creative-prompts"] });
      toast.success("New creative prompts generated!");
    },
    onError: () => {
      toast.error("Failed to generate prompts");
    },
  });

  const usePromptMutation = useMutation({
    mutationFn: (id: number) => markCreativePromptUsed(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["creative-prompts"] });
    },
  });

  const handleUsePrompt = (prompt: CreativePrompt) => {
    usePromptMutation.mutate(prompt.id);
    navigator.clipboard.writeText(prompt.prompt);
    toast.success("Prompt copied! Opening Studio...");
    setTimeout(() => setLocation("/studio"), 500);
  };

  const recentProjects = projects.slice(0, 5);

  return (
    <Layout>
      <div className="min-h-screen bg-background text-foreground cyber-grid">
        <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 md:space-y-8">
          
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-4xl font-heading font-bold text-white mb-2">Welcome back, Creator</h1>
              <p className="text-muted-foreground text-sm md:text-base">Your creative command center is ready.</p>
            </div>
            <Link href="/studio">
              <Button size="lg" className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold w-full sm:w-auto">
                <Plus className="w-5 h-5 mr-2" />
                New Project
              </Button>
            </Link>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 md:gap-6">
            <Card className="glass-panel border-white/5">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Credits Remaining</CardTitle>
                <Zap className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-white">2,450</div>
                <p className="text-xs text-muted-foreground mt-1">Refills in 12 days</p>
              </CardContent>
            </Card>
            
            <Card className="glass-panel border-white/5">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Total Projects</CardTitle>
                <ArrowUpRight className="w-4 h-4 text-accent" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-white">{projects.length}</div>
                <p className="text-xs text-muted-foreground mt-1 text-accent">All time</p>
              </CardContent>
            </Card>

            <Card className="glass-panel border-white/5">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">In Progress</CardTitle>
                <ImageIcon className="w-4 h-4 text-blue-400" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-white">
                  {projects.filter(p => p.status === 'draft' || p.status === 'processing').length}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Active workflows</p>
              </CardContent>
            </Card>
          </div>

          {/* Recent Projects */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl md:text-2xl font-heading font-semibold text-white">Recent Projects</h2>
              <Button variant="ghost" className="text-primary hover:text-primary/80 text-sm">View all</Button>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
              {recentProjects.map((project) => (
                <div key={project.id} className="group relative aspect-video rounded-xl overflow-hidden bg-card border border-white/10 hover:border-primary/50 transition-all cursor-pointer">
                  {project.thumbnail ? (
                    <img 
                      src={project.thumbnail} 
                      alt={project.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 opacity-60 group-hover:opacity-100"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-secondary/50">
                      <ImageIcon className="w-12 h-12 text-muted-foreground/20" />
                    </div>
                  )}
                  
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-4 flex flex-col justify-end">
                    <div className="flex items-center gap-2 mb-1">
                      {project.type === 'video' ? <Video className="w-3 h-3 text-accent" /> : <ImageIcon className="w-3 h-3 text-primary" />}
                      <span className="text-xs font-medium text-white/80 uppercase tracking-wider">{project.type}</span>
                    </div>
                    <h3 className="text-lg font-bold text-white">{project.title}</h3>
                    <p className="text-xs text-white/50">
                      {new Date(project.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
              
              {/* Create New Card */}
              <Link href="/studio">
                <div className="aspect-video rounded-xl border border-dashed border-white/20 flex flex-col items-center justify-center gap-3 hover:bg-white/5 transition-colors cursor-pointer group">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                    <Plus className="w-6 h-6 text-primary" />
                  </div>
                  <span className="font-medium text-muted-foreground group-hover:text-white">Start New Project</span>
                </div>
              </Link>
            </div>
          </div>

          {/* Creative Prompts Section */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                  <Lightbulb className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-xl md:text-2xl font-heading font-semibold text-white">Creative Prompts</h2>
                  <p className="text-sm text-muted-foreground">AI-generated ideas to spark your inspiration</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Select value={promptCategory} onValueChange={setPromptCategory}>
                  <SelectTrigger className="w-[140px] bg-card border-white/10" data-testid="select-prompt-category">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="general">General</SelectItem>
                    <SelectItem value="portrait">Portrait</SelectItem>
                    <SelectItem value="landscape">Landscape</SelectItem>
                    <SelectItem value="abstract">Abstract</SelectItem>
                    <SelectItem value="product">Product</SelectItem>
                    <SelectItem value="fantasy">Fantasy</SelectItem>
                    <SelectItem value="vintage">Vintage</SelectItem>
                    <SelectItem value="minimalist">Minimalist</SelectItem>
                  </SelectContent>
                </Select>
                <Button 
                  onClick={() => generatePromptsMutation.mutate(promptCategory)}
                  disabled={generatePromptsMutation.isPending}
                  className="bg-gradient-to-r from-purple-500 to-pink-500 text-white hover:from-purple-600 hover:to-pink-600"
                  data-testid="button-generate-prompts"
                >
                  {generatePromptsMutation.isPending ? (
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 mr-2" />
                  )}
                  Generate Ideas
                </Button>
              </div>
            </div>

            {promptsLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-32 bg-muted/20 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : creativePrompts.length === 0 ? (
              <Card className="glass-panel border-white/5 p-8 text-center">
                <Lightbulb className="w-12 h-12 mx-auto text-muted-foreground/30 mb-4" />
                <h3 className="text-lg font-medium text-white mb-2">No prompts yet</h3>
                <p className="text-muted-foreground mb-4">
                  Click "Generate Ideas" to get AI-powered creative prompts
                </p>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {creativePrompts.filter(p => !p.used).slice(0, 6).map((prompt) => (
                  <Card 
                    key={prompt.id} 
                    className="glass-panel border-white/5 hover:border-primary/30 transition-all group cursor-pointer"
                    onClick={() => handleUsePrompt(prompt)}
                    data-testid={`card-prompt-${prompt.id}`}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        {prompt.theme && (
                          <span className="text-xs font-medium px-2 py-1 rounded-full bg-primary/20 text-primary">
                            {prompt.theme}
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors flex-shrink-0" />
                      </div>
                      <p className="text-sm text-white/80 line-clamp-3 group-hover:text-white transition-colors">
                        {prompt.prompt}
                      </p>
                      <div className="flex items-center gap-2 mt-3 text-xs text-muted-foreground">
                        <Copy className="w-3 h-3" />
                        <span>Click to copy & use</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
