import { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { MobileNav } from "./MobileNav";

interface LayoutProps {
  children: ReactNode;
  noPadding?: boolean;
}

export function Layout({ children, noPadding }: LayoutProps) {
  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <MobileNav />
      <main className={noPadding ? "lg:ml-64 pt-14 lg:pt-0" : "lg:ml-64 pt-14 lg:pt-0 min-h-screen"}>
        {children}
      </main>
    </div>
  );
}
