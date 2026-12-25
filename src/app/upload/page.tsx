"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  UploadCloud,
  X,
  RotateCw,
  CheckCircle2,
  AlertCircle,
  Camera,
  FileImage,
  FileVideo,
} from "lucide-react";
import { validateMediaFile } from "@/lib/constants/media";
import { uploadMediaFile } from "@/lib/upload/client-uploader";
import { cn, formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/app-shell";

interface UploadQueueItem {
  id: string;
  file: File;
  previewUrl: string | null;
  mediaType: "PHOTO" | "VIDEO";
  status:
    | "queued"
    | "hashing"
    | "authorizing"
    | "uploading"
    | "verifying"
    | "done"
    | "error"
    | "cancelled";
  progress: number;
  error?: string;
  abortController?: AbortController;
}

interface AlbumOption {
  id: string;
  title: string;
}

export default function UploadPage() {
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [caption, setCaption] = useState("");
  const [albumId, setAlbumId] = useState("");
  const [albums, setAlbums] = useState<AlbumOption[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetch("/api/albums")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.albums) setAlbums(data.albums);
      })
      .catch(() => {});
  }, []);

  const updateItem = useCallback(
    (id: string, patch: Partial<UploadQueueItem>) => {
      setQueue((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
    },
    []
  );

  const startUpload = useCallback(
    async (item: UploadQueueItem) => {
      const controller = new AbortController();
      updateItem(item.id, {
        status: "hashing",
        progress: 0,
        error: undefined,
        abortController: controller,
      });

      try {
        await uploadMediaFile(
          item.file,
          {
            caption: caption.trim() || undefined,
            albumId: albumId || undefined,
          },
          {
            signal: controller.signal,
            onProgress: (pct) => updateItem(item.id, { progress: pct }),
            onStatusChange: (status) => updateItem(item.id, { status }),
          }
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          updateItem(item.id, { status: "cancelled" });
        } else {
          updateItem(item.id, {
            status: "error",
            error: err instanceof Error ? err.message : "Upload failed.",
          });
        }
      }
    },
    [albumId, caption, updateItem]
  );

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      const newItems: UploadQueueItem[] = [];

      for (const file of list) {
        const validation = validateMediaFile(file.type || "", file.size);
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

        if (!validation.valid) {
          newItems.push({
            id,
            file,
            previewUrl: null,
            mediaType: "PHOTO",
            status: "error",
            progress: 0,
            error: validation.error,
          });
          continue;
        }

        const previewUrl =
          validation.mediaType === "PHOTO" ? URL.createObjectURL(file) : null;

        newItems.push({
          id,
          file,
          previewUrl,
          mediaType: validation.mediaType,
          status: "queued",
          progress: 0,
        });
      }

      setQueue((prev) => [...newItems, ...prev]);

      // Start valid uploads with concurrency limit of 3
      const validItems = newItems.filter((i) => i.status === "queued");
      const concurrency = 3;
      let cursor = 0;

      async function worker() {
        while (cursor < validItems.length) {
          const next = validItems[cursor++];
          await startUpload(next);
        }
      }

      for (let i = 0; i < Math.min(concurrency, validItems.length); i++) {
        worker();
      }
    },
    [startUpload]
  );

  function cancelUpload(item: UploadQueueItem) {
    item.abortController?.abort();
  }

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Upload Memories
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Original quality photos and videos are uploaded directly to your private cloud bucket.
            </p>
          </div>
          <Link href="/capture">
            <Button variant="outline" size="sm">
              <Camera className="w-4 h-4" />
              Open Camera
            </Button>
          </Link>
        </div>

        {/* Optional Metadata Before Drop */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Optional Caption (applied to batch)
            </label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Sunday walk, Kyoto trip..."
              className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Add to Album (optional)
            </label>
            <select
              value={albumId}
              onChange={(e) => setAlbumId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
            >
              <option value="">No album (Timeline only)</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files.length > 0) {
              addFiles(e.dataTransfer.files);
            }
          }}
          onClick={() => fileInputRef.current?.click()}
          className={cn(
            "rounded-2xl border-2 border-dashed p-10 text-center transition-colors cursor-pointer bg-[var(--surface)]",
            isDragging
              ? "border-[var(--accent)] bg-[var(--accent)]/5"
              : "border-[var(--border)] hover:border-[var(--accent)]/60"
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/mp4,video/quicktime,video/webm"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                addFiles(e.target.files);
                e.target.value = "";
              }
            }}
          />
          <UploadCloud className="w-10 h-10 text-[var(--accent)] mx-auto mb-3" />
          <p className="text-sm font-medium">
            Drag & drop photos or videos here, or click to browse
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Supports JPG, PNG, WEBP, HEIC/HEIF, MP4, MOV, WEBM • Original resolution & aspect ratio preserved
          </p>
        </div>

        {/* Upload Queue */}
        {queue.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">
                Upload Queue ({queue.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  setQueue((prev) => prev.filter((i) => i.status !== "done"))
                }
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Clear completed
              </button>
            </div>

            <div className="space-y-2.5">
              {queue.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3"
                >
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-[var(--surface-muted)] flex items-center justify-center shrink-0">
                    {item.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="w-full h-full object-cover"
                      />
                    ) : item.mediaType === "VIDEO" ? (
                      <FileVideo className="w-5 h-5 text-[var(--text-secondary)]" />
                    ) : (
                      <FileImage className="w-5 h-5 text-[var(--text-secondary)]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium truncate">
                        {item.file.name}
                      </p>
                      <span className="text-xs text-[var(--text-secondary)] shrink-0">
                        {formatBytes(item.file.size)}
                      </span>
                    </div>

                    <div className="mt-1.5 h-1.5 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                      <div
                        className={cn(
                          "h-full transition-all duration-200",
                          item.status === "error"
                            ? "bg-red-500"
                            : item.status === "cancelled"
                            ? "bg-[var(--text-secondary)]"
                            : "bg-[var(--accent)]"
                        )}
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>

                    <div className="mt-1 flex items-center justify-between text-xs">
                      <span
                        className={cn(
                          item.status === "error"
                            ? "text-red-500"
                            : item.status === "done"
                            ? "text-[var(--accent)]"
                            : "text-[var(--text-secondary)]"
                        )}
                      >
                        {item.status === "queued" && "Waiting..."}
                        {item.status === "hashing" && "Checking duplicate..."}
                        {item.status === "authorizing" && "Authorizing..."}
                        {item.status === "uploading" && `Uploading ${item.progress}%`}
                        {item.status === "verifying" && "Verifying & creating thumbnail..."}
                        {item.status === "done" && "Archived in cloud"}
                        {item.status === "cancelled" && "Cancelled"}
                        {item.status === "error" && (item.error || "Failed")}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.status === "done" && (
                      <CheckCircle2 className="w-5 h-5 text-[var(--accent)]" />
                    )}
                    {(item.status === "uploading" ||
                      item.status === "authorizing" ||
                      item.status === "hashing") && (
                      <button
                        type="button"
                        onClick={() => cancelUpload(item)}
                        className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)] cursor-pointer"
                        title="Cancel upload"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    {(item.status === "error" || item.status === "cancelled") && (
                      <button
                        type="button"
                        onClick={() => startUpload(item)}
                        className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)] text-[var(--accent)] cursor-pointer"
                        title="Retry upload"
                      >
                        <RotateCw className="w-4 h-4" />
                      </button>
                    )}
                    {item.status === "error" && (
                      <AlertCircle className="w-4 h-4 text-red-500" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
