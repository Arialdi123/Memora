import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma } from "@/lib/prisma";
import {
  buildThumbnailStorageKey,
  getStorageProvider,
} from "@/lib/storage";
import { processImageBuffer } from "@/lib/media/metadata";
import { serializeMediaItem } from "@/lib/media/serializer";
import { isSupportedVideoMime } from "@/lib/constants/media";

export async function POST(request: Request) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  try {
    const body = (await request.json()) as {
      sessionId?: string;
      mediaId?: string;
      caption?: string;
      width?: number | null;
      height?: number | null;
      durationSeconds?: number | null;
      codec?: string | null;
      captureTimestamp?: string | null;
      thumbnailKey?: string | null;
      deviceInfo?: string | null;
      albumId?: string | null;
    };

    if (!body.sessionId) {
      return NextResponse.json(
        { error: "Missing upload sessionId." },
        { status: 400 }
      );
    }

    const session = await prisma.uploadSession.findFirst({
      where: {
        id: body.sessionId,
        userId: owner.dbUser.id,
      },
    });

    if (!session) {
      return NextResponse.json(
        { error: "Upload session not found." },
        { status: 404 }
      );
    }

    if (session.status === "VERIFIED" && session.mediaId) {
      const existing = await prisma.media.findUnique({
        where: { id: session.mediaId },
      });
      if (existing) {
        return NextResponse.json({
          media: await serializeMediaItem(existing, { includePreviewUrl: true }),
        });
      }
    }

    const storage = getStorageProvider();
    const head = await storage.headObject(session.storageKey);

    if (!head.exists) {
      await prisma.uploadSession.update({
        where: { id: session.id },
        data: {
          status: "FAILED",
          errorMessage: "Uploaded object not found in private storage.",
        },
      });
      return NextResponse.json(
        { error: "Upload verification failed: object not found in cloud storage." },
        { status: 400 }
      );
    }

    const isVideo = isSupportedVideoMime(session.mimeType);
    const mediaType = isVideo ? "VIDEO" : "PHOTO";
    const mediaId = body.mediaId || session.id;

    let width = body.width ?? null;
    let height = body.height ?? null;
    let aspectRatio =
      width && height && height > 0 ? Number((width / height).toFixed(4)) : null;
    let captureTimestamp = body.captureTimestamp
      ? new Date(body.captureTimestamp)
      : new Date();
    if (Number.isNaN(captureTimestamp.getTime())) {
      captureTimestamp = new Date();
    }

    let cameraModel: string | null = null;
    let locationLat: number | null = null;
    let locationLng: number | null = null;
    let exifData: Record<string, unknown> | null = null;
    let thumbnailKey: string | null = null;

    if (!isVideo) {
      // Process image metadata & thumbnail asynchronously-ready (within verify step for instant gallery display)
      const maxProcessBytes = 50 * 1024 * 1024;
      if (Number(session.fileSize) <= maxProcessBytes) {
        try {
          const buffer = await storage.getObjectBytes(session.storageKey);
          const extracted = await processImageBuffer(buffer);
          width = extracted.width ?? width;
          height = extracted.height ?? height;
          aspectRatio = extracted.aspectRatio ?? aspectRatio;
          captureTimestamp = extracted.captureTimestamp ?? captureTimestamp;
          cameraModel = extracted.cameraModel;
          locationLat = extracted.locationLat;
          locationLng = extracted.locationLng;
          exifData = extracted.exifData;

          if (extracted.thumbnailBuffer) {
            thumbnailKey = buildThumbnailStorageKey({
              userId: owner.dbUser.id,
              mediaId,
            });
            await storage.putObject({
              key: thumbnailKey,
              body: extracted.thumbnailBuffer,
              contentType: "image/webp",
            });
          }
        } catch (err) {
          console.warn("Non-fatal image metadata extraction error:", err);
        }
      }
    } else if (body.thumbnailKey) {
      const thumbHead = await storage.headObject(body.thumbnailKey);
      if (thumbHead.exists) {
        thumbnailKey = body.thumbnailKey;
      }
    }

    const actualSize = BigInt(head.contentLength ?? Number(session.fileSize));

    const createdMedia = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
      const media = await tx.media.create({
        data: {
          id: mediaId,
          userId: owner.dbUser.id,
          originalFilename: session.filename,
          storageKey: session.storageKey,
          thumbnailKey,
          mimeType: session.mimeType,
          mediaType,
          fileSize: actualSize,
          checksumSha256: session.checksumSha256,
          width,
          height,
          aspectRatio,
          durationSeconds: isVideo ? (body.durationSeconds ?? null) : null,
          codec: isVideo ? (body.codec ?? null) : null,
          captureTimestamp,
          exifData: exifData
            ? (exifData as Prisma.InputJsonValue)
            : undefined,
          cameraModel,
          locationLat,
          locationLng,
          deviceInfo: body.deviceInfo ?? null,
          caption: body.caption?.trim() || null,
        },
      });

      await tx.uploadSession.update({
        where: { id: session.id },
        data: {
          status: "VERIFIED",
          mediaId: media.id,
        },
      });

      await tx.storageUsage.upsert({
        where: { userId: owner.dbUser.id },
        create: {
          userId: owner.dbUser.id,
          totalBytes: actualSize,
          photoBytes: mediaType === "PHOTO" ? actualSize : BigInt(0),
          videoBytes: mediaType === "VIDEO" ? actualSize : BigInt(0),
          totalItems: 1,
          photoCount: mediaType === "PHOTO" ? 1 : 0,
          videoCount: mediaType === "VIDEO" ? 1 : 0,
        },
        update: {
          totalBytes: { increment: actualSize },
          photoBytes:
            mediaType === "PHOTO" ? { increment: actualSize } : undefined,
          videoBytes:
            mediaType === "VIDEO" ? { increment: actualSize } : undefined,
          totalItems: { increment: 1 },
          photoCount: mediaType === "PHOTO" ? { increment: 1 } : undefined,
          videoCount: mediaType === "VIDEO" ? { increment: 1 } : undefined,
        },
      });

      if (body.albumId) {
        const album = await tx.album.findFirst({
          where: { id: body.albumId, userId: owner.dbUser.id },
        });
        if (album) {
          await tx.albumMedia.create({
            data: {
              albumId: album.id,
              mediaId: media.id,
            },
          });
        }
      }

      return media;
    });

    return NextResponse.json({
      media: await serializeMediaItem(createdMedia, { includePreviewUrl: true }),
    });
  } catch (err) {
    console.error("Upload complete error:", err);
    return NextResponse.json(
      { error: "Failed to verify and record uploaded media." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  try {
    const body = (await request.json()) as {
      sessionId?: string;
      status?: "CANCELLED" | "FAILED";
      errorMessage?: string;
    };

    if (!body.sessionId || !body.status) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    await prisma.uploadSession.updateMany({
      where: { id: body.sessionId, userId: owner.dbUser.id },
      data: {
        status: body.status,
        errorMessage: body.errorMessage ?? null,
      },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to update session." }, { status: 500 });
  }
}
