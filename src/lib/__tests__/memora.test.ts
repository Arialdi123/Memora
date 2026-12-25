import { describe, expect, it, beforeEach, afterEach } from "vitest";
import type { User } from "@supabase/supabase-js";
import { isAuthorizedOwner } from "@/lib/auth/owner";
import {
  getPresetAspectRatioValue,
  validateMediaFile,
} from "@/lib/constants/media";
import {
  buildMediaStorageKey,
  buildThumbnailStorageKey,
} from "@/lib/storage";
import { checkRateLimit } from "@/lib/rate-limit";
import { formatBytes, formatDuration } from "@/lib/utils";

describe("Single-Owner Authorization", () => {
  const originalEmail = process.env.MEMORA_OWNER_EMAIL;
  const originalId = process.env.MEMORA_OWNER_USER_ID;

  beforeEach(() => {
    process.env.MEMORA_OWNER_EMAIL = "owner@memora.test";
    delete process.env.MEMORA_OWNER_USER_ID;
  });

  afterEach(() => {
    process.env.MEMORA_OWNER_EMAIL = originalEmail;
    process.env.MEMORA_OWNER_USER_ID = originalId;
  });

  it("fails closed when owner env vars are missing", () => {
    delete process.env.MEMORA_OWNER_EMAIL;
    delete process.env.MEMORA_OWNER_USER_ID;
    const user = { id: "u1", email: "anyone@test.com" } as User;
    expect(isAuthorizedOwner(user)).toBe(false);
  });

  it("allows matching owner email case-insensitively", () => {
    const user = { id: "u1", email: "OWNER@memora.test" } as User;
    expect(isAuthorizedOwner(user)).toBe(true);
  });

  it("rejects non-owner email", () => {
    const user = { id: "u2", email: "intruder@memora.test" } as User;
    expect(isAuthorizedOwner(user)).toBe(false);
  });

  it("enforces MEMORA_OWNER_USER_ID when configured", () => {
    process.env.MEMORA_OWNER_USER_ID = "owner-uuid-123";
    expect(
      isAuthorizedOwner({ id: "other-uuid", email: "owner@memora.test" } as User)
    ).toBe(false);
    expect(
      isAuthorizedOwner({ id: "owner-uuid-123", email: "owner@memora.test" } as User)
    ).toBe(true);
  });
});

describe("Media Validation & Aspect Ratio System", () => {
  it("accepts supported photo and video formats", () => {
    expect(validateMediaFile("image/jpeg", 1024)).toEqual({
      valid: true,
      mediaType: "PHOTO",
    });
    expect(validateMediaFile("image/heic", 5_000_000)).toEqual({
      valid: true,
      mediaType: "PHOTO",
    });
    expect(validateMediaFile("video/mp4", 25_000_000)).toEqual({
      valid: true,
      mediaType: "VIDEO",
    });
    expect(validateMediaFile("video/webm", 10_000_000)).toEqual({
      valid: true,
      mediaType: "VIDEO",
    });
  });

  it("rejects unsupported MIME types and oversized files", () => {
    expect(validateMediaFile("application/pdf", 1024).valid).toBe(false);
    expect(validateMediaFile("image/jpeg", 0).valid).toBe(false);
    expect(validateMediaFile("image/jpeg", 150 * 1024 * 1024).valid).toBe(false);
  });

  it("computes non-destructive aspect ratio presets accurately", () => {
    expect(getPresetAspectRatioValue("ORIGINAL", 1.5)).toBe(1.5);
    expect(getPresetAspectRatioValue("1:1", 1.5)).toBe(1);
    expect(getPresetAspectRatioValue("4:5", 1.5)).toBeCloseTo(0.8);
    expect(getPresetAspectRatioValue("16:9", 1.5)).toBeCloseTo(16 / 9);
    expect(getPresetAspectRatioValue("CUSTOM", 1.5, 2.1)).toBe(2.1);
  });
});

describe("Storage Keys, Formatting & Rate Limiting", () => {
  it("builds deterministic private R2 keys", () => {
    const key = buildMediaStorageKey({
      userId: "user-1",
      mediaId: "media-1",
      filename: "my photo (1).jpg",
    });
    expect(key).toMatch(/^originals\/user-1\/\d{4}\/\d{2}\/media-1-my_photo__1_\.jpg$/);

    expect(
      buildThumbnailStorageKey({ userId: "user-1", mediaId: "media-1" })
    ).toBe("thumbnails/user-1/media-1.webp");
  });

  it("formats bytes and video durations", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1024 * 1024)).toBe("1.0 MB");
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(3661)).toBe("1:01:01");
  });

  it("enforces rate limits per key", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(false);
  });
});
