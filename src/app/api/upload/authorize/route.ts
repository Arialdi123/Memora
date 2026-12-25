import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { validateMediaFile } from "@/lib/constants/media";
import {
  buildMediaStorageKey,
  buildThumbnailStorageKey,
  getStorageProvider,
} from "@/lib/storage";

export async function POST(request: Request) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  const rl = checkRateLimit(`upload-auth:${owner.dbUser.id}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many upload requests. Please wait a moment." },
      { status: 429 }
    );
  }

  try {
    const body = (await request.json()) as {
      filename?: string;
      mimeType?: string;
      fileSize?: number;
      checksumSha256?: string;
    };

    const filename = body.filename?.trim();
    const mimeType = body.mimeType?.trim();
    const fileSize = Number(body.fileSize);
    const checksumSha256 = body.checksumSha256?.trim() || null;

    if (!filename || !mimeType || !Number.isFinite(fileSize)) {
      return NextResponse.json(
        { error: "Missing required file metadata (filename, mimeType, fileSize)." },
        { status: 400 }
      );
    }

    const validation = validateMediaFile(mimeType, fileSize);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    // Check storage quota if configured
    const quotaBytes =
      owner.dbUser.settings?.storageQuotaBytes ??
      (process.env.MEMORA_STORAGE_QUOTA_BYTES
        ? BigInt(process.env.MEMORA_STORAGE_QUOTA_BYTES)
        : null);

    if (quotaBytes !== null && owner.dbUser.storageUsage) {
      const projected = owner.dbUser.storageUsage.totalBytes + BigInt(fileSize);
      if (projected > quotaBytes) {
        return NextResponse.json(
          { error: "Storage quota exceeded. Free up space or increase your quota." },
          { status: 413 }
        );
      }
    }

    // Duplicate detection by SHA-256 checksum
    if (checksumSha256) {
      const existing = await prisma.media.findFirst({
        where: {
          userId: owner.dbUser.id,
          checksumSha256,
        },
        select: { id: true, originalFilename: true },
      });

      if (existing) {
        return NextResponse.json(
          {
            error: `Duplicate detected: "${existing.originalFilename}" is already archived in MEMORA.`,
            duplicateMediaId: existing.id,
          },
          { status: 409 }
        );
      }
    }

    const mediaId = randomUUID();
    const storageKey = buildMediaStorageKey({
      userId: owner.dbUser.id,
      mediaId,
      filename,
    });

    const ttlSeconds = Number.parseInt(
      process.env.SIGNED_URL_UPLOAD_TTL_SECONDS || "900",
      10
    );
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    const storage = getStorageProvider();
    const uploadUrl = await storage.getSignedUploadUrl({
      key: storageKey,
      contentType: mimeType,
      contentLength: fileSize,
      expiresInSeconds: ttlSeconds,
    });

    let thumbnailKey: string | null = null;
    let thumbnailUploadUrl: string | null = null;

    if (validation.mediaType === "VIDEO") {
      thumbnailKey = buildThumbnailStorageKey({
        userId: owner.dbUser.id,
        mediaId,
      });
      thumbnailUploadUrl = await storage.getSignedUploadUrl({
        key: thumbnailKey,
        contentType: "image/webp",
        contentLength: 2 * 1024 * 1024, // max 2 MB client thumbnail
        expiresInSeconds: ttlSeconds,
      });
    }

    const session = await prisma.uploadSession.create({
      data: {
        userId: owner.dbUser.id,
        filename,
        mimeType,
        fileSize: BigInt(fileSize),
        checksumSha256,
        storageKey,
        status: "PENDING",
        expiresAt,
      },
    });

    return NextResponse.json({
      sessionId: session.id,
      mediaId,
      mediaType: validation.mediaType,
      storageKey,
      uploadUrl,
      thumbnailKey,
      thumbnailUploadUrl,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    console.error("Upload authorize error:", err);
    return NextResponse.json(
      { error: "Unable to authorize upload. Check storage configuration." },
      { status: 500 }
    );
  }
}
