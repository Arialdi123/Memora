"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Images,
  Camera,
  FolderHeart,
  Heart,
  Upload,
  Settings,
  LogOut,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";

interface AppShellProps {
  children: React.ReactNode;
  ownerEmail?: string;
}

const DESKTOP_NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/timeline", label: "Timeline", icon: Images },
  { href: "/upload", label: "Upload", icon: Upload },
  { href: "/capture", label: "Capture", icon: Camera },
  { href: "/albums", label: "Albums", icon: FolderHeart },
  { href: "/favorites", label: "Favorites", icon: Heart },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children, ownerEmail }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-[var(--border)] bg-[var(--surface)] px-4 py-6">
        <Link href="/" className="flex items-center gap-2.5 px-2 mb-8">
          <div className="w-8 h-8 rounded-xl bg-[var(--bg-app)] border border-[var(--border)] flex items-center justify-center">
            <Lock className="w-4 h-4 text-[var(--accent)]" />
          </div>
          <div>
            <span className="text-base font-semibold tracking-tight block leading-none">
              MEMORA
            </span>
            <span className="text-[11px] text-[var(--text-secondary)]">
              Private Archive
            </span>
          </div>
        </Link>

        <nav className="flex-1 space-y-1">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                  active
                    ? "bg-[var(--bg-app)] text-[var(--text-primary)] border border-[var(--border)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
                )}
              >
                <Icon
                  className={cn(
                    "w-4 h-4",
                    active ? "text-[var(--accent)]" : "text-current"
                  )}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[var(--border)] space-y-2">
          {ownerEmail && (
            <p className="px-3 text-xs text-[var(--text-secondary)] truncate">
              {ownerEmail}
            </p>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:pl-60 pb-24 md:pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--surface)]/95 backdrop-blur-md border-t border-[var(--border)] px-2 py-2 flex items-center justify-around">
        <Link
          href="/"
          className={cn(
            "flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[11px]",
            pathname === "/"
              ? "text-[var(--text-primary)] font-medium"
              : "text-[var(--text-secondary)]"
          )}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </Link>
        <Link
          href="/timeline"
          className={cn(
            "flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[11px]",
            pathname.startsWith("/timeline")
              ? "text-[var(--text-primary)] font-medium"
              : "text-[var(--text-secondary)]"
          )}
        >
          <Images className="w-5 h-5" />
          <span>Timeline</span>
        </Link>
        <Link
          href="/capture"
          className="flex items-center justify-center w-12 h-12 -mt-5 rounded-full bg-[var(--accent)] text-white shadow-md"
          aria-label="Instant Capture"
        >
          <Camera className="w-5 h-5" />
        </Link>
        <Link
          href="/albums"
          className={cn(
            "flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[11px]",
            pathname.startsWith("/albums")
              ? "text-[var(--text-primary)] font-medium"
              : "text-[var(--text-secondary)]"
          )}
        >
          <FolderHeart className="w-5 h-5" />
          <span>Albums</span>
        </Link>
        <Link
          href="/settings"
          className={cn(
            "flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[11px]",
            pathname.startsWith("/settings")
              ? "text-[var(--text-primary)] font-medium"
              : "text-[var(--text-secondary)]"
          )}
        >
          <Settings className="w-5 h-5" />
          <span>Profile</span>
        </Link>
      </nav>
    </div>
  );
}
