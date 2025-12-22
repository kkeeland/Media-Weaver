import { Sidebar } from "@/components/layout/Sidebar";
import { assets, initialReferenceImages, ReferenceImage } from "@/lib/mockData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useState, useRef } from "react";
import { 
  Wand2, 
  Image as ImageIcon, 
  Video, 
  Mic, 
  Play, 
  SkipBack, 
  SkipForward, 
  Download, 
  Share2,
  MoreVertical,
  Loader2,
  Trash2,
  Plus,
  Info
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export default function Studio() {
  const { toast } = useToast();
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [refImages, setRefImages] = useState<ReferenceImage[]>(initialReferenceImages);
  
  // Video Timeline State
  const [startFrame, setStartFrame] = useState(0);
  const [endFrame, setEndFrame] = useState(100);

  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData("text/plain", `[[reference ${id}]]`);
  };

  const handleGenerate = () => {
    if (!prompt) {
      toast({
        title: "Prompt missing",
        description: "Please enter a description for your generation.",
        variant: "destructive"
      });
      return;
    }

    setIsGenerating(true);
    
    // Simulate API call
    setTimeout(() => {
      setIsGenerating(false);
      // Mock result - duplicate the asset for demo purposes with slight variations if we had them
      // In a real app, this would be the Nano API response
      const newImages = Array(4).fill(assets.banana); 
      setGeneratedImages(newImages);
      setSelectedImage(newImages[0]);
      
      toast({
        title: "Generation Complete",
        description: "Nano Banana AI has created 4 variations.",
      });
    }, 3000);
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
        {/* Top Bar */}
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

        {/* Main Workspace */}
        <div className="flex-1 flex overflow-hidden">
          
          {/* Left: Tools & Settings */}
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
                       <Button variant="ghost" size="icon" className="h-6 w-6 rounded-full hover:bg-white/10">
                         <Plus className="w-4 h-4" />
                       </Button>
                    </div>
                    
                    <div className="grid grid-cols-4 gap-2">
                      {refImages.map((img, i) => (
                        <div 
                          key={i} 
                          className="aspect-square rounded-md overflow-hidden relative group border border-white/10 cursor-grab active:cursor-grabbing"
                          draggable
                          onDragStart={(e) => handleDragStart(e, img.id)}
                        >
                          <img src={img.url} className="w-full h-full object-cover" />
                          <div className="absolute top-1 left-1 px-1 py-0.5 bg-black/70 rounded text-[8px] text-white/70 font-mono opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                            ID: {img.id}
                          </div>
                          <button className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                      <button className="aspect-square rounded-md border border-dashed border-white/20 flex items-center justify-center hover:bg-white/5 transition-colors">
                        <Plus className="w-5 h-5 text-muted-foreground" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4 pt-4 border-t border-border">
                    <div className="flex items-center justify-between">
                      <Label>Model</Label>
                      <span className="text-xs text-primary font-mono">Nano Pro v2</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <Label>Aspect Ratio</Label>
                      <select className="bg-transparent border border-white/10 rounded text-sm p-1">
                        <option>1:1 Square</option>
                        <option>16:9 Landscape</option>
                        <option>9:16 Portrait</option>
                      </select>
                    </div>
                  </div>

                  <Button 
                    className="w-full bg-gradient-to-r from-primary to-yellow-400 text-black font-bold hover:shadow-lg hover:shadow-primary/20 transition-all"
                    size="lg"
                    onClick={handleGenerate}
                    disabled={isGenerating}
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

          {/* Center: Canvas */}
          <div className="flex-1 bg-[#0a0a0a] relative flex flex-col">
            
            {/* Viewport */}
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

            {/* Bottom Timeline (Video Mode) */}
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
               
               {/* Timeline Track */}
               <div className="flex-1 bg-black/40 rounded-lg border border-white/5 relative overflow-hidden group">
                  {/* Mock waveform/frames */}
                  <div className="absolute inset-0 flex items-center px-2 gap-1 opacity-30">
                     {Array(20).fill(0).map((_, i) => (
                       <div key={i} className="h-12 flex-1 bg-white/10 rounded-sm" />
                     ))}
                  </div>
                  
                  {/* Playhead */}
                  <div className="absolute top-0 bottom-0 left-[20%] w-[1px] bg-primary z-10">
                    <div className="absolute -top-1 -left-1.5 w-3 h-3 bg-primary rounded-full" />
                  </div>
               </div>
            </div>

          </div>

          {/* Right: Gallery/Selection (Collapsible maybe? For now fixed) */}
          {generatedImages.length > 0 && (
             <div className="w-20 border-l border-border bg-card/30 flex flex-col gap-4 py-4 items-center">
                {generatedImages.map((img, i) => (
                  <div 
                    key={i} 
                    className={`w-14 h-14 rounded-md overflow-hidden cursor-pointer border-2 transition-all ${selectedImage === img ? 'border-primary shadow-[0_0_10px_rgba(255,215,0,0.3)]' : 'border-transparent opacity-60 hover:opacity-100'}`}
                    onClick={() => setSelectedImage(img)}
                  >
                    <img src={img} className="w-full h-full object-cover" />
                  </div>
                ))}
             </div>
          )}

        </div>
      </main>
    </div>
  );
}
