import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";

export async function GET() {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      account: {
        id: owner.dbUser.id,
        email: owner.dbUser.email,
        displayName: owner.dbUser.displayName,
      },
      settings: {
        defaultLayout: "ORIGINAL",
        defaultAspectRatio: "ORIGINAL",
        defaultFitMode: "FIT",
        thumbnailSize: "MEDIUM",
        defaultSort: "NEWEST",
        theme: "SYSTEM",
      },
      storage: {
        totalBytes: 0,
        photoBytes: 0,
        videoBytes: 0,
        totalItems: 0,
        photoCount: 0,
        videoCount: 0,
        quotaBytes: null,
      },
    });
  }

  const settings = await prisma.userSettings.findUnique({
    where: { userId: owner.dbUser.id },
  });
  const usage = await prisma.storageUsage.findUnique({
    where: { userId: owner.dbUser.id },
  });

  const quotaBytes =
    settings?.storageQuotaBytes ??
    (process.env.MEMORA_STORAGE_QUOTA_BYTES
      ? BigInt(process.env.MEMORA_STORAGE_QUOTA_BYTES)
      : null);

  return NextResponse.json({
    account: {
      id: owner.dbUser.id,
      email: owner.dbUser.email,
      displayName: owner.dbUser.displayName,
    },
    settings: {
      defaultLayout: settings?.defaultLayout ?? "ORIGINAL",
      defaultAspectRatio: settings?.defaultAspectRatio ?? "ORIGINAL",
      defaultFitMode: settings?.defaultFitMode ?? "FIT",
      thumbnailSize: settings?.thumbnailSize ?? "MEDIUM",
      defaultSort: settings?.defaultSort ?? "NEWEST",
      theme: settings?.theme ?? "SYSTEM",
    },
    storage: {
      totalBytes: Number(usage?.totalBytes ?? 0),
      photoBytes: Number(usage?.photoBytes ?? 0),
      videoBytes: Number(usage?.videoBytes ?? 0),
      totalItems: usage?.totalItems ?? 0,
      photoCount: usage?.photoCount ?? 0,
      videoCount: usage?.videoCount ?? 0,
      quotaBytes: quotaBytes !== null ? Number(quotaBytes) : null,
    },
  });
}

export async function PATCH(request: Request) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  try {
    const body = (await request.json()) as {
      displayName?: string;
      defaultLayout?: "MASONRY" | "GRID" | "ORIGINAL";
      defaultAspectRatio?: string;
      defaultFitMode?: "FIT" | "FILL";
      thumbnailSize?: "SMALL" | "MEDIUM" | "LARGE";
      defaultSort?: "NEWEST" | "OLDEST" | "LARGEST" | "SMALLEST";
      theme?: "LIGHT" | "DARK" | "SYSTEM";
    };

    if (body.displayName !== undefined) {
      await prisma.user.update({
        where: { id: owner.dbUser.id },
        data: { displayName: body.displayName.trim() || null },
      });
    }

    const updateData: Prisma.UserSettingsUpdateInput = {};
    if (body.defaultLayout) updateData.defaultLayout = body.defaultLayout;
    if (body.defaultAspectRatio)
      updateData.defaultAspectRatio = body.defaultAspectRatio;
    if (body.defaultFitMode) updateData.defaultFitMode = body.defaultFitMode;
    if (body.thumbnailSize) updateData.thumbnailSize = body.thumbnailSize;
    if (body.defaultSort) updateData.defaultSort = body.defaultSort;
    if (body.theme) updateData.theme = body.theme;

    const updated = await prisma.userSettings.upsert({
      where: { userId: owner.dbUser.id },
      create: {
        userId: owner.dbUser.id,
        defaultLayout: body.defaultLayout ?? "ORIGINAL",
        defaultAspectRatio: body.defaultAspectRatio ?? "ORIGINAL",
        defaultFitMode: body.defaultFitMode ?? "FIT",
        thumbnailSize: body.thumbnailSize ?? "MEDIUM",
        defaultSort: body.defaultSort ?? "NEWEST",
        theme: body.theme ?? "SYSTEM",
      },
      update: updateData,
    });

    return NextResponse.json({
      settings: {
        defaultLayout: updated.defaultLayout,
        defaultAspectRatio: updated.defaultAspectRatio,
        defaultFitMode: updated.defaultFitMode,
        thumbnailSize: updated.thumbnailSize,
        defaultSort: updated.defaultSort,
        theme: updated.theme,
      },
    });
  } catch (err) {
    console.error("Update settings error:", err);
    return NextResponse.json(
      { error: "Failed to save settings." },
      { status: 500 }
    );
  }
}
