import type { StorageProvider } from "./provider";
import { R2StorageProvider } from "./r2";
import { SupabaseStorageProvider } from "./supabase";

let cachedProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (cachedProvider) return cachedProvider;

  const providerName = (process.env.STORAGE_PROVIDER || "r2").toLowerCase();
  switch (providerName) {
    case "r2":
    case "s3":
      cachedProvider = new R2StorageProvider();
      return cachedProvider;
    case "supabase":
      cachedProvider = new SupabaseStorageProvider();
      return cachedProvider;
    default:
      throw new Error(`Unsupported STORAGE_PROVIDER: ${providerName}`);
  }
}

export function buildMediaStorageKey(params: {
  userId: string;
  mediaId: string;
  filename: string;
}): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const safeName = params.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return `originals/${params.userId}/${year}/${month}/${params.mediaId}-${safeName}`;
}

export function buildThumbnailStorageKey(params: {
  userId: string;
  mediaId: string;
}): string {
  return `thumbnails/${params.userId}/${params.mediaId}.webp`;
}

export type { StorageProvider } from "./provider";
