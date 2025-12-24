import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/layout/Layout";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { format, startOfMonth, endOfMonth, isSameDay, addMonths, subMonths, setHours, setMinutes } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { getScheduledPosts, deleteScheduledPost, createScheduledPost, getBlotatoAccounts, updateScheduledPost } from "@/lib/api";
import { normalizeImageUrl } from "@/lib/imageUtils";
import { ChevronLeft, ChevronRight, Image as ImageIcon, Calendar as CalendarIcon, Loader2 } from "lucide-react";
import type { ScheduledPost } from "@shared/schema";
import type { BlotatoAccount } from "@/lib/api";

export default function Calendar() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [draggedOverDate, setDraggedOverDate] = useState<Date | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dropTargetDate, setDropTargetDate] = useState<Date | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<ScheduledPost | null>(null);
  const [modalImageUrl, setModalImageUrl] = useState<string>("");
  const [modalRenderId, setModalRenderId] = useState<number | null>(null);
  const [modalDate, setModalDate] = useState<Date>(new Date());
  const [modalTime, setModalTime] = useState<string>("09:00");
  const [modalContent, setModalContent] = useState<string>("");
  const [selectedNetworks, setSelectedNetworks] = useState<string[]>([]);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Calculate date range for current month view
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);

  // Fetch scheduled posts for the visible month
  const { data: scheduledPosts = [], isLoading } = useQuery<ScheduledPost[]>({
    queryKey: ["scheduled-posts", format(monthStart, "yyyy-MM-dd"), format(monthEnd, "yyyy-MM-dd")],
    queryFn: () => getScheduledPosts({
      startDate: monthStart.toISOString(),
      endDate: monthEnd.toISOString(),
    }),
  });

  // Fetch Blotato accounts
  const { data: blotatoAccountsData } = useQuery<{ accounts: BlotatoAccount[] }>({
    queryKey: ["blotato-accounts"],
    queryFn: async () => {
      const result = await getBlotatoAccounts();
      return { accounts: result.accounts || [] };
    },
    retry: false,
  });

  const blotatoAccounts = blotatoAccountsData?.accounts || [];

  // Listen for drag-and-drop events
  useEffect(() => {
    const handleOpenModal = (event: Event) => {
      const customEvent = event as CustomEvent;
      const { imageUrl, renderId, prompt, selectedDate } = customEvent.detail;
      setModalImageUrl(imageUrl);
      setModalRenderId(renderId);
      setModalContent(prompt || "");
      setModalDate(selectedDate || new Date());
      setSelectedPost(null);
      setSelectedNetworks([]);
      setIsModalOpen(true);
    };

    window.addEventListener("open-schedule-modal", handleOpenModal);
    return () => {
      window.removeEventListener("open-schedule-modal", handleOpenModal);
    };
  }, []);

  const createMutation = useMutation({
    mutationFn: createScheduledPost,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scheduled-posts"] });
      toast({ title: "Post scheduled successfully!" });
      setIsModalOpen(false);
      resetModal();
    },
    onError: (error: Error) => {
      toast({ title: "Failed to schedule post", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<ScheduledPost> }) => updateScheduledPost(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scheduled-posts"] });
      toast({ title: "Post updated successfully!" });
      setIsModalOpen(false);
      resetModal();
    },
    onError: (error: Error) => {
      toast({ title: "Failed to update post", description: error.message, variant: "destructive" });
    },
  });

  const resetModal = () => {
    setSelectedPost(null);
    setModalImageUrl("");
    setModalRenderId(null);
    setModalContent("");
    setModalDate(new Date());
    setModalTime("09:00");
    setSelectedNetworks([]);
  };

  const handleSave = () => {
    if (!modalImageUrl) {
      toast({ title: "Image is required", variant: "destructive" });
      return;
    }

    if (selectedNetworks.length === 0) {
      toast({ title: "Please select at least one network", variant: "destructive" });
      return;
    }

    // Combine date and time
    const [hours, minutes] = modalTime.split(":").map(Number);
    const scheduledDateTime = setMinutes(setHours(modalDate, hours), minutes);

    if (scheduledDateTime < new Date()) {
      toast({ title: "Scheduled time must be in the future", variant: "destructive" });
      return;
    }

    if (selectedPost) {
      // Update existing post
      updateMutation.mutate({
        id: selectedPost.id,
        data: {
          imageUrl: modalImageUrl,
          content: modalContent,
          scheduledAt: scheduledDateTime,
          networks: selectedNetworks,
          renderId: modalRenderId || undefined,
        },
      });
    } else {
      // Create new post
      createMutation.mutate({
        imageUrl: modalImageUrl,
        content: modalContent,
        scheduledAt: scheduledDateTime,
        networks: selectedNetworks,
        renderId: modalRenderId || undefined,
        status: "draft", // Will be changed to "scheduled" when sent to Blotato
      });
    }
  };

  const handleEditPost = (post: ScheduledPost) => {
    setSelectedPost(post);
    setModalImageUrl(post.imageUrl);
    setModalRenderId(post.renderId || null);
    setModalContent(post.content || "");
    setModalDate(new Date(post.scheduledAt));
    const postDate = new Date(post.scheduledAt);
    setModalTime(`${String(postDate.getHours()).padStart(2, "0")}:${String(postDate.getMinutes()).padStart(2, "0")}`);
    setSelectedNetworks(post.networks || []);
    setIsModalOpen(true);
  };

  const deleteMutation = useMutation({
    mutationFn: deleteScheduledPost,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scheduled-posts"] });
      toast({ title: "Scheduled post deleted" });
    },
    onError: () => {
      toast({ title: "Failed to delete post", variant: "destructive" });
    },
  });

  // Group posts by date for easy lookup
  const postsByDate = useMemo(() => {
    const grouped: Record<string, ScheduledPost[]> = {};
    scheduledPosts.forEach((post) => {
      const dateKey = format(new Date(post.scheduledAt), "yyyy-MM-dd");
      if (!grouped[dateKey]) {
        grouped[dateKey] = [];
      }
      grouped[dateKey].push(post);
    });
    return grouped;
  }, [scheduledPosts]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "draft":
        return "bg-gray-500/20 text-gray-400 border-gray-500/20";
      case "scheduled":
        return "bg-blue-500/20 text-blue-400 border-blue-500/20";
      case "published":
        return "bg-green-500/20 text-green-400 border-green-500/20";
      case "failed":
        return "bg-red-500/20 text-red-400 border-red-500/20";
      default:
        return "bg-gray-500/20 text-gray-400 border-gray-500/20";
    }
  };

  const goToPreviousMonth = () => {
    setCurrentMonth(subMonths(currentMonth, 1));
  };

  const goToNextMonth = () => {
    setCurrentMonth(addMonths(currentMonth, 1));
  };

  const goToToday = () => {
    setCurrentMonth(new Date());
  };

  // Custom day renderer to show posts
  const renderDay = (date: Date) => {
    const dateKey = format(date, "yyyy-MM-dd");
    const dayPosts = postsByDate[dateKey] || [];
    const isToday = isSameDay(date, new Date());

    return (
      <div className="relative h-full w-full flex flex-col">
        <div className={`text-center ${isToday ? "font-bold text-primary" : ""}`}>
          {format(date, "d")}
        </div>
        {dayPosts.length > 0 && (
          <div className="flex flex-col gap-1 mt-1">
            {dayPosts.slice(0, 2).map((post) => (
              <div
                key={post.id}
                className={`text-xs px-1 py-0.5 rounded truncate border ${getStatusColor(post.status)}`}
                title={post.content || "Scheduled post"}
              >
                {post.content ? post.content.substring(0, 15) + (post.content.length > 15 ? "..." : "") : "Post"}
              </div>
            ))}
            {dayPosts.length > 2 && (
              <div className="text-xs text-muted-foreground text-center">
                +{dayPosts.length - 2} more
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <Layout>
      <div className="min-h-screen bg-background p-4 md:p-8">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 md:mb-8">
            <div>
              <h1 className="text-2xl md:text-3xl font-heading font-bold text-white">
                Content Calendar
              </h1>
              <p className="text-muted-foreground mt-1 text-sm md:text-base">
                Schedule and manage your social media posts
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={goToToday} size="sm">
                Today
              </Button>
              <Button variant="outline" onClick={goToPreviousMonth} size="icon">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button variant="outline" onClick={goToNextMonth} size="icon">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Calendar and Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Calendar */}
            <div className="lg:col-span-2">
              <Card className="glass-panel border-white/5">
                <CardContent className="p-6">
                  {isLoading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className="w-6 h-6 animate-spin text-primary" />
                    </div>
                  ) : (
                    <CalendarComponent
                      mode="single"
                      month={currentMonth}
                      onMonthChange={setCurrentMonth}
                      className="w-full"
                      classNames={{
                        day: "h-20 w-full",
                      }}
                      components={{
                        Day: ({ date, ...props }) => {
                          const dateKey = format(date, "yyyy-MM-dd");
                          const dayPosts = postsByDate[dateKey] || [];
                          const isToday = isSameDay(date, new Date());

                          const isDraggedOver = draggedOverDate && isSameDay(date, draggedOverDate);
                          const isDropTarget = dropTargetDate && isSameDay(date, dropTargetDate);

                          return (
                            <div
                              {...props}
                              className={`relative flex flex-col items-start p-1 h-20 w-full border rounded transition-colors ${
                                isToday ? "bg-primary/10 border-primary/30" : "border-white/5"
                              } ${
                                isDraggedOver 
                                  ? "border-primary ring-2 ring-primary/50 bg-primary/20" 
                                  : "hover:border-primary/50"
                              } ${
                                isDropTarget ? "ring-4 ring-primary/70" : ""
                              }`}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = "copy";
                                setDraggedOverDate(date);
                                setIsDragging(true);
                              }}
                              onDragLeave={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setDraggedOverDate(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setDraggedOverDate(null);
                                setIsDragging(false);
                                
                                try {
                                  const data = JSON.parse(e.dataTransfer.getData("text/plain"));
                                  if (data.type === "gallery-image") {
                                    setDropTargetDate(date);
                                    // Will open modal in next todo
                                    setTimeout(() => {
                                      // Trigger modal opening - will be handled by post modal todo
                                      const event = new CustomEvent("open-schedule-modal", {
                                        detail: {
                                          imageUrl: data.imageUrl,
                                          renderId: data.renderId,
                                          prompt: data.prompt,
                                          selectedDate: date,
                                        },
                                      });
                                      window.dispatchEvent(event);
                                      setDropTargetDate(null);
                                    }, 100);
                                  }
                                } catch (error) {
                                  console.error("Failed to parse drag data:", error);
                                }
                              }}
                            >
                              <div className={`text-sm font-medium ${isToday ? "text-primary" : ""}`}>
                                {format(date, "d")}
                              </div>
                              <div className="flex flex-col gap-1 mt-1 flex-1 w-full overflow-hidden">
                                {dayPosts.slice(0, 2).map((post) => (
                                  <div
                                    key={post.id}
                                    className={`text-xs px-1.5 py-0.5 rounded truncate border ${getStatusColor(post.status)} cursor-pointer hover:opacity-80`}
                                    title={post.content || "Scheduled post"}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleEditPost(post);
                                    }}
                                  >
                                    {post.content ? post.content.substring(0, 20) + (post.content.length > 20 ? "..." : "") : "Post"}
                                  </div>
                                ))}
                                {dayPosts.length > 2 && (
                                  <div className="text-xs text-muted-foreground">
                                    +{dayPosts.length - 2} more
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        },
                      }}
                    />
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Sidebar - Upcoming Posts */}
            <div className="space-y-4">
              <Card className="glass-panel border-white/5">
                <CardContent className="p-4">
                  <h2 className="text-lg font-semibold text-white mb-4">Upcoming Posts</h2>
                  {isLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="w-5 h-5 animate-spin text-primary" />
                    </div>
                  ) : scheduledPosts.length === 0 ? (
                    <div className="text-center py-8">
                      <CalendarIcon className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
                      <p className="text-sm text-muted-foreground">No scheduled posts</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Drag images from Gallery to schedule
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[600px] overflow-y-auto">
                      {scheduledPosts
                        .filter((post) => post.status === "scheduled" || post.status === "draft")
                        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
                        .slice(0, 10)
                        .map((post) => (
                          <div
                            key={post.id}
                            className="flex gap-3 p-3 bg-secondary/30 rounded-lg border border-white/10 hover:border-primary/50 transition-colors cursor-pointer"
                            onClick={() => handleEditPost(post)}
                          >
                            {post.imageUrl && (
                              <img
                                src={normalizeImageUrl(post.imageUrl)}
                                alt=""
                                className="w-16 h-16 object-cover rounded border border-white/10"
                              />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <Badge
                                  variant="outline"
                                  className={`text-xs ${getStatusColor(post.status)}`}
                                >
                                  {post.status}
                                </Badge>
                                <span className="text-xs text-muted-foreground">
                                  {format(new Date(post.scheduledAt), "MMM d, h:mm a")}
                                </span>
                              </div>
                              <p className="text-sm text-white truncate">
                                {post.content || "No caption"}
                              </p>
                              {post.networks && post.networks.length > 0 && (
                                <p className="text-xs text-muted-foreground mt-1">
                                  {post.networks.join(", ")}
                                </p>
                              )}
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 shrink-0"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (confirm("Delete this scheduled post?")) {
                                  deleteMutation.mutate(post.id);
                                }
                              }}
                            >
                              ×
                            </Button>
                          </div>
                        ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Legend */}
              <Card className="glass-panel border-white/5">
                <CardContent className="p-4">
                  <h3 className="text-sm font-semibold text-white mb-3">Status Legend</h3>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`text-xs ${getStatusColor("draft")}`}>
                        Draft
                      </Badge>
                      <span className="text-xs text-muted-foreground">Not yet scheduled</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`text-xs ${getStatusColor("scheduled")}`}>
                        Scheduled
                      </Badge>
                      <span className="text-xs text-muted-foreground">Posted to Blotato</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`text-xs ${getStatusColor("published")}`}>
                        Published
                      </Badge>
                      <span className="text-xs text-muted-foreground">Live on social media</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`text-xs ${getStatusColor("failed")}`}>
                        Failed
                      </Badge>
                      <span className="text-xs text-muted-foreground">Error occurred</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>

      {/* Scheduled Post Modal */}
      <Dialog open={isModalOpen} onOpenChange={(open) => {
        setIsModalOpen(open);
        if (!open) resetModal();
      }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-card border-white/10">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">
              {selectedPost ? "Edit Scheduled Post" : "Schedule Post"}
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            {/* Image Preview */}
            {modalImageUrl && (
              <div className="flex justify-center">
                <img
                  src={normalizeImageUrl(modalImageUrl)}
                  alt="Preview"
                  className="max-w-full max-h-64 rounded-lg border border-white/10"
                />
              </div>
            )}

            {/* Date and Time */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="date">Date</Label>
                <Input
                  id="date"
                  type="date"
                  value={format(modalDate, "yyyy-MM-dd")}
                  onChange={(e) => setModalDate(new Date(e.target.value))}
                  className="bg-background/50"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="time">Time</Label>
                <Input
                  id="time"
                  type="time"
                  value={modalTime}
                  onChange={(e) => setModalTime(e.target.value)}
                  className="bg-background/50"
                />
              </div>
            </div>

            {/* Caption/Content */}
            <div className="space-y-2">
              <Label htmlFor="content">Caption</Label>
              <Textarea
                id="content"
                value={modalContent}
                onChange={(e) => setModalContent(e.target.value)}
                placeholder="Enter post caption..."
                className="bg-background/50 min-h-[100px]"
              />
            </div>

            {/* Network Selection */}
            <div className="space-y-2">
              <Label>Networks</Label>
              {blotatoAccounts.length === 0 ? (
                <div className="text-sm text-muted-foreground p-3 bg-secondary/30 rounded border border-yellow-500/20">
                  No Blotato accounts connected. Please configure your Blotato API key in Settings.
                </div>
              ) : (
                <div className="space-y-2 p-3 bg-secondary/30 rounded border border-white/10">
                  {blotatoAccounts.map((account) => (
                    <div key={account.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`network-${account.id}`}
                        checked={selectedNetworks.includes(account.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setSelectedNetworks([...selectedNetworks, account.id]);
                          } else {
                            setSelectedNetworks(selectedNetworks.filter((id) => id !== account.id));
                          }
                        }}
                      />
                      <Label
                        htmlFor={`network-${account.id}`}
                        className="text-sm font-normal cursor-pointer flex-1"
                      >
                        {account.name || account.platform || account.network || account.id}
                      </Label>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
              <Button variant="outline" onClick={() => {
                setIsModalOpen(false);
                resetModal();
              }}>
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={createMutation.isPending || updateMutation.isPending || selectedNetworks.length === 0}
              >
                {createMutation.isPending || updateMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save"
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
                                  }
                                } catch (error) {
                                  console.error("Failed to parse drag data:", error);
                                }
                              }}
                            >
                              <div className={`text-sm font-medium ${isToday ? "text-primary" : ""}`}>
                                {format(date, "d")}
                              </div>
                              <div className="flex flex-col gap-1 mt-1 flex-1 w-full overflow-hidden">
                                {dayPosts.slice(0, 2).map((post) => (
                                  <div
                                    key={post.id}
                                    className={`text-xs px-1.5 py-0.5 rounded truncate border ${getStatusColor(post.status)} cursor-pointer hover:opacity-80`}
                                    title={post.content || "Scheduled post"}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      // Will be handled in post modal todo
                                    }}
                                  >
                                    {post.content ? post.content.substring(0, 20) + (post.content.length > 20 ? "..." : "") : "Post"}
                                  </div>
                                ))}
                                {dayPosts.length > 2 && (
                                  <div className="text-xs text-muted-foreground">
                                    +{dayPosts.length - 2} more
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        },
                      }}
                    />
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Sidebar - Upcoming Posts */}
            <div className="space-y-4">
              <Card className="glass-panel border-white/5">
                <CardContent className="p-4">
                  <h2 className="text-lg font-semibold text-white mb-4">Upcoming Posts</h2>
                  {isLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="w-5 h-5 animate-spin text-primary" />
                    </div>
                  ) : scheduledPosts.length === 0 ? (
                    <div className="text-center py-8">
                      <CalendarIcon className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
                      <p className="text-sm text-muted-foreground">No scheduled posts</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Drag images from Gallery to schedule
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[600px] overflow-y-auto">
                      {scheduledPosts
                        .filter((post) => post.status === "scheduled" || post.status === "draft")
                        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
                        .slice(0, 10)
                        .map((post) => (
                          <div
                            key={post.id}
                            className="flex gap-3 p-3 bg-secondary/30 rounded-lg border border-white/10 hover:border-primary/50 transition-colors cursor-pointer"
                            onClick={() => {
                              // Will be handled in post modal todo
                            }}
                          >
                            {post.imageUrl && (
                              <img
                                src={normalizeImageUrl(post.imageUrl)}
                                alt=""
                                className="w-16 h-16 object-cover rounded border border-white/10"
                              />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <Badge
                                  variant="outline"
                                  className={`text-xs ${getStatusColor(post.status)}`}
                                >
                                  {post.status}
                                </Badge>
                                <span className="text-xs text-muted-foreground">
                                  {format(new Date(post.scheduledAt), "MMM d, h:mm a")}
                                </span>
                              </div>
                              <p className="text-sm text-white truncate">
                                {post.content || "No caption"}
                              </p>
                              {post.networks && post.networks.length > 0 && (
                                <p className="text-xs text-muted-foreground mt-1">
                                  {post.networks.join(", ")}
                                </p>
                              )}
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 shrink-0"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (confirm("Delete this scheduled post?")) {
                                  deleteMutation.mutate(post.id);
                                }
                              }}
                            >
                              ×
                            </Button>
                          </div>
                        ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Legend */}
              <Card className="glass-panel border-white/5">
                <CardContent className="p-4">
                  <h3 className="text-sm font-semibold text-white mb-3">Status Legend</h3>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`text-xs ${getStatusColor("draft")}`}>
                        Draft
                      </Badge>
                      <span className="text-xs text-muted-foreground">Not yet scheduled</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`text-xs ${getStatusColor("scheduled")}`}>
                        Scheduled
                      </Badge>
                      <span className="text-xs text-muted-foreground">Posted to Blotato</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`text-xs ${getStatusColor("published")}`}>
                        Published
                      </Badge>
                      <span className="text-xs text-muted-foreground">Live on social media</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`text-xs ${getStatusColor("failed")}`}>
                        Failed
                      </Badge>
                      <span className="text-xs text-muted-foreground">Error occurred</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

