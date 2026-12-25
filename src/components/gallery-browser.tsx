"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  LayoutGrid,
  Columns3,
  Maximize,
  Download,
  CheckSquare,
  X,
  SlidersHorizontal,
  Loader2,
} from "lucide-react";
import type { SerializedMedia } from "@/lib/media/serializer";
import { ASPECT_RATIO_PRESETS } from "@/lib/constants/media";
import { cn, formatFullDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { MediaCard } from "@/components/media-card";
import { MediaViewerModal } from "@/components/media-viewer-modal";

interface GalleryBrowserProps {
  title: string;
  subtitle?: string;
  initialFilterFavorite?: boolean;
  albumId?: string;
  showGrouping?: boolean;
  initialLayout?: "MASONRY" | "GRID" | "ORIGINAL";
}

export function GalleryBrowser({
  title,
  subtitle,
  initialFilterFavorite = false,
  albumId,
  showGrouping = true,
  initialLayout = "ORIGINAL",
}: GalleryBrowserProps) {
  const [items, setItems] = useState<SerializedMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);

  // Filters & view state
  const [search, setSearch] = useState("");
  const [mediaType, setMediaType] = useState<"ALL" | "PHOTO" | "VIDEO">("ALL");
  const [sort, setSort] = useState<"NEWEST" | "OLDEST" | "LARGEST" | "SMALLEST">("NEWEST");
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [layout, setLayout] = useState<"MASONRY" | "GRID" | "ORIGINAL">(initialLayout);
  const [galleryRatio, setGalleryRatio] = useState("ITEM");
  const [galleryFit, setGalleryFit] = useState<"ITEM" | "FIT" | "FILL">("ITEM");
  const [showControls, setShowControls] = useState(false);

  // Selection & ZIP export
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);

  // Viewer
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const fetchMedia = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams();
        params.set("page", String(targetPage));
        params.set("limit", "40");
        params.set("sort", sort);
        if (mediaType !== "ALL") params.set("type", mediaType);
        if (initialFilterFavorite) params.set("favorite", "true");
        if (albumId) params.set("albumId", albumId);
        if (search.trim()) params.set("search", search.trim());
        if (year) params.set("year", year);
        if (month) params.set("month", month);

        const res = await fetch(`/api/media?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setItems((prev) => (append ? [...prev, ...data.items] : data.items));
          setHasMore(Boolean(data.hasMore));
          setTotal(data.total ?? 0);
          setPage(targetPage);
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [sort, mediaType, initialFilterFavorite, albumId, search, year, month]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchMedia(1, false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [fetchMedia]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleDownloadSelectedZip() {
    if (selectedIds.size === 0) return;
    setZipping(true);
    setZipError(null);
    try {
      const res = await fetch("/api/media/download-zip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaIds: Array.from(selectedIds) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setZipError(data.error || "Failed to export ZIP.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `memora-export-${selectedIds.size}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setZipping(false);
    }
  }

  async function handleToggleFavorite(media: SerializedMedia) {
    const res = await fetch(`/api/media/${media.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavorite: !media.isFavorite }),
    });
    if (res.ok) {
      const data = await res.json();
      setItems((prev) =>
        prev.map((m) => (m.id === media.id ? data.media : m))
      );
    }
  }

  // Chronological grouping by date
  const groupedItems = useMemo(() => {
    if (!showGrouping || sort === "LARGEST" || sort === "SMALLEST") {
      return [{ label: null as string | null, items }];
    }
    const groups: { label: string | null; items: SerializedMedia[] }[] = [];
    let currentLabel: string | null = null;
    let bucket: SerializedMedia[] = [];

    for (const item of items) {
      const label = formatFullDate(item.captureTimestamp);
      if (label !== currentLabel) {
        if (bucket.length > 0) {
          groups.push({ label: currentLabel, items: bucket });
        }
        currentLabel = label;
        bucket = [item];
      } else {
        bucket.push(item);
      }
    }
    if (bucket.length > 0) {
      groups.push({ label: currentLabel, items: bucket });
    }
    return groups;
  }, [items, showGrouping, sort]);

  const itemIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((m, idx) => map.set(m.id, idx));
    return map;
  }, [items]);

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 15 }, (_, i) => String(currentYear - i));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            {subtitle || `${total} archived ${total === 1 ? "memory" : "memories"}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Layout Switcher */}
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              type="button"
              onClick={() => setLayout("ORIGINAL")}
              className={cn(
                "px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer",
                layout === "ORIGINAL"
                  ? "bg-[var(--bg-app)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)]"
              )}
              title="Original Ratio Layout"
            >
              <Maximize className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Original</span>
            </button>
            <button
              type="button"
              onClick={() => setLayout("MASONRY")}
              className={cn(
                "px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer",
                layout === "MASONRY"
                  ? "bg-[var(--bg-app)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)]"
              )}
              title="Masonry Layout"
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Masonry</span>
            </button>
            <button
              type="button"
              onClick={() => setLayout("GRID")}
              className={cn(
                "px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer",
                layout === "GRID"
                  ? "bg-[var(--bg-app)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)]"
              )}
              title="Uniform Grid Layout"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Grid</span>
            </button>
          </div>

          <Button
            variant={showControls ? "primary" : "outline"}
            size="sm"
            onClick={() => setShowControls((v) => !v)}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Ratio & Filters
          </Button>

          <Button
            variant={selectionMode ? "accent" : "outline"}
            size="sm"
            onClick={() => {
              setSelectionMode((v) => !v);
              setSelectedIds(new Set());
              setZipError(null);
            }}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            {selectionMode ? "Done" : "Select"}
          </Button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search captions, filenames, or camera..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {(["ALL", "PHOTO", "VIDEO"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setMediaType(t)}
              className={cn(
                "px-3.5 h-10 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer",
                mediaType === t
                  ? "bg-[var(--text-primary)] text-[var(--bg-app)] border-transparent"
                  : "bg-[var(--surface)] border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {t === "ALL" ? "All Media" : t === "PHOTO" ? "Photos" : "Videos"}
            </button>
          ))}

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className="h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium cursor-pointer"
          >
            <option value="NEWEST">Newest First</option>
            <option value="OLDEST">Oldest First</option>
            <option value="LARGEST">Largest File</option>
            <option value="SMALLEST">Smallest File</option>
          </select>
        </div>
      </div>

      {/* Expandable Display Ratio & Date Filters */}
      {showControls && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Gallery Display Ratio
            </label>
            <select
              value={galleryRatio}
              onChange={(e) => setGalleryRatio(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-xs"
            >
              <option value="ITEM">Per-Item Setting (Default Original)</option>
              {ASPECT_RATIO_PRESETS.filter((p) => p.id !== "CUSTOM").map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Fit / Fill Mode
            </label>
            <select
              value={galleryFit}
              onChange={(e) => setGalleryFit(e.target.value as typeof galleryFit)}
              className="w-full h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-xs"
            >
              <option value="ITEM">Per-Item Setting</option>
              <option value="FIT">Fit (No Crop)</option>
              <option value="FILL">Fill (Edge-to-Edge)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Year
            </label>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-xs"
            >
              <option value="">All Years</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Month
            </label>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              disabled={!year}
              className="w-full h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-xs disabled:opacity-50"
            >
              <option value="">All Months</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={String(m)}>
                  {new Date(2025, m - 1, 1).toLocaleString("en-US", { month: "long" })}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Multi-Select Action Bar */}
      {selectionMode && (
        <div className="sticky top-4 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set(items.map((i) => i.id)))}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              Select all loaded
            </button>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-xs text-[var(--text-secondary)] hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {zipError && <span className="text-xs text-red-500">{zipError}</span>}
            <Button
              size="sm"
              variant="accent"
              disabled={selectedIds.size === 0 || zipping}
              onClick={handleDownloadSelectedZip}
            >
              {zipping ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {zipping ? "Preparing ZIP..." : "Download Originals (ZIP)"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setSelectionMode(false);
                setSelectedIds(new Set());
              }}
              className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)] cursor-pointer"
              aria-label="Exit selection"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Gallery Body */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[4/3] rounded-2xl bg-[var(--surface-muted)] animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center">
          <p className="text-sm font-medium">No memories found</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Upload photos or videos, or adjust your search filters.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedItems.map((group, gIdx) => (
            <section key={group.label ?? gIdx} className="space-y-3">
              {group.label && (
                <h2 className="text-sm font-medium text-[var(--text-secondary)] sticky top-0 py-1 bg-[var(--bg-app)]/90 backdrop-blur-xs z-10">
                  {group.label}
                </h2>
              )}

              {layout === "MASONRY" ? (
                <div className="columns-2 sm:columns-3 lg:columns-4 gap-4 space-y-4">
                  {group.items.map((media) => (
                    <div key={media.id} className="break-inside-avoid">
                      <MediaCard
                        media={media}
                        layout={layout}
                        galleryAspectRatio={galleryRatio}
                        galleryFitMode={galleryFit}
                        selectionMode={selectionMode}
                        selected={selectedIds.has(media.id)}
                        onSelectToggle={toggleSelect}
                        onToggleFavorite={handleToggleFavorite}
                        onOpen={(m) => setViewerIndex(itemIndexMap.get(m.id) ?? 0)}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className={cn(
                    "grid gap-4",
                    layout === "GRID"
                      ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
                      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 items-start"
                  )}
                >
                  {group.items.map((media) => (
                    <MediaCard
                      key={media.id}
                      media={media}
                      layout={layout}
                      galleryAspectRatio={galleryRatio}
                      galleryFitMode={galleryFit}
                      selectionMode={selectionMode}
                      selected={selectedIds.has(media.id)}
                      onSelectToggle={toggleSelect}
                      onToggleFavorite={handleToggleFavorite}
                      onOpen={(m) => setViewerIndex(itemIndexMap.get(m.id) ?? 0)}
                    />
                  ))}
                </div>
              )}
            </section>
          ))}

          {hasMore && (
            <div className="flex justify-center pt-4">
              <Button
                variant="outline"
                onClick={() => fetchMedia(page + 1, true)}
                disabled={loadingMore}
              >
                {loadingMore ? "Loading..." : "Load More Memories"}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Media Viewer */}
      {viewerIndex !== null && items[viewerIndex] && (
        <MediaViewerModal
          items={items}
          initialIndex={viewerIndex}
          onClose={() => setViewerIndex(null)}
          onUpdate={(updated) => {
            setItems((prev) =>
              prev.map((m) => (m.id === updated.id ? updated : m))
            );
          }}
          onDelete={(deletedId) => {
            setItems((prev) => prev.filter((m) => m.id !== deletedId));
            setTotal((t) => Math.max(0, t - 1));
          }}
        />
      )}
    </div>
  );
}
