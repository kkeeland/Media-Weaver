import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useEffect } from "react";
import { CheckCircle2, XCircle, Loader2, Eye, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getIntegrationConfigs, updateIntegrationConfig } from "@/lib/api";
import type { IntegrationConfig } from "@shared/schema";
import { Image as ImageIcon, Video, Mic, Share2 } from "lucide-react";

// Integration metadata for display (icons, descriptions)
const integrationMetadata: Record<string, { name: string; description: string; icon: typeof ImageIcon }> = {
  blotato: {
    name: "Blotato",
    description: "Automated social media posting and scheduling.",
    icon: Share2,
  },
  nano: {
    name: "Nano Banana AI",
    description: "Advanced image generation model powered by Google AI. Enter your Google AI API key to enable image generation.",
    icon: ImageIcon,
  },
  veo: {
    name: "Google Veo 3.1",
    description: "High-fidelity video generation.",
    icon: Video,
  },
  elevenlabs: {
    name: "ElevenLabs",
    description: "Realistic AI voice synthesis.",
    icon: Mic,
  },
};

export default function Integrations() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [apiKeys, setApiKeys] = useState<Record<string, string>>({});
  const [showApiKeys, setShowApiKeys] = useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = useState<Record<string, boolean>>({});

  // Fetch integration configs from API
  const { data: integrationConfigs = [], isLoading } = useQuery({
    queryKey: ["integrationConfigs"],
    queryFn: getIntegrationConfigs,
  });

  // Initialize API keys from configs when they load
  useEffect(() => {
    const keys: Record<string, string> = {};
    integrationConfigs.forEach((config) => {
      // Don't pre-fill the input with the actual key for security
      // Just mark that a key exists
      if (config.apiKey) {
        keys[config.integrationId] = "";
      }
    });
    setApiKeys((prev) => ({ ...prev, ...keys }));
  }, [integrationConfigs]);

  // Mutation to save integration config
  const saveMutation = useMutation({
    mutationFn: ({ integrationId, config }: { integrationId: string; config: Parameters<typeof updateIntegrationConfig>[1] }) =>
      updateIntegrationConfig(integrationId, config),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["integrationConfigs"] });
      // Clear the input after successful save
      setApiKeys((prev) => ({ ...prev, [variables.integrationId]: "" }));
      toast({
        title: "API Key Saved",
        description: `${integrationMetadata[variables.integrationId]?.name || variables.integrationId} API key has been saved successfully.`,
      });
      setIsSaving((prev) => ({ ...prev, [variables.integrationId]: false }));
    },
    onError: (error: Error, variables) => {
      toast({
        title: "Failed to Save",
        description: error.message || "Failed to save API key. Please try again.",
        variant: "destructive",
      });
      setIsSaving((prev) => ({ ...prev, [variables.integrationId]: false }));
    },
  });

  const handleSaveApiKey = async (integrationId: string) => {
    const apiKey = apiKeys[integrationId]?.trim();
    if (!apiKey) {
      toast({
        title: "API Key Required",
        description: "Please enter an API key before saving.",
        variant: "destructive",
      });
      return;
    }

    setIsSaving((prev) => ({ ...prev, [integrationId]: true }));
    const metadata = integrationMetadata[integrationId];
    saveMutation.mutate({
      integrationId,
      config: {
        name: metadata?.name || integrationId,
        apiKey: apiKey,
        connected: true,
      },
    });
  };

  const toggleShowApiKey = (integrationId: string) => {
    setShowApiKeys((prev) => ({ ...prev, [integrationId]: !prev[integrationId] }));
  };

  // Merge configs with metadata
  const integrations = integrationConfigs.map((config) => {
    const metadata = integrationMetadata[config.integrationId];
    return {
      ...config,
      name: metadata?.name || config.name,
      description: metadata?.description || "",
      icon: metadata?.icon || ImageIcon,
    };
  });

  // Add integrations that don't have configs yet
  Object.keys(integrationMetadata).forEach((id) => {
    if (!integrations.find((i) => i.integrationId === id)) {
      const metadata = integrationMetadata[id];
      integrations.push({
        id: 0,
        integrationId: id,
        name: metadata.name,
        connected: false,
        apiKey: null,
        settings: null,
        updatedAt: new Date(),
        description: metadata.description,
        icon: metadata.icon,
      } as IntegrationConfig & { description: string; icon: typeof ImageIcon });
    }
  });

  // Ensure nano integration is always present
  if (!integrations.find((i) => i.integrationId === "nano")) {
    const nanoMetadata = integrationMetadata["nano"];
    integrations.push({
      id: 0,
      integrationId: "nano",
      name: nanoMetadata.name,
      connected: false,
      apiKey: null,
      settings: null,
      updatedAt: new Date(),
      description: nanoMetadata.description,
      icon: nanoMetadata.icon,
    } as IntegrationConfig & { description: string; icon: typeof ImageIcon });
  }

  return (
    <Layout>
      <div className="min-h-screen bg-background text-foreground cyber-grid">
        <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-6 md:space-y-8">
          
          <div>
            <h1 className="text-2xl md:text-3xl font-heading font-bold text-white mb-2">Integrations</h1>
            <p className="text-muted-foreground text-sm md:text-base">Manage your connections to external AI models and social platforms.</p>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : (
            <div className="grid gap-4 md:gap-6">
              {integrations.map((item) => {
                const Icon = item.icon;
                const hasApiKey = !!item.apiKey;
                const maskedApiKey = item.apiKey ? `${item.apiKey.substring(0, 8)}...${item.apiKey.substring(item.apiKey.length - 4)}` : "";
                const showApiKey = showApiKeys[item.integrationId] || false;
                const isSavingKey = isSaving[item.integrationId] || false;
                // Show API key input for integrations that need it (nano, blotato)
                const needsApiKey = item.integrationId === "nano" || item.integrationId === "blotato";

                return (
                  <Card key={item.integrationId} className="glass-panel border-white/5 overflow-hidden">
                    <div className="flex flex-col p-4 md:p-6 gap-4 md:gap-6">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4 md:gap-6">
                        <div className="flex items-center gap-4 sm:gap-6">
                          <div className="w-12 h-12 md:w-16 md:h-16 rounded-xl bg-secondary/50 flex items-center justify-center shrink-0 border border-white/10">
                            <Icon className="w-6 h-6 md:w-8 md:h-8 text-primary" />
                          </div>
                          
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <h3 className="text-lg md:text-xl font-bold text-white">{item.name}</h3>
                              {item.connected ? (
                                <Badge variant="outline" className="bg-green-500/10 text-green-500 border-green-500/20 gap-1 text-xs">
                                  <CheckCircle2 className="w-3 h-3" /> Connected
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="bg-red-500/10 text-red-500 border-red-500/20 gap-1 text-xs">
                                  <XCircle className="w-3 h-3" /> Disconnected
                                </Badge>
                              )}
                            </div>
                            <p className="text-muted-foreground text-sm md:text-base">{item.description}</p>
                          </div>
                        </div>
                      </div>

                      {/* API Key Input for integrations that need it (nano, blotato) */}
                      {needsApiKey && (
                        <div className="border-t border-white/10 pt-4 space-y-3 mt-4">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 mb-2">
                              <Label htmlFor={`api-key-${item.integrationId}`} className="text-sm font-medium text-white">
                                {item.integrationId === "nano" ? "Google AI API Key" : item.integrationId === "blotato" ? "Blotato API Key" : "API Key"}
                              </Label>
                              <Badge variant="outline" className="text-xs bg-yellow-500/10 text-yellow-500 border-yellow-500/20">
                                {item.integrationId === "nano" ? "Required for image generation" : item.integrationId === "blotato" ? "Required for social media posting" : "Required"}
                              </Badge>
                            </div>
                            <div className="flex gap-2">
                              <div className="relative flex-1">
                                <Input
                                  id={`api-key-${item.integrationId}`}
                                  type={showApiKey ? "text" : "password"}
                                  placeholder={
                                    hasApiKey && !apiKeys[item.integrationId]
                                      ? `API key configured (${maskedApiKey})`
                                      : item.integrationId === "nano"
                                      ? "Enter your Google AI API key"
                                      : item.integrationId === "blotato"
                                      ? "Enter your Blotato API key"
                                      : "Enter your API key"
                                  }
                                  value={apiKeys[item.integrationId] || ""}
                                  onChange={(e) => setApiKeys((prev) => ({ ...prev, [item.integrationId]: e.target.value }))}
                                  className="pr-10"
                                  disabled={isSavingKey}
                                />
                                {hasApiKey && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0"
                                    onClick={() => toggleShowApiKey(item.integrationId)}
                                  >
                                    {showApiKey ? (
                                      <EyeOff className="w-4 h-4" />
                                    ) : (
                                      <Eye className="w-4 h-4" />
                                    )}
                                  </Button>
                                )}
                              </div>
                              <Button
                                onClick={() => handleSaveApiKey(item.integrationId)}
                                disabled={isSavingKey || !apiKeys[item.integrationId]?.trim()}
                                className="shrink-0"
                              >
                                {isSavingKey ? (
                                  <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Saving...
                                  </>
                                ) : (
                                  "Save"
                                )}
                              </Button>
                            </div>
                            {item.integrationId === "nano" && (
                              <p className="text-xs text-muted-foreground">
                                Get your API key from{" "}
                                <a
                                  href="https://aistudio.google.com/app/apikey"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline"
                                >
                                  Google AI Studio
                                </a>
                              </p>
                            )}
                            {item.integrationId === "blotato" && (
                              <p className="text-xs text-muted-foreground">
                                Get your API key from{" "}
                                <a
                                  href="https://my.blotato.com/settings/api"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline"
                                >
                                  Blotato Settings
                                </a>
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
          
          <Card className="bg-accent/5 border-accent/20">
            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-white text-lg">Need API Access?</h4>
                  <p className="text-muted-foreground text-sm">Find your API keys in your provider settings dashboards.</p>
                </div>
                <div className="flex gap-2">
                   <Button variant="link" className="text-accent h-auto p-0" onClick={() => window.open('https://my.blotato.com/settings/api', '_blank')}>
                    Open Blotato Settings
                   </Button>
                </div>
              </div>
            </CardContent>
          </Card>

        </div>
      </div>
    </Layout>
  );
}
