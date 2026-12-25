import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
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

function sanitizeDispositionFilename(filename: string): string {
  return filename.replace(/["\\\r\n]/g, "_");
}

export class R2StorageProvider implements StorageProvider {
  readonly name = "cloudflare-r2";
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor() {
    const accountId = process.env.R2_ACCOUNT_ID;
    const endpoint =
      process.env.R2_ENDPOINT ||
      (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const bucket = process.env.R2_BUCKET_NAME;

    if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
      throw new Error(
        "Cloudflare R2 is not fully configured. Set R2_ENDPOINT (or R2_ACCOUNT_ID), R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME."
      );
    }

    this.bucket = bucket;
    this.client = new S3Client({
      region: process.env.R2_REGION || "auto",
      endpoint,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
      // R2 works best with path-style or virtual-hosted; forcePathStyle avoids TLS wildcard issues with custom endpoints
      forcePathStyle: true,
    });
  }

  async getSignedUploadUrl(params: SignedUploadParams): Promise<string> {
    const expiresIn =
      params.expiresInSeconds ??
      getEnvNumber("SIGNED_URL_UPLOAD_TTL_SECONDS", 900);

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ContentType: params.contentType,
      ContentLength: params.contentLength,
    });

    return getSignedUrl(this.client, command, { expiresIn });
  }

  async getSignedPreviewUrl(params: SignedPreviewParams): Promise<string> {
    const expiresIn =
      params.expiresInSeconds ??
      getEnvNumber("SIGNED_URL_PREVIEW_TTL_SECONDS", 300);

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
    });

    return getSignedUrl(this.client, command, { expiresIn });
  }

  async getSignedDownloadUrl(params: SignedDownloadParams): Promise<string> {
    const expiresIn =
      params.expiresInSeconds ??
      getEnvNumber("SIGNED_URL_DOWNLOAD_TTL_SECONDS", 300);

    const safeName = sanitizeDispositionFilename(params.filename);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ResponseContentDisposition: `attachment; filename="${safeName}"`,
    });

    return getSignedUrl(this.client, command, { expiresIn });
  }

  async headObject(key: string): Promise<HeadObjectResult> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );
      return {
        exists: true,
        contentLength: res.ContentLength,
        contentType: res.ContentType,
        etag: res.ETag?.replaceAll('"', ""),
      };
    } catch (err: unknown) {
      const status =
        typeof err === "object" && err !== null && "$metadata" in err
          ? (err as { $metadata?: { httpStatusCode?: number } }).$metadata
              ?.httpStatusCode
          : undefined;
      if (status === 404) {
        return { exists: false };
      }
      throw err;
    }
  }

  async getObjectBytes(key: string): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
    if (!res.Body) {
      throw new Error(`Empty response body for key: ${key}`);
    }
    const byteArray = await res.Body.transformToByteArray();
    return Buffer.from(byteArray);
  }

  async getObjectStream(key: string): Promise<ReadableStream<Uint8Array>> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
    if (!res.Body) {
      throw new Error(`Empty response body for key: ${key}`);
    }
    return res.Body.transformToWebStream() as ReadableStream<Uint8Array>;
  }

  async putObject(params: PutObjectParams): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
        CacheControl: params.cacheControl ?? "private, max-age=300",
      })
    );
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
  }

  async deleteObjects(keys: string[]): Promise<void> {
    const uniqueKeys = Array.from(new Set(keys.filter(Boolean)));
    if (uniqueKeys.length === 0) return;

    // S3 DeleteObjects supports up to 1000 keys per batch
    for (let i = 0; i < uniqueKeys.length; i += 1000) {
      const batch = uniqueKeys.slice(i, i + 1000);
      await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: {
            Objects: batch.map((Key) => ({ Key })),
            Quiet: true,
          },
        })
      );
    }
  }
}
