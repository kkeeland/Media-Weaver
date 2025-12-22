import { useState } from "react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { 
  LayoutDashboard, 
  Palette, 
  Settings, 
  Zap, 
  LogOut,
  Database,
  Images,
  Menu,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import logo from "@assets/generated_images/adaptaphoria_abstract_logo_icon.png";

const links = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/studio", label: "Studio", icon: Palette },
  { href: "/gallery", label: "Gallery", icon: Images },
  { href: "/assets", label: "Asset Database", icon: Database },
  { href: "/integrations", label: "Integrations", icon: Zap },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function MobileNav() {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);

  return (
    <div className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-sidebar border-b border-border px-4 py-3 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <img src={logo} alt="Adaptaphoria" className="w-8 h-8 rounded-md" />
        <span className="font-heading font-bold text-lg tracking-tight text-white">
          Adaptaphoria
        </span>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="text-white" data-testid="button-mobile-menu">
            <Menu className="w-6 h-6" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72 bg-sidebar border-r border-border p-0">
          <div className="p-6 flex items-center gap-3 border-b border-border">
            <img src={logo} alt="Adaptaphoria" className="w-8 h-8 rounded-md" />
            <span className="font-heading font-bold text-xl tracking-tight text-white">
              Adaptaphoria
            </span>
          </div>

          <nav className="flex-1 px-4 py-6 space-y-2">
            {links.map((link) => {
              const isActive = location === link.href;
              return (
                <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>
                  <div
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 rounded-lg transition-all cursor-pointer group",
                      isActive
                        ? "bg-primary/10 text-primary border border-primary/20"
                        : "text-muted-foreground hover:text-white hover:bg-white/5"
                    )}
                  >
                    <link.icon className={cn("w-5 h-5", isActive ? "text-primary" : "text-muted-foreground group-hover:text-white")} />
                    <span className="font-medium">{link.label}</span>
                  </div>
                </Link>
              );
            })}
          </nav>

          <div className="p-4 border-t border-border mt-auto">
            <div className="flex items-center gap-3 px-4 py-3 text-muted-foreground hover:text-white cursor-pointer transition-colors">
              <LogOut className="w-5 h-5" />
              <span className="font-medium">Log Out</span>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
