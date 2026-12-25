import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { serializeMediaList } from "@/lib/media/serializer";

export async function GET(request: Request) {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      items: [],
      total: 0,
      page: 1,
      limit: 40,
      hasMore: false,
    });
  }

  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type")?.toUpperCase();
    const favorite = searchParams.get("favorite");
    const albumId = searchParams.get("albumId");
    const search = searchParams.get("search")?.trim();
    const sort = searchParams.get("sort")?.toUpperCase() || "NEWEST";
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const year = searchParams.get("year");
    const month = searchParams.get("month");
    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(searchParams.get("limit") || "40", 10))
    );

    const where: Prisma.MediaWhereInput = {
      userId: owner.dbUser.id,
    };

    if (type === "PHOTO" || type === "VIDEO") {
      where.mediaType = type;
    }

    if (favorite === "true") {
      where.isFavorite = true;
    }

    if (albumId) {
      where.albumItems = {
        some: { albumId },
      };
    }

    if (search) {
      where.OR = [
        { caption: { contains: search, mode: "insensitive" } },
        { originalFilename: { contains: search, mode: "insensitive" } },
        { cameraModel: { contains: search, mode: "insensitive" } },
      ];
    }

    if (dateFrom || dateTo) {
      where.captureTimestamp = {
        ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
        ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999Z`) } : {}),
      };
    } else if (year) {
      const y = Number.parseInt(year, 10);
      if (Number.isFinite(y)) {
        if (month) {
          const m = Number.parseInt(month, 10);
          if (Number.isFinite(m) && m >= 1 && m <= 12) {
            const start = new Date(Date.UTC(y, m - 1, 1));
            const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
            where.captureTimestamp = { gte: start, lte: end };
          }
        } else {
          const start = new Date(Date.UTC(y, 0, 1));
          const end = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
          where.captureTimestamp = { gte: start, lte: end };
        }
      }
    }

    let orderBy: Prisma.MediaOrderByWithRelationInput = {
      captureTimestamp: "desc",
    };
    if (sort === "OLDEST") orderBy = { captureTimestamp: "asc" };
    else if (sort === "LARGEST") orderBy = { fileSize: "desc" };
    else if (sort === "SMALLEST") orderBy = { fileSize: "asc" };

    const [items, total] = await Promise.all([
      prisma.media.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.media.count({ where }),
    ]);

    const serialized = await serializeMediaList(items);

    return NextResponse.json({
      items: serialized,
      total,
      page,
      limit,
      hasMore: page * limit < total,
    });
  } catch (err) {
    console.error("List media error:", err);
    return NextResponse.json(
      { error: "Unable to load media archive." },
      { status: 500 }
    );
  }
}
