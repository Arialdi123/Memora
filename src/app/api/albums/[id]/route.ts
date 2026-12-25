import { NextResponse } from "next/server";
import type { Media } from "@prisma/client";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma } from "@/lib/prisma";
import { serializeMediaList } from "@/lib/media/serializer";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  const { id } = await context.params;
  const album = await prisma.album.findFirst({
    where: { id, userId: owner.dbUser.id },
    include: {
      items: {
        orderBy: [{ position: "asc" }, { addedAt: "desc" }],
        include: { media: true },
      },
    },
  });

  if (!album) {
    return NextResponse.json({ error: "Album not found." }, { status: 404 });
  }

  const media = await serializeMediaList(
    album.items.map((i: { media: Media }) => i.media)
  );

  return NextResponse.json({
    album: {
      id: album.id,
      title: album.title,
      description: album.description,
      coverMediaId: album.coverMediaId,
      itemCount: media.length,
      createdAt: album.createdAt.toISOString(),
      updatedAt: album.updatedAt.toISOString(),
    },
    items: media,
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
    const existing = await prisma.album.findFirst({
      where: { id, userId: owner.dbUser.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Album not found." }, { status: 404 });
    }

    const body = (await request.json()) as {
      title?: string;
      description?: string | null;
      coverMediaId?: string | null;
    };

    const updated = await prisma.album.update({
      where: { id: existing.id },
      data: {
        ...(body.title !== undefined && body.title.trim()
          ? { title: body.title.trim().slice(0, 120) }
          : {}),
        ...(body.description !== undefined
          ? { description: body.description?.trim() || null }
          : {}),
        ...(body.coverMediaId !== undefined
          ? { coverMediaId: body.coverMediaId || null }
          : {}),
      },
    });

    return NextResponse.json({
      album: {
        id: updated.id,
        title: updated.title,
        description: updated.description,
        coverMediaId: updated.coverMediaId,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("Update album error:", err);
    return NextResponse.json(
      { error: "Failed to update album." },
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

  // Deleting an album only removes the album and album_media links; original media remains intact.
  const deleted = await prisma.album.deleteMany({
    where: { id, userId: owner.dbUser.id },
  });

  if (deleted.count === 0) {
    return NextResponse.json({ error: "Album not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
