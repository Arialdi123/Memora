"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { FolderPlus, FolderHeart, Images } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/app-shell";

interface AlbumSummary {
  id: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  itemCount: number;
  createdAt: string;
}

export default function AlbumsPage() {
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);

  async function loadAlbums() {
    setLoading(true);
    try {
      const res = await fetch("/api/albums");
      if (res.ok) {
        const data = await res.json();
        setAlbums(data.albums || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAlbums();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), description: description.trim() }),
      });
      if (res.ok) {
        setTitle("");
        setDescription("");
        setShowCreate(false);
        await loadAlbums();
      }
    } finally {
      setCreating(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Albums</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Curated collections of your personal memories
            </p>
          </div>
          <Button variant="accent" size="sm" onClick={() => setShowCreate((v) => !v)}>
            <FolderPlus className="w-4 h-4" />
            New Album
          </Button>
        </div>

        {showCreate && (
          <form
            onSubmit={handleCreate}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 max-w-md"
          >
            <h2 className="text-sm font-semibold">Create Album</h2>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Album Name
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Summer 2026"
                className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Description (optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes about this collection..."
                className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-app)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowCreate(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="accent" size="sm" disabled={creating}>
                {creating ? "Creating..." : "Create Album"}
              </Button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="aspect-square rounded-2xl bg-[var(--surface-muted)] animate-pulse"
              />
            ))}
          </div>
        ) : albums.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-12 text-center space-y-2">
            <FolderHeart className="w-8 h-8 text-[var(--accent)] mx-auto" />
            <p className="text-sm font-medium">No albums yet</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Create an album to group related photos and videos together.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {albums.map((album) => (
              <Link
                key={album.id}
                href={`/albums/${album.id}`}
                className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden hover:border-[var(--accent)]/60 transition-colors"
              >
                <div className="aspect-square bg-[var(--surface-muted)] overflow-hidden flex items-center justify-center">
                  {album.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={album.coverUrl}
                      alt={album.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <Images className="w-8 h-8 text-[var(--text-secondary)]/50" />
                  )}
                </div>
                <div className="p-3.5">
                  <h3 className="text-sm font-medium truncate">{album.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {album.itemCount} {album.itemCount === 1 ? "item" : "items"}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
