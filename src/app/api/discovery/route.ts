import { NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth/owner";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { serializeMediaItem, serializeMediaList } from "@/lib/media/serializer";

export async function GET() {
  const { owner, response } = await requireOwnerApi();
  if (response || !owner) return response!;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      recentlyUploaded: [],
      todaysMemories: [],
      onThisDay: [],
      randomMemory: null,
      monthlyMemories: [],
      yearlyMemories: [],
      stats: {
        totalPhotos: 0,
        totalVideos: 0,
        totalItems: 0,
        totalBytes: 0,
        photoBytes: 0,
        videoBytes: 0,
        quotaBytes: null,
      },
    });
  }

  const userId = owner.dbUser.id;
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;
  const currentDay = now.getUTCDate();

  try {
    const [recentRaw, allForDates, usage] = await Promise.all([
      prisma.media.findMany({
        where: { userId },
        orderBy: { uploadTimestamp: "desc" },
        take: 12,
      }),
      prisma.media.findMany({
        where: { userId },
        orderBy: { captureTimestamp: "desc" },
        select: {
          id: true,
          captureTimestamp: true,
        },
      }),
      prisma.storageUsage.findUnique({ where: { userId } }),
    ]);

    const todayIds: string[] = [];
    const onThisDayIds: string[] = [];
    const monthBuckets = new Map<string, string>();
    const yearBuckets = new Map<number, string>();

    for (const row of allForDates) {
      const d = row.captureTimestamp;
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const day = d.getUTCDate();

      if (m === currentMonth && day === currentDay) {
        if (y === currentYear) {
          todayIds.push(row.id);
        } else {
          onThisDayIds.push(row.id);
        }
      }

      const monthKey = `${y}-${String(m).padStart(2, "0")}`;
      if (!monthBuckets.has(monthKey) && monthBuckets.size < 6) {
        monthBuckets.set(monthKey, row.id);
      }

      if (y < currentYear && !yearBuckets.has(y) && yearBuckets.size < 6) {
        yearBuckets.set(y, row.id);
      }
    }

    const randomId =
      allForDates.length > 0
        ? allForDates[Math.floor(Math.random() * allForDates.length)].id
        : null;

    const highlightIds = Array.from(
      new Set([
        ...todayIds.slice(0, 12),
        ...onThisDayIds.slice(0, 12),
        ...Array.from(monthBuckets.values()),
        ...Array.from(yearBuckets.values()),
        ...(randomId ? [randomId] : []),
      ])
    );

    const highlightRecords =
      highlightIds.length > 0
        ? await prisma.media.findMany({
            where: { id: { in: highlightIds }, userId },
          })
        : [];

    const serializedMap = new Map(
      (await serializeMediaList(highlightRecords)).map((m) => [m.id, m])
    );

    const recentlyUploaded = await serializeMediaList(recentRaw);
    const todaysMemories = todayIds
      .slice(0, 12)
      .map((id) => serializedMap.get(id))
      .filter(Boolean);
    const onThisDay = onThisDayIds
      .slice(0, 12)
      .map((id) => serializedMap.get(id))
      .filter(Boolean);
    const randomMemory = randomId ? (serializedMap.get(randomId) ?? null) : null;

    const monthlyMemories = Array.from(monthBuckets.entries())
      .map(([key, id]) => ({
        monthKey: key,
        cover: serializedMap.get(id) ?? null,
      }))
      .filter((entry) => entry.cover !== null);

    const yearlyMemories = Array.from(yearBuckets.entries())
      .map(([year, id]) => ({
        year,
        cover: serializedMap.get(id) ?? null,
      }))
      .filter((entry) => entry.cover !== null);

    const quotaBytes =
      owner.dbUser.settings?.storageQuotaBytes ??
      (process.env.MEMORA_STORAGE_QUOTA_BYTES
        ? BigInt(process.env.MEMORA_STORAGE_QUOTA_BYTES)
        : null);

    return NextResponse.json({
      recentlyUploaded,
      todaysMemories,
      onThisDay,
      randomMemory: randomMemory ?? (recentlyUploaded[0] ? await serializeMediaItem(recentRaw[0]) : null),
      monthlyMemories,
      yearlyMemories,
      stats: {
        totalPhotos: usage?.photoCount ?? 0,
        totalVideos: usage?.videoCount ?? 0,
        totalItems: usage?.totalItems ?? 0,
        totalBytes: Number(usage?.totalBytes ?? 0),
        photoBytes: Number(usage?.photoBytes ?? 0),
        videoBytes: Number(usage?.videoBytes ?? 0),
        quotaBytes: quotaBytes !== null ? Number(quotaBytes) : null,
      },
    });
  } catch (err) {
    console.error("Discovery error:", err);
    return NextResponse.json(
      { error: "Unable to load memory discovery." },
      { status: 500 }
    );
  }
}
