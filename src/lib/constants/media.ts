export const SUPPORTED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/gif",
  "image/avif",
] as const;

export const SUPPORTED_VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
] as const;

export const ALL_SUPPORTED_MIME_TYPES = [
  ...SUPPORTED_IMAGE_MIME_TYPES,
  ...SUPPORTED_VIDEO_MIME_TYPES,
] as const;

export const MAX_IMAGE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
export const MAX_VIDEO_SIZE_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

export interface AspectRatioPreset {
  id: string;
  label: string;
  shortLabel: string;
  ratio: number | null; // null = original or custom
}

export const ASPECT_RATIO_PRESETS: AspectRatioPreset[] = [
  { id: "ORIGINAL", label: "Original Ratio", shortLabel: "Original", ratio: null },
  { id: "1:1", label: "1:1 Square", shortLabel: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5 Portrait", shortLabel: "4:5", ratio: 4 / 5 },
  { id: "3:4", label: "3:4 Portrait", shortLabel: "3:4", ratio: 3 / 4 },
  { id: "9:16", label: "9:16 Vertical", shortLabel: "9:16", ratio: 9 / 16 },
  { id: "3:2", label: "3:2 Landscape", shortLabel: "3:2", ratio: 3 / 2 },
  { id: "4:3", label: "4:3 Landscape", shortLabel: "4:3", ratio: 4 / 3 },
  { id: "16:9", label: "16:9 Widescreen", shortLabel: "16:9", ratio: 16 / 9 },
  { id: "CUSTOM", label: "Custom / Freeform", shortLabel: "Custom", ratio: null },
];

export function isSupportedImageMime(mime: string): boolean {
  return (SUPPORTED_IMAGE_MIME_TYPES as readonly string[]).includes(mime.toLowerCase());
}

export function isSupportedVideoMime(mime: string): boolean {
  return (SUPPORTED_VIDEO_MIME_TYPES as readonly string[]).includes(mime.toLowerCase());
}

export function validateMediaFile(
  mimeType: string,
  fileSize: number
): { valid: true; mediaType: "PHOTO" | "VIDEO" } | { valid: false; error: string } {
  const normalized = mimeType.toLowerCase().trim();
  if (isSupportedImageMime(normalized)) {
    if (fileSize <= 0) return { valid: false, error: "File appears to be empty." };
    if (fileSize > MAX_IMAGE_SIZE_BYTES) {
      return { valid: false, error: "Image exceeds the 100 MB limit." };
    }
    return { valid: true, mediaType: "PHOTO" };
  }
  if (isSupportedVideoMime(normalized)) {
    if (fileSize <= 0) return { valid: false, error: "File appears to be empty." };
    if (fileSize > MAX_VIDEO_SIZE_BYTES) {
      return { valid: false, error: "Video exceeds the 2 GB limit." };
    }
    return { valid: true, mediaType: "VIDEO" };
  }
  return {
    valid: false,
    error: `Unsupported format (${mimeType || "unknown"}). Supported: JPG, PNG, WEBP, HEIC/HEIF, AVIF, GIF, MP4, MOV, WEBM.`,
  };
}

export function getPresetAspectRatioValue(
  presetId: string,
  originalRatio?: number | null,
  customRatio?: number | null
): number | undefined {
  if (presetId === "ORIGINAL") {
    return originalRatio && originalRatio > 0 ? originalRatio : undefined;
  }
  if (presetId === "CUSTOM") {
    return customRatio && customRatio > 0 ? customRatio : originalRatio ?? undefined;
  }
  const found = ASPECT_RATIO_PRESETS.find((p) => p.id === presetId);
  return found?.ratio ?? undefined;
}
