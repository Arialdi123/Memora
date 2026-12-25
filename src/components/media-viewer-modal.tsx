"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Trash2,
  Info,
  ZoomIn,
  ZoomOut,
  Maximize2,
  SlidersHorizontal,
  Check,
  RotateCcw,
  FolderPlus,
  Play,
  Pause,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { SerializedMedia } from "@/lib/media/serializer";
import {
  ASPECT_RATIO_PRESETS,
  getPresetAspectRatioValue,
} from "@/lib/constants/media";
import {
  cn,
  formatBytes,
  formatDuration,
  formatFullDate,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface AlbumOption {
  id: string;
  title: string;
}

interface MediaViewerModalProps {
  items: SerializedMedia[];
  initialIndex: number;
  onClose: () => void;
  onUpdate: (updated: SerializedMedia) => void;
  onDelete: (deletedId: string) => void;
}

export function MediaViewerModal({
  items,
  initialIndex,
  onClose,
  onUpdate,
  onDelete,
}: MediaViewerModalProps) {
  const [index, setIndex] = useState(initialIndex);
  const current = items[index];

  const [fullMedia, setFullMedia] = useState<SerializedMedia | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showRatioEditor, setShowRatioEditor] = useState(false);
  const [showAlbumPicker, setShowAlbumPicker] = useState(false);
  const [albums, setAlbums] = useState<AlbumOption[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Image viewer zoom / fit
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState<"FIT" | "ORIGINAL">("FIT");

  // Caption editing
  const [captionDraft, setCaptionDraft] = useState("");
  const [savingCaption, setSavingCaption] = useState(false);

  // Non-destructive display metadata editor
  const [editRatio, setEditRatio] = useState("ORIGINAL");
  const [editFit, setEditFit] = useState<"FIT" | "FILL">("FIT");
  const [cropX, setCropX] = useState(50);
  const [cropY, setCropY] = useState(50);
  const [cropZoom, setCropZoom] = useState(1);
  const [customRatio, setCustomRatio] = useState<number>(1);
  const [savingDisplay, setSavingDisplay] = useState(false);

  // Video player state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [downloading, setDownloading] = useState(false);

  const activeMedia = fullMedia && fullMedia.id === current?.id ? fullMedia : current;

  // Fetch full media details (with signed previewUrl for original)
  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    setZoom(1);
    setFitMode("FIT");
    setConfirmDelete(false);
    setCaptionDraft(current.caption || "");
    setEditRatio(current.displayAspectRatio);
    setEditFit(current.displayFitMode);
    setCropX(current.cropConfig?.x ?? 50);
    setCropY(current.cropConfig?.y ?? 50);
    setCropZoom(current.cropConfig?.zoom ?? 1);
    setCustomRatio(current.cropConfig?.customRatio ?? current.aspectRatio ?? 1);
    setIsPlaying(false);
    setCurrentTime(0);

    fetch(`/api/media/${current.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.media) {
          setFullMedia(data.media);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [current]);

  const goPrev = useCallback(() => {
    setIndex((i) => (i > 0 ? i - 1 : i));
  }, []);

  const goNext = useCallback(() => {
    setIndex((i) => (i < items.length - 1 ? i + 1 : i));
  }, [items.length]);

  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === "ArrowRight") goNext();
      else if (e.key.toLowerCase() === "f") toggleFullscreen();
      else if (e.key === " " && activeMedia?.mediaType === "VIDEO" && videoRef.current) {
        e.preventDefault();
        if (videoRef.current.paused) {
          videoRef.current.play().catch(() => {});
        } else {
          videoRef.current.pause();
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, goPrev, goNext, toggleFullscreen, activeMedia?.mediaType]);

  if (!activeMedia) return null;

  async function handleToggleFavorite() {
    const nextFav = !activeMedia.isFavorite;
    const res = await fetch(`/api/media/${activeMedia.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavorite: nextFav }),
    });
    if (res.ok) {
      const data = await res.json();
      setFullMedia(data.media);
      onUpdate(data.media);
    }
  }

  async function handleSaveCaption() {
    setSavingCaption(true);
    try {
      const res = await fetch(`/api/media/${activeMedia.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caption: captionDraft }),
      });
      if (res.ok) {
        const data = await res.json();
        setFullMedia(data.media);
        onUpdate(data.media);
      }
    } finally {
      setSavingCaption(false);
    }
  }

  async function handleSaveDisplayMetadata() {
    setSavingDisplay(true);
    try {
      const res = await fetch(`/api/media/${activeMedia.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayAspectRatio: editRatio,
          displayFitMode: editFit,
          cropConfig: {
            x: cropX,
            y: cropY,
            width: 100,
            height: 100,
            zoom: cropZoom,
            customRatio: editRatio === "CUSTOM" ? customRatio : undefined,
          },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setFullMedia(data.media);
        onUpdate(data.media);
      }
    } finally {
      setSavingDisplay(false);
    }
  }

  async function handleResetDisplay() {
    setEditRatio("ORIGINAL");
    setEditFit("FIT");
    setCropX(50);
    setCropY(50);
    setCropZoom(1);
    setSavingDisplay(true);
    try {
      const res = await fetch(`/api/media/${activeMedia.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayAspectRatio: "ORIGINAL",
          displayFitMode: "FIT",
          cropConfig: null,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setFullMedia(data.media);
        onUpdate(data.media);
      }
    } finally {
      setSavingDisplay(false);
    }
  }

  async function handleDownloadOriginal() {
    setDownloading(true);
    try {
      const res = await fetch(`/api/media/${activeMedia.id}/download`);
      if (res.ok) {
        const data = (await res.json()) as {
          downloadUrl: string;
          filename: string;
        };
        const a = document.createElement("a");
        a.href = data.downloadUrl;
        a.download = data.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } finally {
      setDownloading(false);
    }
  }

  async function handleDelete() {
    const res = await fetch(`/api/media/${activeMedia.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onDelete(activeMedia.id);
      if (items.length <= 1) {
        onClose();
      } else if (index >= items.length - 1) {
        setIndex(index - 1);
      }
    }
  }

  async function openAlbumPicker() {
    setShowAlbumPicker((prev) => !prev);
    if (albums.length === 0) {
      const res = await fetch("/api/albums");
      if (res.ok) {
        const data = await res.json();
        setAlbums(data.albums || []);
      }
    }
  }

  async function addToAlbum(albumId: string) {
    await fetch(`/api/albums/${albumId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaIds: [activeMedia.id] }),
    });
    setShowAlbumPicker(false);
  }

  const previewSrc = activeMedia.previewUrl || activeMedia.thumbnailUrl || "";
  const previewRatio = showRatioEditor
    ? getPresetAspectRatioValue(editRatio, activeMedia.aspectRatio, customRatio)
    : undefined;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-black/95 text-white flex flex-col"
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close viewer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">
              {activeMedia.caption || activeMedia.originalFilename}
            </p>
            <p className="text-xs text-white/60">
              {formatFullDate(activeMedia.captureTimestamp)} • {index + 1} / {items.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {activeMedia.mediaType === "PHOTO" && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="hidden sm:inline-flex p-2 rounded-xl hover:bg-white/10 cursor-pointer"
                title="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                className="hidden sm:inline-flex p-2 rounded-xl hover:bg-white/10 cursor-pointer"
                title="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFitMode((m) => (m === "FIT" ? "ORIGINAL" : "FIT"));
                  setZoom(1);
                }}
                className="hidden sm:inline-flex px-2.5 py-1.5 rounded-xl text-xs bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                {fitMode === "FIT" ? "Fit" : "1:1"}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl hover:bg-white/10 cursor-pointer"
            title="Fullscreen (F)"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleToggleFavorite}
            className="p-2 rounded-xl hover:bg-white/10 cursor-pointer"
            title="Favorite"
          >
            <Heart
              className={cn(
                "w-4 h-4",
                activeMedia.isFavorite && "fill-red-500 text-red-500"
              )}
            />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowRatioEditor((v) => !v);
              setShowInfo(false);
            }}
            className={cn(
              "p-2 rounded-xl hover:bg-white/10 cursor-pointer",
              showRatioEditor && "bg-white/20"
            )}
            title="Aspect Ratio & Crop (Non-destructive)"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={openAlbumPicker}
              className="p-2 rounded-xl hover:bg-white/10 cursor-pointer"
              title="Add to Album"
            >
              <FolderPlus className="w-4 h-4" />
            </button>
            {showAlbumPicker && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[#1D1D1B] border border-white/15 p-2 shadow-xl z-20">
                <p className="text-[11px] text-white/60 px-2 py-1">
                  Add to Album
                </p>
                {albums.length === 0 ? (
                  <p className="text-xs text-white/50 px-2 py-2">
                    No albums yet. Create one in Albums.
                  </p>
                ) : (
                  albums.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => addToAlbum(a.id)}
                      className="w-full text-left text-xs px-2.5 py-2 rounded-lg hover:bg-white/10 truncate cursor-pointer"
                    >
                      {a.title}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadOriginal}
            disabled={downloading}
            className="p-2 rounded-xl hover:bg-white/10 cursor-pointer"
            title="Download Original"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowInfo((v) => !v);
              setShowRatioEditor(false);
            }}
            className={cn(
              "p-2 rounded-xl hover:bg-white/10 cursor-pointer",
              showInfo && "bg-white/20"
            )}
            title="Metadata & Caption"
          >
            <Info className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="p-2 rounded-xl hover:bg-red-500/20 text-red-400 cursor-pointer"
            title="Delete Memory"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Stage */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Media Viewport */}
        <div className="flex-1 relative flex items-center justify-center overflow-auto p-4">
          {index > 0 && (
            <button
              type="button"
              onClick={goPrev}
              className="absolute left-3 top-1/2 -translate-y-1/2 z-10 p-2.5 rounded-full bg-black/50 hover:bg-black/80 cursor-pointer"
              aria-label="Previous memory"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {index < items.length - 1 && (
            <button
              type="button"
              onClick={goNext}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 p-2.5 rounded-full bg-black/50 hover:bg-black/80 cursor-pointer"
              aria-label="Next memory"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}

          {activeMedia.mediaType === "PHOTO" ? (
            <div
              className={cn(
                "relative flex items-center justify-center overflow-hidden rounded-lg",
                showRatioEditor && previewRatio ? "border border-white/25" : ""
              )}
              style={
                showRatioEditor && previewRatio
                  ? {
                      aspectRatio: String(previewRatio),
                      maxHeight: "82vh",
                      maxWidth: "85vw",
                      width: "100%",
                    }
                  : undefined
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewSrc}
                alt={activeMedia.caption || activeMedia.originalFilename}
                className={cn(
                  "transition-transform duration-150 select-none",
                  showRatioEditor
                    ? editFit === "FILL"
                      ? "w-full h-full object-cover"
                      : "w-full h-full object-contain"
                    : fitMode === "FIT"
                    ? "max-h-[84vh] max-w-full object-contain"
                    : "max-w-none"
                )}
                style={{
                  objectPosition: showRatioEditor ? `${cropX}% ${cropY}%` : undefined,
                  transform: `scale(${showRatioEditor ? cropZoom : zoom})`,
                }}
              />
            </div>
          ) : (
            <div className="w-full max-w-4xl flex flex-col items-center gap-3">
              <video
                ref={videoRef}
                src={activeMedia.previewUrl || undefined}
                poster={activeMedia.thumbnailUrl || undefined}
                playsInline
                onClick={() => {
                  if (!videoRef.current) return;
                  if (videoRef.current.paused) videoRef.current.play().catch(() => {});
                  else videoRef.current.pause();
                }}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onTimeUpdate={() =>
                  setCurrentTime(videoRef.current?.currentTime ?? 0)
                }
                onLoadedMetadata={() =>
                  setVideoDuration(videoRef.current?.duration ?? 0)
                }
                className="max-h-[75vh] w-auto max-w-full rounded-xl bg-black"
              />
              {/* Custom Video Controls */}
              <div className="w-full max-w-2xl flex items-center gap-3 bg-white/10 backdrop-blur-md rounded-2xl px-4 py-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    if (!videoRef.current) return;
                    if (videoRef.current.paused) videoRef.current.play().catch(() => {});
                    else videoRef.current.pause();
                  }}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <span className="tabular-nums w-12 text-right">
                  {formatDuration(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={videoDuration || activeMedia.durationSeconds || 1}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => {
                    const t = Number(e.target.value);
                    setCurrentTime(t);
                    if (videoRef.current) videoRef.current.currentTime = t;
                  }}
                  className="flex-1 accent-[var(--accent)] cursor-pointer"
                />
                <span className="tabular-nums w-12">
                  {formatDuration(videoDuration || activeMedia.durationSeconds)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!videoRef.current) return;
                    videoRef.current.muted = !isMuted;
                    setIsMuted(!isMuted);
                  }}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <select
                  value={playbackRate}
                  onChange={(e) => {
                    const rate = Number(e.target.value);
                    setPlaybackRate(rate);
                    if (videoRef.current) videoRef.current.playbackRate = rate;
                  }}
                  className="bg-transparent border border-white/20 rounded-lg px-1.5 py-1 text-xs cursor-pointer"
                >
                  {[0.5, 1, 1.25, 1.5, 2].map((r) => (
                    <option key={r} value={r} className="bg-[#1D1D1B]">
                      {r}x
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Aspect Ratio & Non-Destructive Crop Drawer */}
        {showRatioEditor && (
          <aside className="w-80 border-l border-white/10 bg-[#181816] p-5 overflow-y-auto space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Display Ratio & Crop</h3>
              <button
                type="button"
                onClick={handleResetDisplay}
                className="inline-flex items-center gap-1 text-xs text-white/70 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
            <p className="text-xs text-white/60 leading-relaxed">
              Display preferences are saved as metadata. Your original file in cloud storage remains completely untouched.
            </p>

            <div>
              <p className="text-xs font-medium text-white/70 mb-2">Aspect Ratio</p>
              <div className="grid grid-cols-3 gap-1.5">
                {ASPECT_RATIO_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setEditRatio(preset.id)}
                    className={cn(
                      "px-2 py-2 rounded-lg text-xs border transition-colors cursor-pointer",
                      editRatio === preset.id
                        ? "bg-[var(--accent)] border-[var(--accent)] text-white"
                        : "border-white/15 hover:bg-white/10 text-white/80"
                    )}
                  >
                    {preset.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {editRatio === "CUSTOM" && (
              <div>
                <label className="block text-xs text-white/70 mb-1">
                  Custom Ratio ({customRatio.toFixed(2)})
                </label>
                <input
                  type="range"
                  min={0.4}
                  max={2.5}
                  step={0.05}
                  value={customRatio}
                  onChange={(e) => setCustomRatio(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-white/70 mb-2">Fit / Fill Mode</p>
              <div className="grid grid-cols-2 gap-2">
                {(["FIT", "FILL"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setEditFit(m)}
                    className={cn(
                      "py-2 rounded-lg text-xs border cursor-pointer",
                      editFit === m
                        ? "bg-white text-black border-white font-medium"
                        : "border-white/15 text-white/80 hover:bg-white/10"
                    )}
                  >
                    {m === "FIT" ? "Fit" : "Fill (Crop)"}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="flex justify-between text-xs text-white/70 mb-1">
                  <span>Horizontal Focus</span>
                  <span>{cropX}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cropX}
                  onChange={(e) => setCropX(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
              <div>
                <label className="flex justify-between text-xs text-white/70 mb-1">
                  <span>Vertical Focus</span>
                  <span>{cropY}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cropY}
                  onChange={(e) => setCropY(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
              <div>
                <label className="flex justify-between text-xs text-white/70 mb-1">
                  <span>Crop Zoom</span>
                  <span>{cropZoom.toFixed(2)}x</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.05}
                  value={cropZoom}
                  onChange={(e) => setCropZoom(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>
            </div>

            <Button
              variant="accent"
              className="w-full"
              onClick={handleSaveDisplayMetadata}
              disabled={savingDisplay}
            >
              <Check className="w-4 h-4" />
              {savingDisplay ? "Saving..." : "Apply Display Preferences"}
            </Button>
          </aside>
        )}

        {/* Metadata & Caption Drawer */}
        {showInfo && (
          <aside className="w-80 border-l border-white/10 bg-[#181816] p-5 overflow-y-auto space-y-5">
            <h3 className="text-sm font-semibold">Memory Details</h3>

            <div>
              <label className="block text-xs text-white/60 mb-1.5">Caption</label>
              <textarea
                rows={3}
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Write a note about this moment..."
                className="w-full rounded-xl bg-white/5 border border-white/15 p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
              <Button
                size="sm"
                variant="accent"
                className="mt-2 w-full"
                onClick={handleSaveCaption}
                disabled={savingCaption}
              >
                {savingCaption ? "Saving..." : "Save Caption"}
              </Button>
            </div>

            <dl className="space-y-2.5 text-xs border-t border-white/10 pt-4">
              <div className="flex justify-between gap-2">
                <dt className="text-white/50">Filename</dt>
                <dd className="text-right truncate max-w-[170px]">
                  {activeMedia.originalFilename}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-white/50">Captured</dt>
                <dd className="text-right">
                  {new Date(activeMedia.captureTimestamp).toLocaleString()}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-white/50">Uploaded</dt>
                <dd className="text-right">
                  {new Date(activeMedia.uploadTimestamp).toLocaleString()}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-white/50">Dimensions</dt>
                <dd>
                  {activeMedia.width && activeMedia.height
                    ? `${activeMedia.width} × ${activeMedia.height}`
                    : "Original"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-white/50">Format</dt>
                <dd>{activeMedia.mimeType}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-white/50">Size</dt>
                <dd>{formatBytes(activeMedia.fileSize)}</dd>
              </div>
              {activeMedia.cameraModel && (
                <div className="flex justify-between gap-2">
                  <dt className="text-white/50">Camera</dt>
                  <dd className="text-right">{activeMedia.cameraModel}</dd>
                </div>
              )}
              {activeMedia.durationSeconds !== null && (
                <div className="flex justify-between gap-2">
                  <dt className="text-white/50">Duration</dt>
                  <dd>{formatDuration(activeMedia.durationSeconds)}</dd>
                </div>
              )}
            </dl>
          </aside>
        )}
      </div>

      {/* Delete Confirmation Overlay */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#1D1D1B] border border-white/15 p-6 space-y-4">
            <h3 className="text-base font-semibold">Delete this memory?</h3>
            <p className="text-xs text-white/70 leading-relaxed">
              This will permanently remove the original file from private cloud storage and delete its record from MEMORA. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmDelete(false)}
                className="border-white/20 bg-transparent text-white hover:bg-white/10"
              >
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleDelete}>
                Delete Forever
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
