import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { serializeMediaItem } from "@/lib/media/serializer";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  const { id } = await context.params;
  const item = await prisma.media.findFirst({
    where: { id, userId: owner.dbUser.id },
  });

  if (!item) {
    return NextResponse.json({ error: "Memory not found." }, { status: 404 });
  }

  return NextResponse.json({
    media: await serializeMediaItem(item, { includePreviewUrl: true }),
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  const { id } = await context.params;

  try {
    const existing = await prisma.media.findFirst({
      where: { id, userId: owner.dbUser.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Memory not found." }, { status: 404 });
    }

    const body = (await request.json()) as {
      caption?: string | null;
      isFavorite?: boolean;
      displayAspectRatio?: string;
      displayFitMode?: "FIT" | "FILL";
      cropConfig?: Record<string, unknown> | null;
      captureTimestamp?: string;
    };

    const data: Prisma.MediaUpdateInput = {};

    if (body.caption !== undefined) {
      data.caption = body.caption?.trim() || null;
    }

    if (typeof body.isFavorite === "boolean") {
      data.isFavorite = body.isFavorite;
      data.favoritedAt = body.isFavorite ? new Date() : null;
    }

    if (body.displayAspectRatio !== undefined) {
      data.displayAspectRatio = body.displayAspectRatio;
    }

    if (body.displayFitMode === "FIT" || body.displayFitMode === "FILL") {
      data.displayFitMode = body.displayFitMode;
    }

    if (body.cropConfig !== undefined) {
      data.cropConfig = body.cropConfig
        ? (body.cropConfig as Prisma.InputJsonValue)
        : undefined;
    }

    if (body.captureTimestamp) {
      const parsed = new Date(body.captureTimestamp);
      if (!Number.isNaN(parsed.getTime())) {
        data.captureTimestamp = parsed;
      }
    }

    const updated = await prisma.media.update({
      where: { id: existing.id },
      data,
    });

    return NextResponse.json({
      media: await serializeMediaItem(updated, { includePreviewUrl: true }),
    });
  } catch (err) {
    console.error("Update media error:", err);
    return NextResponse.json(
      { error: "Failed to update memory." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  const { id } = await context.params;

  try {
    const existing = await prisma.media.findFirst({
      where: { id, userId: owner.dbUser.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Memory not found." }, { status: 404 });
    }

    const storage = getStorageProvider();
    const keysToDelete = [existing.storageKey];
    if (existing.thumbnailKey) keysToDelete.push(existing.thumbnailKey);

    await storage.deleteObjects(keysToDelete);

    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.media.delete({ where: { id: existing.id } });

      const usage = await tx.storageUsage.findUnique({
        where: { userId: owner.dbUser.id },
      });

      if (usage) {
        const nextTotal =
          usage.totalBytes > existing.fileSize
            ? usage.totalBytes - existing.fileSize
            : BigInt(0);
        const nextPhotoBytes =
          existing.mediaType === "PHOTO"
            ? usage.photoBytes > existing.fileSize
              ? usage.photoBytes - existing.fileSize
              : BigInt(0)
            : usage.photoBytes;
        const nextVideoBytes =
          existing.mediaType === "VIDEO"
            ? usage.videoBytes > existing.fileSize
              ? usage.videoBytes - existing.fileSize
              : BigInt(0)
            : usage.videoBytes;

        await tx.storageUsage.update({
          where: { userId: owner.dbUser.id },
          data: {
            totalBytes: nextTotal,
            photoBytes: nextPhotoBytes,
            videoBytes: nextVideoBytes,
            totalItems: Math.max(0, usage.totalItems - 1),
            photoCount:
              existing.mediaType === "PHOTO"
                ? Math.max(0, usage.photoCount - 1)
                : usage.photoCount,
            videoCount:
              existing.mediaType === "VIDEO"
                ? Math.max(0, usage.videoCount - 1)
                : usage.videoCount,
          },
        });
      }
    });

    return NextResponse.json({ ok: true, deletedId: existing.id });
  } catch (err) {
    console.error("Delete media error:", err);
    return NextResponse.json(
      { error: "Failed to safely delete memory." },
      { status: 500 }
    );
  }
}
