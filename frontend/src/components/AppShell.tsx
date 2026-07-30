import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useTheme } from "next-themes";
import {
  FolderOpen,
  LayoutDashboard,
  Moon,
  PenLine,
  Settings,
  Sun,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/profile", label: "Candidate Profile", icon: User },
  { to: "/applications/new", label: "Resume + Cover Letter", icon: PenLine },
  { to: "/applications", label: "Saved Applications", icon: FolderOpen },
  { to: "/settings", label: "Settings", icon: Settings },
];

/** Shared chrome: brand, primary navigation and the theme toggle. */
export function AppShell() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border/50 bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-4 px-4 py-3 sm:px-6">
          <NavLink to="/dashboard" className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="CoverCraft"
              className="h-9 w-9 rounded-lg object-contain"
            />
            <div className="leading-tight">
              <div className="font-display text-lg font-semibold tracking-tight">
                CoverCraft
              </div>
              <div className="text-[11px] text-muted-foreground">
                Application Pack Builder
              </div>
            </div>
          </NavLink>

          <nav className="order-3 flex w-full flex-wrap items-center gap-1 sm:order-2 sm:w-auto sm:flex-1">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/" || to === "/applications"}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                    // A solid fill is the only variant that stays legible in both
                    // themes: accent-foreground is near-black, so pairing it with a
                    // 15%-opacity accent wash left the label unreadable in dark mode.
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </NavLink>
            ))}
          </nav>

          {mounted && (
            <Button
              variant="ghost"
              size="icon"
              className="order-2 ml-auto h-9 w-9 sm:order-3"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6">
        <Outlet />
      </main>

      <footer className="pb-6 text-center text-[11px] text-muted-foreground/70">
        © 2026 Bernardino Lintang. All rights reserved.
      </footer>
    </div>
  );
}
