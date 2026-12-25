"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Video,
  SwitchCamera,
  RotateCcw,
  CloudUpload,
  CheckCircle2,
  AlertCircle,
  Square,
} from "lucide-react";
import { uploadMediaFile } from "@/lib/upload/client-uploader";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/app-shell";

export default function CapturePage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [mode, setMode] = useState<"PHOTO" | "VIDEO">("PHOTO");
  const [recording, setRecording] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera capture is not supported in this browser. You can still upload files from the Upload Center."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode },
        audio: mode === "VIDEO",
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Camera permission was denied. Please allow camera access in your browser settings."
          : "Unable to access camera on this device.";
      setCameraError(msg);
    }
  }, [facingMode, mode, stopCamera]);

  useEffect(() => {
    if (!capturedFile) {
      startCamera();
    }
    return () => stopCamera();
  }, [capturedFile, startCamera, stopCamera]);

  function capturePhoto() {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File(
          [blob],
          `memora-capture-${Date.now()}.jpg`,
          { type: "image/jpeg" }
        );
        stopCamera();
        setCapturedFile(file);
        setCapturedPreviewUrl(URL.createObjectURL(blob));
      },
      "image/jpeg",
      0.95
    );
  }

  function startVideoRecording() {
    if (!streamRef.current || typeof MediaRecorder === "undefined") {
      setCameraError("Video recording is not supported in this browser.");
      return;
    }
    recordedChunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";

    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
      const file = new File([blob], `memora-video-${Date.now()}.webm`, {
        type: "video/webm",
      });
      stopCamera();
      setCapturedFile(file);
      setCapturedPreviewUrl(URL.createObjectURL(blob));
      setRecording(false);
    };

    recorder.start();
    setRecording(true);
  }

  function stopVideoRecording() {
    mediaRecorderRef.current?.stop();
  }

  function handleRetake() {
    if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
    setCapturedFile(null);
    setCapturedPreviewUrl(null);
    setCaption("");
    setUploadSuccess(false);
    setUploadError(null);
    setUploadProgress(0);
  }

  async function handleUpload() {
    if (!capturedFile) return;
    setUploading(true);
    setUploadError(null);
    setUploadProgress(0);

    try {
      await uploadMediaFile(
        capturedFile,
        { caption: caption.trim() || undefined },
        { onProgress: (pct) => setUploadProgress(pct) }
      );
      setUploadSuccess(true);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to upload captured memory."
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <AppShell>
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Instant Capture
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Capture a moment directly to your private cloud. Nothing is stored locally.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode("PHOTO")}
              disabled={recording || Boolean(capturedFile)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                mode === "PHOTO"
                  ? "bg-[var(--text-primary)] text-[var(--bg-app)] font-medium"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Photo
            </button>
            <button
              type="button"
              onClick={() => setMode("VIDEO")}
              disabled={recording || Boolean(capturedFile)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                mode === "VIDEO"
                  ? "bg-[var(--text-primary)] text-[var(--bg-app)] font-medium"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Video
            </button>
          </div>
        </div>

        {cameraError ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
            <p className="text-sm">{cameraError}</p>
            <Link href="/upload">
              <Button variant="outline" size="sm">
                Go to Upload Center
              </Button>
            </Link>
          </div>
        ) : !capturedFile ? (
          <div className="relative rounded-3xl overflow-hidden bg-black border border-[var(--border)] aspect-[3/4] sm:aspect-[4/3]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />

            <div className="absolute bottom-5 inset-x-0 flex items-center justify-center gap-6">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((m) =>
                    m === "environment" ? "user" : "environment"
                  )
                }
                disabled={recording}
                className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
                title="Switch camera"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>

              {mode === "PHOTO" ? (
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="w-16 h-16 rounded-full border-4 border-white bg-white/25 hover:bg-white/40 transition-colors flex items-center justify-center cursor-pointer"
                  aria-label="Take photo"
                >
                  <Camera className="w-6 h-6 text-white" />
                </button>
              ) : !recording ? (
                <button
                  type="button"
                  onClick={startVideoRecording}
                  className="w-16 h-16 rounded-full border-4 border-white bg-red-500/80 hover:bg-red-500 transition-colors flex items-center justify-center cursor-pointer"
                  aria-label="Start recording"
                >
                  <Video className="w-6 h-6 text-white" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopVideoRecording}
                  className="w-16 h-16 rounded-full border-4 border-white bg-red-600 animate-pulse flex items-center justify-center cursor-pointer"
                  aria-label="Stop recording"
                >
                  <Square className="w-5 h-5 fill-white text-white" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-3xl overflow-hidden bg-black border border-[var(--border)]">
              {capturedFile.type.startsWith("video/") ? (
                <video
                  src={capturedPreviewUrl || undefined}
                  controls
                  playsInline
                  className="w-full max-h-[60vh] object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={capturedPreviewUrl || ""}
                  alt="Captured preview"
                  className="w-full max-h-[60vh] object-contain"
                />
              )}
            </div>

            {uploadSuccess ? (
              <div className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent)]/10 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm">
                  <CheckCircle2 className="w-5 h-5 text-[var(--accent)]" />
                  <span>Saved to your private MEMORA archive!</span>
                </div>
                <Button size="sm" variant="outline" onClick={handleRetake}>
                  Capture Another
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Add an optional caption..."
                  disabled={uploading}
                  className="w-full h-11 px-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />

                {uploadError && (
                  <p className="text-xs text-red-500">{uploadError}</p>
                )}

                {uploading && (
                  <div className="h-1.5 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={handleRetake}
                    disabled={uploading}
                  >
                    <RotateCcw className="w-4 h-4" />
                    Retake
                  </Button>
                  <Button
                    variant="accent"
                    className="flex-1"
                    onClick={handleUpload}
                    disabled={uploading}
                  >
                    <CloudUpload className="w-4 h-4" />
                    {uploading ? `Uploading ${uploadProgress}%` : "Keep in Cloud"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
