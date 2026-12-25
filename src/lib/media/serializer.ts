import type { Media } from "@prisma/client";
import { getStorageProvider } from "@/lib/storage";

export interface CropConfig {
  x: number;
  y: number;
  width: number;
  height: number;
  zoom?: number;
  customRatio?: number;
}

export interface SerializedMedia {
  id: string;
  originalFilename: string;
  mimeType: string;
  mediaType: "PHOTO" | "VIDEO";
  fileSize: number;
  width: number | null;
  height: number | null;
  aspectRatio: number | null;
  durationSeconds: number | null;
  codec: string | null;
  captureTimestamp: string;
  uploadTimestamp: string;
  exifData: Record<string, unknown> | null;
  cameraModel: string | null;
  locationLat: number | null;
  locationLng: number | null;
  deviceInfo: string | null;
  caption: string | null;
  isFavorite: boolean;
  displayAspectRatio: string;
  displayFitMode: "FIT" | "FILL";
  cropConfig: CropConfig | null;
  thumbnailUrl: string | null;
  previewUrl: string | null;
}

export async function serializeMediaItem(
  item: Media,
  options: { includePreviewUrl?: boolean } = {}
): Promise<SerializedMedia> {
  let thumbnailUrl: string | null = null;
  let previewUrl: string | null = null;

  try {
    const storage = getStorageProvider();
    if (item.thumbnailKey) {
      thumbnailUrl = await storage.getSignedPreviewUrl({
        key: item.thumbnailKey,
      });
    } else if (item.mediaType === "PHOTO") {
      // Fallback for formats where thumbnail wasn't generated (e.g. HEIC)
      thumbnailUrl = await storage.getSignedPreviewUrl({
        key: item.storageKey,
      });
    }

    if (options.includePreviewUrl) {
      previewUrl = await storage.getSignedPreviewUrl({
        key: item.storageKey,
      });
    }
  } catch {
    // Storage not configured yet or key missing
  }

  return {
    id: item.id,
    originalFilename: item.originalFilename,
    mimeType: item.mimeType,
    mediaType: item.mediaType,
    fileSize: Number(item.fileSize),
    width: item.width,
    height: item.height,
    aspectRatio: item.aspectRatio,
    durationSeconds: item.durationSeconds,
    codec: item.codec,
    captureTimestamp: item.captureTimestamp.toISOString(),
    uploadTimestamp: item.uploadTimestamp.toISOString(),
    exifData: (item.exifData as Record<string, unknown> | null) ?? null,
    cameraModel: item.cameraModel,
    locationLat: item.locationLat,
    locationLng: item.locationLng,
    deviceInfo: item.deviceInfo,
    caption: item.caption,
    isFavorite: item.isFavorite,
    displayAspectRatio: item.displayAspectRatio,
    displayFitMode: item.displayFitMode,
    cropConfig: (item.cropConfig as CropConfig | null) ?? null,
    thumbnailUrl,
    previewUrl,
  };
}

export async function serializeMediaList(
  items: Media[],
  options: { includePreviewUrl?: boolean } = {}
): Promise<SerializedMedia[]> {
  return Promise.all(items.map((item) => serializeMediaItem(item, options)));
}
