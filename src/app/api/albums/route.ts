import { NextResponse } from "next/server";
import type { Album, Media } from "@prisma/client";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";

export async function GET() {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ albums: [] });
  }

  try {
    const albums = await prisma.album.findMany({
      where: { userId: owner.dbUser.id },
      orderBy: { updatedAt: "desc" },
      include: {
        coverMedia: true,
        _count: { select: { items: true } },
        items: {
          take: 1,
          orderBy: { addedAt: "desc" },
          include: { media: true },
        },
      },
    });

    let storage: ReturnType<typeof getStorageProvider> | null = null;
    try {
      storage = getStorageProvider();
    } catch {
      storage = null;
    }

    type AlbumWithCover = Album & {
      coverMedia: Media | null;
      _count: { items: number };
      items: { media: Media }[];
    };

    const serialized = await Promise.all(
      (albums as AlbumWithCover[]).map(async (album: AlbumWithCover) => {
        const coverSource = album.coverMedia ?? album.items[0]?.media ?? null;
        let coverUrl: string | null = null;
        if (storage && coverSource) {
          const key = coverSource.thumbnailKey || coverSource.storageKey;
          try {
            coverUrl = await storage.getSignedPreviewUrl({ key });
          } catch {
            coverUrl = null;
          }
        }

        return {
          id: album.id,
          title: album.title,
          description: album.description,
          coverMediaId: album.coverMediaId,
          coverUrl,
          itemCount: album._count.items,
          createdAt: album.createdAt.toISOString(),
          updatedAt: album.updatedAt.toISOString(),
        };
      })
    );

    return NextResponse.json({ albums: serialized });
  } catch (err) {
    console.error("List albums error:", err);
    return NextResponse.json(
      { error: "Unable to load albums." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  try {
    const body = (await request.json()) as {
      title?: string;
      description?: string;
      coverMediaId?: string;
    };

    const title = body.title?.trim();
    if (!title) {
      return NextResponse.json(
        { error: "Album title is required." },
        { status: 400 }
      );
    }

    const album = await prisma.album.create({
      data: {
        userId: owner.dbUser.id,
        title: title.slice(0, 120),
        description: body.description?.trim() || null,
        coverMediaId: body.coverMediaId || null,
      },
    });

    return NextResponse.json({
      album: {
        id: album.id,
        title: album.title,
        description: album.description,
        coverMediaId: album.coverMediaId,
        coverUrl: null,
        itemCount: 0,
        createdAt: album.createdAt.toISOString(),
        updatedAt: album.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("Create album error:", err);
    return NextResponse.json(
      { error: "Failed to create album." },
      { status: 500 }
    );
  }
}
