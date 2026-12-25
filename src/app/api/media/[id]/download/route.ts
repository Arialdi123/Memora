import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  const rl = checkRateLimit(`download:${owner.dbUser.id}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Download rate limit reached. Please wait a moment." },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  const item = await prisma.media.findFirst({
    where: { id, userId: owner.dbUser.id },
  });

  if (!item) {
    return NextResponse.json({ error: "Memory not found." }, { status: 404 });
  }

  try {
    const storage = getStorageProvider();
    const downloadUrl = await storage.getSignedDownloadUrl({
      key: item.storageKey,
      filename: item.originalFilename,
    });

    return NextResponse.json({
      downloadUrl,
      filename: item.originalFilename,
      fileSize: Number(item.fileSize),
      mimeType: item.mimeType,
    });
  } catch (err) {
    console.error("Signed download URL error:", err);
    return NextResponse.json(
      { error: "Unable to generate download URL." },
      { status: 500 }
    );
  }
}
