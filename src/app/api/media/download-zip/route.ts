import { NextResponse } from "next/server";
import type { Media } from "@prisma/client";
import JSZip from "jszip";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma } from "@/lib/prisma";
import { getStorageProvider } from "@/lib/storage";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  const rl = checkRateLimit(`zip-download:${owner.dbUser.id}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many archive export requests. Please wait a moment." },
      { status: 429 }
    );
  }

  try {
    const body = (await request.json()) as {
      mediaIds?: string[];
      albumId?: string;
    };

    let archiveName = "memora-memories.zip";
    let items: Media[];

    if (body.albumId) {
      const album = await prisma.album.findFirst({
        where: { id: body.albumId, userId: owner.dbUser.id },
        include: {
          items: {
            include: { media: true },
            orderBy: { position: "asc" },
          },
        },
      });
      if (!album) {
        return NextResponse.json({ error: "Album not found." }, { status: 404 });
      }
      archiveName = `${album.title.replace(/[^a-zA-Z0-9._-]/g, "_") || "album"}.zip`;
      items = album.items.map((i: { media: Media }) => i.media);
    } else if (Array.isArray(body.mediaIds) && body.mediaIds.length > 0) {
      items = await prisma.media.findMany({
        where: {
          userId: owner.dbUser.id,
          id: { in: body.mediaIds.slice(0, 100) },
        },
      });
    } else {
      return NextResponse.json(
        { error: "Provide mediaIds or albumId to export." },
        { status: 400 }
      );
    }

    if (items.length === 0) {
      return NextResponse.json(
        { error: "No memories found for export." },
        { status: 404 }
      );
    }

    // Safety cap for synchronous serverless ZIP export (500 MB)
    const totalBytes = items.reduce(
      (acc: number, m: Media) => acc + Number(m.fileSize),
      0
    );
    if (totalBytes > 500 * 1024 * 1024) {
      return NextResponse.json(
        {
          error:
            "Selection exceeds 500 MB for single ZIP export. Please download in smaller batches or individually.",
        },
        { status: 413 }
      );
    }

    const storage = getStorageProvider();
    const zip = new JSZip();
    const usedNames = new Map<string, number>();

    for (const item of items) {
      const bytes = await storage.getObjectBytes(item.storageKey);
      let name = item.originalFilename;
      const count = usedNames.get(name) ?? 0;
      if (count > 0) {
        const dotIdx = name.lastIndexOf(".");
        if (dotIdx > 0) {
          name = `${name.slice(0, dotIdx)}_${count}${name.slice(dotIdx)}`;
        } else {
          name = `${name}_${count}`;
        }
      }
      usedNames.set(item.originalFilename, count + 1);
      // Store without recompressing to preserve original bytes & speed
      zip.file(name, bytes, { compression: "STORE" });
    }

    const zipBuffer = await zip.generateAsync({
      type: "uint8array",
      compression: "STORE",
    });

    return new NextResponse(Buffer.from(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${archiveName}"`,
        "Content-Length": String(zipBuffer.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("ZIP export error:", err);
    return NextResponse.json(
      { error: "Failed to build ZIP archive." },
      { status: 500 }
    );
  }
}
