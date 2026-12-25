"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Upload,
  Shuffle,
  CalendarHeart,
  Sparkles,
  ArrowRight,
  HardDrive,
} from "lucide-react";
import type { SerializedMedia } from "@/lib/media/serializer";
import { formatBytes, formatFullDate, getTimeGreeting } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { MediaCard } from "@/components/media-card";
import { MediaViewerModal } from "@/components/media-viewer-modal";

interface DiscoveryPayload {
  recentlyUploaded: SerializedMedia[];
  todaysMemories: SerializedMedia[];
  onThisDay: SerializedMedia[];
  randomMemory: SerializedMedia | null;
  monthlyMemories: { monthKey: string; cover: SerializedMedia }[];
  yearlyMemories: { year: number; cover: SerializedMedia }[];
  stats: {
    totalPhotos: number;
    totalVideos: number;
    totalItems: number;
    totalBytes: number;
    photoBytes: number;
    videoBytes: number;
    quotaBytes: number | null;
  };
}

export function DashboardClient() {
  const [data, setData] = useState<DiscoveryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewerItems, setViewerItems] = useState<SerializedMedia[] | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);

  async function loadDiscovery() {
    setLoading(true);
    try {
      const res = await fetch("/api/discovery");
      if (res.ok) {
        const json = (await res.json()) as DiscoveryPayload;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDiscovery();
  }, []);

  const greeting = getTimeGreeting();
  const todayLabel = formatFullDate(new Date());

  function openViewer(list: SerializedMedia[], index: number) {
    setViewerItems(list);
    setViewerIndex(index);
  }

  const quotaPct =
    data?.stats.quotaBytes && data.stats.quotaBytes > 0
      ? Math.min(100, Math.round((data.stats.totalBytes / data.stats.quotaBytes) * 100))
      : null;

  return (
    <div className="space-y-10">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">
            {todayLabel}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-1">
            {greeting}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Your moments, always within reach.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link href="/capture">
            <Button variant="accent">
              <Camera className="w-4 h-4" />
              Instant Capture
            </Button>
          </Link>
          <Link href="/upload">
            <Button variant="outline">
              <Upload className="w-4 h-4" />
              Upload
            </Button>
          </Link>
        </div>
      </header>

      {/* Calm Minimal Archive Summary Strip */}
      {data && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6 text-sm">
            <div>
              <span className="text-xs text-[var(--text-secondary)] block">Memories</span>
              <span className="font-semibold">{data.stats.totalItems}</span>
            </div>
            <div>
              <span className="text-xs text-[var(--text-secondary)] block">Photos</span>
              <span className="font-semibold">{data.stats.totalPhotos}</span>
            </div>
            <div>
              <span className="text-xs text-[var(--text-secondary)] block">Videos</span>
              <span className="font-semibold">{data.stats.totalVideos}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 min-w-[200px]">
            <HardDrive className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div className="flex-1">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[var(--text-secondary)]">Cloud Storage</span>
                <span className="font-medium">
                  {formatBytes(data.stats.totalBytes)}
                  {data.stats.quotaBytes ? ` / ${formatBytes(data.stats.quotaBytes)}` : ""}
                </span>
              </div>
              {quotaPct !== null && (
                <div className="h-1.5 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent)] rounded-full transition-all"
                    style={{ width: `${quotaPct}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[4/3] rounded-2xl bg-[var(--surface-muted)] animate-pulse"
            />
          ))}
        </div>
      ) : !data || data.stats.totalItems === 0 ? (
        <section className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center space-y-4">
          <Sparkles className="w-8 h-8 text-[var(--accent)] mx-auto" />
          <div>
            <h2 className="text-lg font-medium">Your private archive is ready</h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-md mx-auto">
              Capture a spontaneous moment or upload your favorite photos and videos. Everything is stored at original quality in your private cloud.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link href="/capture">
              <Button variant="accent">
                <Camera className="w-4 h-4" />
                Capture Now
              </Button>
            </Link>
            <Link href="/upload">
              <Button variant="outline">
                <Upload className="w-4 h-4" />
                Upload Media
              </Button>
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* On This Day & Random Memory Spotlight */}
          {(data.onThisDay.length > 0 || data.randomMemory) && (
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {data.onThisDay.length > 0 && (
                <div className="lg:col-span-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CalendarHeart className="w-4 h-4 text-[var(--accent)]" />
                      <h2 className="text-base font-semibold">On This Day</h2>
                    </div>
                    <span className="text-xs text-[var(--text-secondary)]">
                      Previous years
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {data.onThisDay.slice(0, 6).map((m, idx) => (
                      <MediaCard
                        key={m.id}
                        media={m}
                        layout="ORIGINAL"
                        onOpen={() => openViewer(data.onThisDay, idx)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {data.randomMemory && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 flex flex-col">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Shuffle className="w-4 h-4 text-[var(--accent)]" />
                      <h2 className="text-base font-semibold">Random Memory</h2>
                    </div>
                    <button
                      type="button"
                      onClick={loadDiscovery}
                      className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Shuffle
                    </button>
                  </div>
                  <div className="flex-1 flex items-center">
                    <div className="w-full">
                      <MediaCard
                        media={data.randomMemory}
                        layout="ORIGINAL"
                        onOpen={() => openViewer([data.randomMemory!], 0)}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Captured {formatFullDate(data.randomMemory.captureTimestamp)}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Today's Memories */}
          {data.todaysMemories.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Today&apos;s Memories</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {data.todaysMemories.map((m, idx) => (
                  <MediaCard
                    key={m.id}
                    media={m}
                    layout="ORIGINAL"
                    onOpen={() => openViewer(data.todaysMemories, idx)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Recently Uploaded */}
          {data.recentlyUploaded.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Recently Uploaded</h2>
                <Link
                  href="/timeline"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  Open Timeline
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 items-start">
                {data.recentlyUploaded.slice(0, 8).map((m, idx) => (
                  <MediaCard
                    key={m.id}
                    media={m}
                    layout="ORIGINAL"
                    onOpen={() => openViewer(data.recentlyUploaded, idx)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Monthly & Yearly Highlights */}
          {(data.monthlyMemories.length > 0 || data.yearlyMemories.length > 0) && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {data.monthlyMemories.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-base font-semibold">Monthly Memories</h2>
                  <div className="grid grid-cols-3 gap-3">
                    {data.monthlyMemories.map(({ monthKey, cover }) => (
                      <Link
                        key={monthKey}
                        href="/timeline"
                        className="group relative aspect-square rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface-muted)]"
                      >
                        {cover.thumbnailUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cover.thumbnailUrl}
                            alt={monthKey}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent flex items-end p-2.5">
                          <span className="text-xs font-medium text-white">
                            {monthKey}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {data.yearlyMemories.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-base font-semibold">Yearly Memories</h2>
                  <div className="grid grid-cols-3 gap-3">
                    {data.yearlyMemories.map(({ year, cover }) => (
                      <Link
                        key={year}
                        href="/timeline"
                        className="group relative aspect-square rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface-muted)]"
                      >
                        {cover.thumbnailUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cover.thumbnailUrl}
                            alt={String(year)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent flex items-end p-2.5">
                          <span className="text-xs font-medium text-white">
                            {year}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {viewerItems && (
        <MediaViewerModal
          items={viewerItems}
          initialIndex={viewerIndex}
          onClose={() => setViewerItems(null)}
          onUpdate={(updated) => {
            setViewerItems((prev) =>
              prev ? prev.map((m) => (m.id === updated.id ? updated : m)) : null
            );
          }}
          onDelete={(deletedId) => {
            setViewerItems((prev) =>
              prev ? prev.filter((m) => m.id !== deletedId) : null
            );
            loadDiscovery();
          }}
        />
      )}
    </div>
  );
}
