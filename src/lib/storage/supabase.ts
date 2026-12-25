import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  HeadObjectResult,
  PutObjectParams,
  SignedDownloadParams,
  SignedPreviewParams,
  SignedUploadParams,
  StorageProvider,
} from "./provider";

function getEnvNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export class SupabaseStorageProvider implements StorageProvider {
  readonly name = "supabase-storage";
  private readonly client: SupabaseClient;
  private readonly bucket: string;

  constructor() {
    const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const url = rawUrl
      ?.trim()
      .replace(/\/rest\/v1\/?$/i, "")
      .replace(/\/+$/, "");
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || "memora-private";

    if (!url || !serviceRoleKey || url.includes("your-project-ref.supabase.co")) {
      throw new Error(
        "Supabase Storage is not configured. Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_STORAGE_BUCKET."
      );
    }

    this.bucket = bucket;
    this.client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async getSignedUploadUrl(params: SignedUploadParams): Promise<string> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUploadUrl(params.key, { upsert: true });

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || "Failed to create Supabase signed upload URL.");
    }

    return data.signedUrl;
  }

  async getSignedPreviewUrl(params: SignedPreviewParams): Promise<string> {
    const expiresIn =
      params.expiresInSeconds ??
      getEnvNumber("SIGNED_URL_PREVIEW_TTL_SECONDS", 300);

    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(params.key, expiresIn);

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || "Failed to create Supabase signed preview URL.");
    }

    return data.signedUrl;
  }

  async getSignedDownloadUrl(params: SignedDownloadParams): Promise<string> {
    const expiresIn =
      params.expiresInSeconds ??
      getEnvNumber("SIGNED_URL_DOWNLOAD_TTL_SECONDS", 300);

    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(params.key, expiresIn, {
        download: params.filename,
      });

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || "Failed to create Supabase signed download URL.");
    }

    return data.signedUrl;
  }

  async headObject(key: string): Promise<HeadObjectResult> {
    const lastSlash = key.lastIndexOf("/");
    const folder = lastSlash >= 0 ? key.slice(0, lastSlash) : "";
    const filename = lastSlash >= 0 ? key.slice(lastSlash + 1) : key;

    const { data, error } = await this.client.storage
      .from(this.bucket)
      .list(folder, { search: filename, limit: 10 });

    if (error || !data) {
      return { exists: false };
    }

    const match = data.find((item) => item.name === filename);
    if (!match) {
      return { exists: false };
    }

    const meta = match.metadata as { size?: number; mimetype?: string } | null;
    return {
      exists: true,
      contentLength: typeof meta?.size === "number" ? meta.size : undefined,
      contentType: typeof meta?.mimetype === "string" ? meta.mimetype : undefined,
    };
  }

  async getObjectBytes(key: string): Promise<Buffer> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .download(key);

    if (error || !data) {
      throw new Error(error?.message || `Failed to download object: ${key}`);
    }

    return Buffer.from(await data.arrayBuffer());
  }

  async getObjectStream(key: string): Promise<ReadableStream<Uint8Array>> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .download(key);

    if (error || !data) {
      throw new Error(error?.message || `Failed to stream object: ${key}`);
    }

    return data.stream() as ReadableStream<Uint8Array>;
  }

  async putObject(params: PutObjectParams): Promise<void> {
    const { error } = await this.client.storage
      .from(this.bucket)
      .upload(params.key, params.body, {
        contentType: params.contentType,
        upsert: true,
      });

    if (error) {
      throw new Error(error.message || `Failed to upload object: ${params.key}`);
    }
  }

  async deleteObject(key: string): Promise<void> {
    const { error } = await this.client.storage
      .from(this.bucket)
      .remove([key]);

    if (error) {
      throw new Error(error.message || `Failed to delete object: ${key}`);
    }
  }

  async deleteObjects(keys: string[]): Promise<void> {
    const uniqueKeys = Array.from(new Set(keys.filter(Boolean)));
    if (uniqueKeys.length === 0) return;

    const { error } = await this.client.storage
      .from(this.bucket)
      .remove(uniqueKeys);

    if (error) {
      throw new Error(error.message || "Failed to delete objects from Supabase Storage.");
    }
  }
}
