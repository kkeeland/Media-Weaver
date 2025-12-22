import { Sidebar } from "@/components/layout/Sidebar";
import { integrations } from "@/lib/mockData";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Integrations() {
  const { toast } = useToast();
  const [integrationList, setIntegrationList] = useState(integrations);

  const toggleIntegration = (id: string) => {
    setIntegrationList(prev => prev.map(item => {
      if (item.id === id) {
        const newState = !item.connected;
        toast({
          title: newState ? "Integration Connected" : "Integration Disconnected",
          description: `${item.name} has been ${newState ? 'enabled' : 'disabled'}.`,
        });
        return { ...item, connected: newState };
      }
      return item;
    }));
  };

  return (
    <div className="min-h-screen bg-background text-foreground cyber-grid">
      <Sidebar />
      
      <main className="pl-64">
        <div className="p-8 max-w-4xl mx-auto space-y-8">
          
          <div>
            <h1 className="text-3xl font-heading font-bold text-white mb-2">Integrations</h1>
            <p className="text-muted-foreground">Manage your connections to external AI models and social platforms.</p>
          </div>

          <div className="grid gap-6">
            {integrationList.map((item) => (
              <Card key={item.id} className="glass-panel border-white/5 overflow-hidden">
                <div className="flex items-center p-6 gap-6">
                  <div className="w-16 h-16 rounded-xl bg-secondary/50 flex items-center justify-center shrink-0 border border-white/10">
                    <item.icon className="w-8 h-8 text-primary" />
                  </div>
                  
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="text-xl font-bold text-white">{item.name}</h3>
                      {item.connected ? (
                        <Badge variant="outline" className="bg-green-500/10 text-green-500 border-green-500/20 gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Connected
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-red-500/10 text-red-500 border-red-500/20 gap-1">
                          <XCircle className="w-3 h-3" /> Disconnected
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground">{item.description}</p>
                  </div>

                  <div className="flex items-center gap-4">
                    {item.id === 'blotato' && (
                       <Button variant="outline" className="border-primary/20 hover:bg-primary/10 text-primary">
                         Settings
                       </Button>
                    )}
                    <Switch 
                      checked={item.connected}
                      onCheckedChange={() => toggleIntegration(item.id)}
                    />
                  </div>
                </div>
              </Card>
            ))}
          </div>
          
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
      </main>
    </div>
  );
}
