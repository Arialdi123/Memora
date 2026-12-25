import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  const { id } = await context.params;

  try {
    const album = await prisma.album.findFirst({
      where: { id, userId: owner.dbUser.id },
    });
    if (!album) {
      return NextResponse.json({ error: "Album not found." }, { status: 404 });
    }

    const body = (await request.json()) as { mediaIds?: string[] };
    const mediaIds = Array.isArray(body.mediaIds) ? body.mediaIds : [];
    if (mediaIds.length === 0) {
      return NextResponse.json({ error: "No mediaIds provided." }, { status: 400 });
    }

    const ownedMedia = await prisma.media.findMany({
      where: { userId: owner.dbUser.id, id: { in: mediaIds } },
      select: { id: true },
    });

    await prisma.albumMedia.createMany({
      data: ownedMedia.map((m: { id: string }) => ({
        albumId: album.id,
        mediaId: m.id,
      })),
      skipDuplicates: true,
    });

    return NextResponse.json({ ok: true, addedCount: ownedMedia.length });
  } catch (err) {
    console.error("Add album items error:", err);
    return NextResponse.json(
      { error: "Failed to add memories to album." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  const { id } = await context.params;

  try {
    const album = await prisma.album.findFirst({
      where: { id, userId: owner.dbUser.id },
    });
    if (!album) {
      return NextResponse.json({ error: "Album not found." }, { status: 404 });
    }

    const body = (await request.json()) as { mediaIds?: string[] };
    const mediaIds = Array.isArray(body.mediaIds) ? body.mediaIds : [];
    if (mediaIds.length === 0) {
      return NextResponse.json({ error: "No mediaIds provided." }, { status: 400 });
    }

    await prisma.albumMedia.deleteMany({
      where: {
        albumId: album.id,
        mediaId: { in: mediaIds },
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Remove album items error:", err);
    return NextResponse.json(
      { error: "Failed to remove memories from album." },
      { status: 500 }
    );
  }
}
