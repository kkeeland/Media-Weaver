import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { 
  LayoutDashboard, 
  Palette, 
  Settings, 
  Zap, 
  LogOut,
  Layers,
  Database,
  Images,
  Calendar as CalendarIcon
} from "lucide-react";
import logo from "@assets/generated_images/adaptaphoria_abstract_logo_icon.png";

export function Sidebar() {
  const [location] = useLocation();

  const links = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/studio", label: "Studio", icon: Palette },
    { href: "/gallery", label: "Gallery", icon: Images },
    { href: "/calendar", label: "Calendar", icon: CalendarIcon },
    { href: "/assets", label: "Asset Database", icon: Database },
    { href: "/integrations", label: "Integrations", icon: Zap },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="w-64 h-screen border-r bg-sidebar hidden lg:flex flex-col fixed left-0 top-0 z-50">
      <div className="p-6 flex items-center gap-3">
        <img src={logo} alt="Adaptaphoria" className="w-8 h-8 rounded-md" />
        <span className="font-heading font-bold text-xl tracking-tight text-white">
          Adaptaphoria
        </span>
      </div>

      <nav className="flex-1 px-4 py-6 space-y-2">
        {links.map((link) => {
          const isActive = location === link.href;
          return (
            <Link key={link.href} href={link.href}>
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

      <div className="p-4 border-t border-border">
        <div className="flex items-center gap-3 px-4 py-3 text-muted-foreground hover:text-white cursor-pointer transition-colors">
          <LogOut className="w-5 h-5" />
          <span className="font-medium">Log Out</span>
        </div>
      </div>
    </div>
  );
}
