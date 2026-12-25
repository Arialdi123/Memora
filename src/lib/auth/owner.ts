import { NextResponse } from "next/server";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";

const DEFAULT_LOCAL_OWNER_ID = "00000000-0000-0000-0000-000000000001";
const EPOCH_DATE = new Date(0);

export class AuthError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function isAuthDisabled(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return (
    process.env.MEMORA_DISABLE_AUTH === "true" ||
    !url ||
    !anonKey ||
    url.includes("your-project-ref.supabase.co")
  );
}

export function isAuthorizedOwner(user: SupabaseUser | null): boolean {
  if (!user || !user.email) return false;

  const configuredEmail = process.env.MEMORA_OWNER_EMAIL?.trim().toLowerCase();
  const configuredUserId = process.env.MEMORA_OWNER_USER_ID?.trim();

  if (!configuredEmail && !configuredUserId) {
    return false;
  }

  if (configuredEmail && user.email.toLowerCase() !== configuredEmail) {
    return false;
  }

  if (configuredUserId && user.id !== configuredUserId) {
    return false;
  }

  return true;
}

export async function ensureOwnerRecords(user: SupabaseUser) {
  const email = user.email!;
  const quotaEnv = process.env.MEMORA_STORAGE_QUOTA_BYTES;
  const parsedQuota = quotaEnv ? BigInt(quotaEnv) : null;

  const dbUser = await prisma.user.upsert({
    where: { id: user.id },
    update: {
      email,
      displayName:
        (user.user_metadata?.full_name as string | undefined) ??
        (user.user_metadata?.name as string | undefined) ??
        undefined,
      avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? undefined,
    },
    create: {
      id: user.id,
      email,
      displayName:
        (user.user_metadata?.full_name as string | undefined) ??
        (user.user_metadata?.name as string | undefined) ??
        email.split("@")[0],
      avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? null,
      settings: {
        create: {
          storageQuotaBytes: parsedQuota,
        },
      },
      storageUsage: {
        create: {},
      },
    },
    include: {
      settings: true,
      storageUsage: true,
    },
  });

  if (!dbUser.settings) {
    await prisma.userSettings.create({
      data: { userId: dbUser.id, storageQuotaBytes: parsedQuota },
    });
  }

  if (!dbUser.storageUsage) {
    await prisma.storageUsage.create({
      data: { userId: dbUser.id },
    });
  }

  return dbUser;
}

async function getLocalOwner() {
  const id = process.env.MEMORA_OWNER_USER_ID?.trim() || DEFAULT_LOCAL_OWNER_ID;
  const email = process.env.MEMORA_OWNER_EMAIL?.trim() || "owner@memora.local";
  const mockSupabaseUser = {
    id,
    email,
    user_metadata: { name: "Owner" },
  } as unknown as SupabaseUser;

  if (isDatabaseConfigured()) {
    try {
      const dbUser = await ensureOwnerRecords(mockSupabaseUser);
      return { supabaseUser: mockSupabaseUser, dbUser };
    } catch {
      // Fall through if DB is unreachable or not migrated yet
    }
  }

  return {
    supabaseUser: mockSupabaseUser,
    dbUser: {
      id,
      email,
      displayName: "Owner",
      avatarUrl: null,
      createdAt: EPOCH_DATE,
      updatedAt: EPOCH_DATE,
      settings: null,
      storageUsage: null,
    },
  };
}

export async function getAuthenticatedOwner() {
  if (isAuthDisabled()) {
    return getLocalOwner();
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return null;
    }

    if (!isAuthorizedOwner(user)) {
      return null;
    }

    const dbUser = await ensureOwnerRecords(user);
    return { supabaseUser: user, dbUser };
  } catch {
    return null;
  }
}

export async function requireOwner() {
  if (isAuthDisabled()) {
    return getLocalOwner();
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new AuthError("Authentication required.", 401);
  }

  if (!isAuthorizedOwner(user)) {
    throw new AuthError(
      "Access denied. This MEMORA archive belongs exclusively to its private owner.",
      403
    );
  }

  const dbUser = await ensureOwnerRecords(user);
  return { supabaseUser: user, dbUser };
}

export async function requireOwnerApi() {
  try {
    const owner = await requireOwner();
    return { owner, response: null as NextResponse | null };
  } catch (err) {
    if (err instanceof AuthError) {
      return {
        owner: null,
        response: NextResponse.json({ error: err.message }, { status: err.status }),
      };
    }
    return {
      owner: null,
      response: NextResponse.json(
        { error: "Authentication service unavailable." },
        { status: 500 }
      ),
    };
  }
}
