import type { SerializedMedia } from "@/lib/media/serializer";

export interface UploadTaskCallbacks {
  onProgress?: (percent: number) => void;
  onStatusChange?: (
    status: "hashing" | "authorizing" | "uploading" | "verifying" | "done" | "error" | "cancelled"
  ) => void;
  signal?: AbortSignal;
}

export interface UploadOptions {
  caption?: string;
  albumId?: string;
  captureTimestamp?: string;
}

async function computeSha256(file: File): Promise<string | undefined> {
  // Skip client-side hashing for files > 200 MB to keep browser responsive
  if (file.size > 200 * 1024 * 1024 || !window.crypto?.subtle) {
    return undefined;
  }
  try {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return undefined;
  }
}

async function extractVideoMetadataAndThumbnail(file: File): Promise<{
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  thumbnailBlob: Blob | null;
}> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const cleanup = () => URL.revokeObjectURL(url);

    const timeout = window.setTimeout(() => {
      cleanup();
      resolve({ width: null, height: null, durationSeconds: null, thumbnailBlob: null });
    }, 8000);

    video.onloadeddata = () => {
      const width = video.videoWidth || null;
      const height = video.videoHeight || null;
      const durationSeconds = Number.isFinite(video.duration)
        ? Number(video.duration.toFixed(2))
        : null;

      // Seek slightly into video for a representative frame
      const targetTime =
        durationSeconds && durationSeconds > 1 ? Math.min(1, durationSeconds * 0.1) : 0;
      video.currentTime = targetTime;

      video.onseeked = () => {
        try {
          const canvas = document.createElement("canvas");
          const maxDim = 800;
          const vw = video.videoWidth || 640;
          const vh = video.videoHeight || 360;
          const scale = Math.min(1, maxDim / Math.max(vw, vh));
          canvas.width = Math.max(1, Math.round(vw * scale));
          canvas.height = Math.max(1, Math.round(vh * scale));

          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(
              (blob) => {
                window.clearTimeout(timeout);
                cleanup();
                resolve({ width, height, durationSeconds, thumbnailBlob: blob });
              },
              "image/webp",
              0.82
            );
            return;
          }
        } catch {
          // Fall through
        }
        window.clearTimeout(timeout);
        cleanup();
        resolve({ width, height, durationSeconds, thumbnailBlob: null });
      };
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      resolve({ width: null, height: null, durationSeconds: null, thumbnailBlob: null });
    };
  });
}

function uploadWithXhr(
  url: string,
  body: Blob | File,
  contentType: string,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);

    if (signal) {
      if (signal.aborted) {
        xhr.abort();
        reject(new DOMException("Upload cancelled", "AbortError"));
        return;
      }
      signal.addEventListener("abort", () => {
        xhr.abort();
        reject(new DOMException("Upload cancelled", "AbortError"));
      });
    }

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Cloud storage upload failed (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading to cloud storage."));
    };

    xhr.send(body);
  });
}

export async function uploadMediaFile(
  file: File,
  options: UploadOptions = {},
  callbacks: UploadTaskCallbacks = {}
): Promise<SerializedMedia> {
  const { onProgress, onStatusChange, signal } = callbacks;

  onStatusChange?.("hashing");
  const checksumSha256 = await computeSha256(file);

  if (signal?.aborted) {
    onStatusChange?.("cancelled");
    throw new DOMException("Upload cancelled", "AbortError");
  }

  onStatusChange?.("authorizing");
  const mimeType = file.type || "application/octet-stream";

  const authRes = await fetch("/api/upload/authorize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: file.name,
      mimeType,
      fileSize: file.size,
      checksumSha256,
    }),
    signal,
  });

  const authData = await authRes.json();
  if (!authRes.ok) {
    onStatusChange?.("error");
    throw new Error(authData.error || "Upload authorization failed.");
  }

  const {
    sessionId,
    mediaId,
    mediaType,
    uploadUrl,
    thumbnailKey,
    thumbnailUploadUrl,
  } = authData as {
    sessionId: string;
    mediaId: string;
    mediaType: "PHOTO" | "VIDEO";
    uploadUrl: string;
    thumbnailKey: string | null;
    thumbnailUploadUrl: string | null;
  };

  let videoMeta: {
    width: number | null;
    height: number | null;
    durationSeconds: number | null;
    thumbnailBlob: Blob | null;
  } = { width: null, height: null, durationSeconds: null, thumbnailBlob: null };

  if (mediaType === "VIDEO") {
    videoMeta = await extractVideoMetadataAndThumbnail(file);
  }

  try {
    onStatusChange?.("uploading");
    await uploadWithXhr(uploadUrl, file, mimeType, onProgress, signal);

    if (mediaType === "VIDEO" && thumbnailUploadUrl && videoMeta.thumbnailBlob) {
      await uploadWithXhr(
        thumbnailUploadUrl,
        videoMeta.thumbnailBlob,
        "image/webp",
        undefined,
        signal
      );
    }
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === "AbortError";
    onStatusChange?.(isAbort ? "cancelled" : "error");
    await fetch("/api/upload/complete", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId,
        status: isAbort ? "CANCELLED" : "FAILED",
        errorMessage: err instanceof Error ? err.message : "Upload failed",
      }),
    }).catch(() => {});
    throw err;
  }

  onStatusChange?.("verifying");
  const completeRes = await fetch("/api/upload/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId,
      mediaId,
      caption: options.caption,
      albumId: options.albumId,
      width: videoMeta.width,
      height: videoMeta.height,
      durationSeconds: videoMeta.durationSeconds,
      thumbnailKey: videoMeta.thumbnailBlob ? thumbnailKey : null,
      captureTimestamp:
        options.captureTimestamp ||
        (file.lastModified ? new Date(file.lastModified).toISOString() : undefined),
    }),
  });

  const completeData = await completeRes.json();
  if (!completeRes.ok) {
    onStatusChange?.("error");
    throw new Error(completeData.error || "Failed to verify upload.");
  }

  onProgress?.(100);
  onStatusChange?.("done");
  return completeData.media as SerializedMedia;
}
