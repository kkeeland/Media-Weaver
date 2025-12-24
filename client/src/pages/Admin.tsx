import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminLogin, adminLogout, getAdminMe, getApiCallLogs, getApiCallStats, type ApiCallLog, type ApiCallStats } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { LogOut, DollarSign, Activity, TrendingUp, ExternalLink, Calendar } from "lucide-react";
import { format } from "date-fns";

export default function Admin() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [selectedService, setSelectedService] = useState<string>("all");
  const [dateRange, setDateRange] = useState<"7d" | "30d" | "all">("30d");
  const queryClient = useQueryClient();

  // Check authentication status
  const { data: authData, isLoading: authLoading } = useQuery({
    queryKey: ["admin-me"],
    queryFn: getAdminMe,
    retry: false,
  });

  // Fetch API call logs
  const { data: logs = [], isLoading: logsLoading } = useQuery<ApiCallLog[]>({
    queryKey: ["api-call-logs", selectedService, dateRange],
    queryFn: () => {
      const now = new Date();
      const startDate = dateRange === "7d" 
        ? new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
        : dateRange === "30d"
        ? new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
        : undefined;
      
      return getApiCallLogs({
        service: selectedService === "all" ? undefined : selectedService,
        startDate,
        limit: 100,
      });
    },
    enabled: !!authData?.authenticated,
  });

  // Fetch stats
  const { data: stats, isLoading: statsLoading } = useQuery<ApiCallStats>({
    queryKey: ["api-call-stats", selectedService, dateRange],
    queryFn: () => {
      const now = new Date();
      const startDate = dateRange === "7d" 
        ? new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
        : dateRange === "30d"
        ? new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
        : undefined;
      
      return getApiCallStats({
        service: selectedService === "all" ? undefined : selectedService,
        startDate,
      });
    },
    enabled: !!authData?.authenticated,
  });

  const loginMutation = useMutation({
    mutationFn: () => adminLogin(username, password),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-me"] });
      queryClient.invalidateQueries({ queryKey: ["api-call-logs"] });
      queryClient.invalidateQueries({ queryKey: ["api-call-stats"] });
      toast.success("Logged in successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Login failed");
    },
  });

  const logoutMutation = useMutation({
    mutationFn: adminLogout,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-me"] });
      toast.success("Logged out successfully");
    },
  });

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      toast.error("Please enter username and password");
      return;
    }
    loginMutation.mutate();
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (!authData?.authenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md glass-panel border-white/5">
          <CardHeader>
            <CardTitle className="text-2xl font-bold text-white">Admin Login</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="bg-card border-white/10"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="bg-card border-white/10"
                />
              </div>
              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? "Logging in..." : "Login"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-4xl font-heading font-bold text-white mb-2">Admin Dashboard</h1>
            <p className="text-muted-foreground text-sm md:text-base">API Call Tracking & Cost Management</p>
          </div>
          <Button
            onClick={() => logoutMutation.mutate()}
            variant="outline"
            className="border-white/10 hover:bg-white/5"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Logout
          </Button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-4">
          <Select value={selectedService} onValueChange={setSelectedService}>
            <SelectTrigger className="w-[180px] bg-card border-white/10">
              <SelectValue placeholder="Service" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Services</SelectItem>
              <SelectItem value="gemini-image">Gemini Image</SelectItem>
              <SelectItem value="gemini-text">Gemini Text</SelectItem>
              <SelectItem value="veo">Veo Video</SelectItem>
            </SelectContent>
          </Select>
          <Select value={dateRange} onValueChange={(v: "7d" | "30d" | "all") => setDateRange(v)}>
            <SelectTrigger className="w-[180px] bg-card border-white/10">
              <SelectValue placeholder="Date Range" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">Last 7 days</SelectItem>
              <SelectItem value="30d">Last 30 days</SelectItem>
              <SelectItem value="all">All time</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <Card className="glass-panel border-white/5">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Cost</CardTitle>
              <DollarSign className="w-4 h-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-white">
                ${statsLoading ? "..." : stats?.totalCost.toFixed(2) || "0.00"}
              </div>
              <p className="text-xs text-muted-foreground mt-1">USD</p>
            </CardContent>
          </Card>

          <Card className="glass-panel border-white/5">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Calls</CardTitle>
              <Activity className="w-4 h-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-white">
                {statsLoading ? "..." : stats?.callCount || 0}
              </div>
              <p className="text-xs text-muted-foreground mt-1">API requests</p>
            </CardContent>
          </Card>

          <Card className="glass-panel border-white/5">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Avg Cost/Call</CardTitle>
              <TrendingUp className="w-4 h-4 text-blue-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-white">
                {statsLoading || !stats?.callCount
                  ? "..."
                  : `$${((stats.totalCost || 0) / stats.callCount).toFixed(4)}`}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Per request</p>
            </CardContent>
          </Card>
        </div>

        {/* Service Breakdown */}
        {stats && Object.keys(stats.byService).length > 0 && (
          <Card className="glass-panel border-white/5">
            <CardHeader>
              <CardTitle className="text-lg font-semibold text-white">Cost by Service</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {Object.entries(stats.byService).map(([service, data]) => (
                  <div key={service} className="flex items-center justify-between p-2 rounded bg-white/5">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="border-white/10">
                        {service}
                      </Badge>
                      <span className="text-sm text-muted-foreground">{data.count} calls</span>
                    </div>
                    <span className="text-sm font-medium text-white">${data.cost.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* API Calls Table */}
        <Card className="glass-panel border-white/5">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-white">Recent API Calls</CardTitle>
          </CardHeader>
          <CardContent>
            {logsLoading ? (
              <div className="text-center py-8 text-muted-foreground">Loading...</div>
            ) : logs.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">No API calls found</div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-white/10">
                      <TableHead className="text-white">Timestamp</TableHead>
                      <TableHead className="text-white">Service</TableHead>
                      <TableHead className="text-white">Model</TableHead>
                      <TableHead className="text-white">Endpoint</TableHead>
                      <TableHead className="text-white">Status</TableHead>
                      <TableHead className="text-white">Cost</TableHead>
                      <TableHead className="text-white">Docs</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.map((log) => (
                      <TableRow key={log.id} className="border-white/10">
                        <TableCell className="text-muted-foreground">
                          {format(new Date(log.createdAt), "MMM d, yyyy HH:mm:ss")}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="border-white/10">
                            {log.service}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">{log.model}</TableCell>
                        <TableCell className="text-muted-foreground text-sm font-mono">
                          {log.endpoint}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={log.responseStatus && log.responseStatus < 400 ? "default" : "destructive"}
                          >
                            {log.responseStatus || "N/A"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium text-white">${parseFloat(log.cost).toFixed(4)}</TableCell>
                        <TableCell>
                          {log.pricingDocUrl && (
                            <a
                              href={log.pricingDocUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:text-primary/80"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

