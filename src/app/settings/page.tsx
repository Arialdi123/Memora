"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  HardDrive,
  Palette,
  Sliders,
  KeyRound,
  Check,
  LogOut,
} from "lucide-react";
import { ASPECT_RATIO_PRESETS } from "@/lib/constants/media";
import { formatBytes } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { useTheme, type ThemeMode } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/app-shell";

interface SettingsPayload {
  account: { id: string; email: string; displayName: string | null };
  settings: {
    defaultLayout: "MASONRY" | "GRID" | "ORIGINAL";
    defaultAspectRatio: string;
    defaultFitMode: "FIT" | "FILL";
    thumbnailSize: "SMALL" | "MEDIUM" | "LARGE";
    defaultSort: "NEWEST" | "OLDEST" | "LARGEST" | "SMALLEST";
    theme: ThemeMode;
  };
  storage: {
    totalBytes: number;
    photoBytes: number;
    videoBytes: number;
    totalItems: number;
    photoCount: number;
    videoCount: number;
    quotaBytes: number | null;
  };
}

export default function SettingsPage() {
  const router = useRouter();
  const { setTheme } = useTheme();

  const [data, setData] = useState<SettingsPayload | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [defaultLayout, setDefaultLayout] = useState<"MASONRY" | "GRID" | "ORIGINAL">("ORIGINAL");
  const [defaultAspectRatio, setDefaultAspectRatio] = useState("ORIGINAL");
  const [defaultFitMode, setDefaultFitMode] = useState<"FIT" | "FILL">("FIT");
  const [thumbnailSize, setThumbnailSize] = useState<"SMALL" | "MEDIUM" | "LARGE">("MEDIUM");
  const [defaultSort, setDefaultSort] = useState<"NEWEST" | "OLDEST" | "LARGEST" | "SMALLEST">("NEWEST");
  const [themePref, setThemePref] = useState<ThemeMode>("SYSTEM");
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  // Password change
  const [newPassword, setNewPassword] = useState("");
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: SettingsPayload | null) => {
        if (json) {
          setData(json);
          setDisplayName(json.account.displayName || "");
          setDefaultLayout(json.settings.defaultLayout);
          setDefaultAspectRatio(json.settings.defaultAspectRatio);
          setDefaultFitMode(json.settings.defaultFitMode);
          setThumbnailSize(json.settings.thumbnailSize);
          setDefaultSort(json.settings.defaultSort);
          setThemePref(json.settings.theme);
          setTheme(json.settings.theme);
        }
      })
      .catch(() => {});
  }, [setTheme]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedToast(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          defaultLayout,
          defaultAspectRatio,
          defaultFitMode,
          thumbnailSize,
          defaultSort,
          theme: themePref,
        }),
      });
      if (res.ok) {
        setTheme(themePref);
        setSavedToast(true);
        window.setTimeout(() => setSavedToast(false), 2500);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setPasswordMsg(null);
    if (newPassword.length < 8) {
      setPasswordMsg("Password must be at least 8 characters.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setPasswordMsg(error.message);
    } else {
      setNewPassword("");
      setPasswordMsg("Password updated successfully.");
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const quotaPct =
    data?.storage.quotaBytes && data.storage.quotaBytes > 0
      ? Math.min(
          100,
          Math.round((data.storage.totalBytes / data.storage.quotaBytes) * 100)
        )
      : null;

  return (
    <AppShell ownerEmail={data?.account.email}>
      <div className="max-w-3xl space-y-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Manage your private archive, gallery defaults, and storage
          </p>
        </div>

        {/* Privacy & Account Status */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[var(--accent)] mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold">Single-Owner Private Archive</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Signed in as {data?.account.email || "Owner"}. Public registration, social feeds, and public links are disabled.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={handleSignOut}>
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </Button>
        </section>

        {/* Storage Breakdown */}
        {data && (
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="text-sm font-semibold">Cloud Storage</h2>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Total Used</span>
                <span className="font-medium">
                  {formatBytes(data.storage.totalBytes)}
                  {data.storage.quotaBytes
                    ? ` of ${formatBytes(data.storage.quotaBytes)}`
                    : ""}
                </span>
              </div>
              {quotaPct !== null && (
                <div className="h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent)] rounded-full"
                    style={{ width: `${quotaPct}%` }}
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
              <div className="rounded-xl bg-[var(--bg-app)] p-3 border border-[var(--border)]">
                <span className="text-[var(--text-secondary)] block">Photos</span>
                <span className="font-semibold text-sm mt-0.5 block">
                  {data.storage.photoCount} ({formatBytes(data.storage.photoBytes)})
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bg-app)] p-3 border border-[var(--border)]">
                <span className="text-[var(--text-secondary)] block">Videos</span>
                <span className="font-semibold text-sm mt-0.5 block">
                  {data.storage.videoCount} ({formatBytes(data.storage.videoBytes)})
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bg-app)] p-3 border border-[var(--border)]">
                <span className="text-[var(--text-secondary)] block">Total Items</span>
                <span className="font-semibold text-sm mt-0.5 block">
                  {data.storage.totalItems}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--bg-app)] p-3 border border-[var(--border)]">
                <span className="text-[var(--text-secondary)] block">Bucket Privacy</span>
                <span className="font-semibold text-sm mt-0.5 block text-[var(--accent)]">
                  Private Only
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Gallery & Theme Preferences */}
        <form
          onSubmit={handleSaveSettings}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-5"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold">Gallery & Appearance</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[var(--text-secondary)] mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-sm"
              />
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1.5">
                Theme
              </label>
              <div className="flex items-center gap-2">
                {(["LIGHT", "DARK", "SYSTEM"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setThemePref(t);
                      setTheme(t);
                    }}
                    className={`flex-1 h-10 rounded-xl border text-xs font-medium cursor-pointer ${
                      themePref === t
                        ? "bg-[var(--text-primary)] text-[var(--bg-app)] border-transparent"
                        : "bg-[var(--bg-app)] border-[var(--border)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Palette className="w-3.5 h-3.5 inline mr-1" />
                    {t === "LIGHT" ? "Light" : t === "DARK" ? "Dark" : "System"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1.5">
                Default Gallery Layout
              </label>
              <select
                value={defaultLayout}
                onChange={(e) =>
                  setDefaultLayout(e.target.value as typeof defaultLayout)
                }
                className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-sm"
              >
                <option value="ORIGINAL">Original Ratio</option>
                <option value="MASONRY">Masonry</option>
                <option value="GRID">Uniform Grid</option>
              </select>
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1.5">
                Default Aspect Ratio
              </label>
              <select
                value={defaultAspectRatio}
                onChange={(e) => setDefaultAspectRatio(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-sm"
              >
                {ASPECT_RATIO_PRESETS.filter((p) => p.id !== "CUSTOM").map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1.5">
                Default Fit / Fill Mode
              </label>
              <select
                value={defaultFitMode}
                onChange={(e) =>
                  setDefaultFitMode(e.target.value as typeof defaultFitMode)
                }
                className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-sm"
              >
                <option value="FIT">Fit (Preserve full frame)</option>
                <option value="FILL">Fill (Edge-to-edge)</option>
              </select>
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1.5">
                Default Sorting
              </label>
              <select
                value={defaultSort}
                onChange={(e) =>
                  setDefaultSort(e.target.value as typeof defaultSort)
                }
                className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-sm"
              >
                <option value="NEWEST">Newest First</option>
                <option value="OLDEST">Oldest First</option>
                <option value="LARGEST">Largest File</option>
                <option value="SMALLEST">Smallest File</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedToast ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-[var(--accent)]">
                <Check className="w-4 h-4" />
                Preferences saved
              </span>
            ) : (
              <span />
            )}
            <Button type="submit" variant="accent" disabled={saving}>
              {saving ? "Saving..." : "Save Preferences"}
            </Button>
          </div>
        </form>

        {/* Password Change */}
        <form
          onSubmit={handlePasswordChange}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold">Change Password</h2>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 characters)"
              className="flex-1 h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-sm"
            />
            <Button type="submit" variant="outline">
              Update Password
            </Button>
          </div>
          {passwordMsg && (
            <p className="text-xs text-[var(--text-secondary)]">{passwordMsg}</p>
          )}
        </form>
      </div>
    </AppShell>
  );
}
