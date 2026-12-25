"use client";

import React, { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Pencil,
  Trash2,
  Loader2,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/app-shell";
import { GalleryBrowser } from "@/components/gallery-browser";

interface AlbumDetail {
  id: string;
  title: string;
  description: string | null;
  itemCount: number;
  createdAt: string;
}

function AlbumDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [album, setAlbum] = useState<AlbumDetail | null>(null);
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [descDraft, setDescDraft] = useState("");
  const [zipping, setZipping] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    fetch(`/api/albums/${id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.album) {
          setAlbum(data.album);
          setTitleDraft(data.album.title);
          setDescDraft(data.album.description || "");
        }
      })
      .catch(() => {});
  }, [id]);

  async function handleSaveAlbum() {
    if (!titleDraft.trim()) return;
    const res = await fetch(`/api/albums/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: titleDraft.trim(),
        description: descDraft.trim() || null,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setAlbum((prev) => (prev ? { ...prev, ...data.album } : data.album));
      setEditing(false);
    }
  }

  async function handleDownloadAlbumZip() {
    setZipping(true);
    try {
      const res = await fetch("/api/media/download-zip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ albumId: id }),
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${album?.title || "album"}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
    } finally {
      setZipping(false);
    }
  }

  async function handleDeleteAlbum() {
    const res = await fetch(`/api/albums/${id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/albums");
      router.refresh();
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <Link
            href="/albums"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Albums
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditing((v) => !v)}
            >
              <Pencil className="w-3.5 h-3.5" />
              Rename
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadAlbumZip}
              disabled={zipping}
            >
              {zipping ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {zipping ? "Exporting ZIP..." : "Download Album ZIP"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmDelete(true)}
              className="text-red-600 hover:text-red-600"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Album
            </Button>
          </div>
        </div>

        {editing && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 max-w-md space-y-3">
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-sm"
            />
            <input
              type="text"
              value={descDraft}
              onChange={(e) => setDescDraft(e.target.value)}
              placeholder="Album description..."
              className="w-full h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-sm"
            />
            <Button size="sm" variant="accent" onClick={handleSaveAlbum}>
              <Check className="w-3.5 h-3.5" />
              Save
            </Button>
          </div>
        )}

        <GalleryBrowser
          title={album?.title || "Album"}
          subtitle={album?.description || undefined}
          albumId={id}
          showGrouping={false}
        />

        {confirmDelete && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4">
              <h3 className="text-base font-semibold">Delete this album?</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                This only removes the album collection. All original photos and videos will remain safely preserved in your Timeline.
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </Button>
                <Button variant="danger" size="sm" onClick={handleDeleteAlbum}>
                  Delete Album
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function AlbumDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-app)]" />}>
      <AlbumDetailContent params={params} />
    </Suspense>
  );
}
