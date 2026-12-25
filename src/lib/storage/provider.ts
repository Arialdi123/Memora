export interface SignedUploadParams {
  key: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds?: number;
}

export interface SignedPreviewParams {
  key: string;
  expiresInSeconds?: number;
}

export interface SignedDownloadParams {
  key: string;
  filename: string;
  expiresInSeconds?: number;
}

export interface HeadObjectResult {
  exists: boolean;
  contentLength?: number;
  contentType?: string;
  etag?: string;
}

export interface PutObjectParams {
  key: string;
  body: Buffer | Uint8Array;
  contentType: string;
  cacheControl?: string;
}

/**
 * Provider-agnostic private object storage interface.
 * Allows swapping Cloudflare R2 for S3, Backblaze B2, MinIO, or GCS
 * without changing application logic.
 */
export interface StorageProvider {
  readonly name: string;

  getSignedUploadUrl(params: SignedUploadParams): Promise<string>;
  getSignedPreviewUrl(params: SignedPreviewParams): Promise<string>;
  getSignedDownloadUrl(params: SignedDownloadParams): Promise<string>;

  headObject(key: string): Promise<HeadObjectResult>;
  getObjectBytes(key: string): Promise<Buffer>;
  getObjectStream(key: string): Promise<ReadableStream<Uint8Array>>;
  putObject(params: PutObjectParams): Promise<void>;

  deleteObject(key: string): Promise<void>;
  deleteObjects(keys: string[]): Promise<void>;
}
