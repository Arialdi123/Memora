import sharp from "sharp";
import exifr from "exifr";

export interface ExtractedImageMetadata {
  width: number | null;
  height: number | null;
  aspectRatio: number | null;
  captureTimestamp: Date | null;
  cameraModel: string | null;
  locationLat: number | null;
  locationLng: number | null;
  exifData: Record<string, unknown> | null;
  thumbnailBuffer: Buffer | null;
}

export async function processImageBuffer(
  buffer: Buffer
): Promise<ExtractedImageMetadata> {
  let width: number | null = null;
  let height: number | null = null;
  let aspectRatio: number | null = null;
  let thumbnailBuffer: Buffer | null = null;

  try {
    const image = sharp(buffer, { failOn: "none" });
    const meta = await image.metadata();

    // Account for EXIF orientation 5-8 which swaps width & height
    const isRotated = meta.orientation && meta.orientation >= 5 && meta.orientation <= 8;
    const rawW = meta.width ?? null;
    const rawH = meta.height ?? null;

    width = isRotated ? rawH : rawW;
    height = isRotated ? rawW : rawH;
    aspectRatio = width && height && height > 0 ? Number((width / height).toFixed(4)) : null;

    thumbnailBuffer = await sharp(buffer, { failOn: "none" })
      .rotate() // Auto-orient thumbnail based on EXIF
      .resize({
        width: 800,
        height: 800,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    // Non-fatal: e.g. HEIC on environments without libheif; original remains preserved in R2
  }

  let captureTimestamp: Date | null = null;
  let cameraModel: string | null = null;
  let locationLat: number | null = null;
  let locationLng: number | null = null;
  let exifData: Record<string, unknown> | null = null;

  try {
    const parsed = await exifr.parse(buffer, {
      pick: [
        "Make",
        "Model",
        "LensModel",
        "DateTimeOriginal",
        "CreateDate",
        "ModifyDate",
        "ExposureTime",
        "FNumber",
        "ISO",
        "FocalLength",
        "GPSLatitude",
        "GPSLongitude",
        "latitude",
        "longitude",
      ],
    });

    if (parsed && typeof parsed === "object") {
      const dateCandidate =
        parsed.DateTimeOriginal ?? parsed.CreateDate ?? parsed.ModifyDate;
      if (dateCandidate instanceof Date && !Number.isNaN(dateCandidate.getTime())) {
        captureTimestamp = dateCandidate;
      }

      const make = typeof parsed.Make === "string" ? parsed.Make.trim() : "";
      const model = typeof parsed.Model === "string" ? parsed.Model.trim() : "";
      if (make || model) {
        cameraModel = model.toLowerCase().startsWith(make.toLowerCase())
          ? model
          : `${make} ${model}`.trim();
      }

      if (typeof parsed.latitude === "number" && Number.isFinite(parsed.latitude)) {
        locationLat = parsed.latitude;
      }
      if (typeof parsed.longitude === "number" && Number.isFinite(parsed.longitude)) {
        locationLng = parsed.longitude;
      }

      exifData = {
        make: make || undefined,
        model: model || undefined,
        lensModel: typeof parsed.LensModel === "string" ? parsed.LensModel : undefined,
        iso: typeof parsed.ISO === "number" ? parsed.ISO : undefined,
        fNumber: typeof parsed.FNumber === "number" ? parsed.FNumber : undefined,
        exposureTime:
          typeof parsed.ExposureTime === "number" ? parsed.ExposureTime : undefined,
        focalLength:
          typeof parsed.FocalLength === "number" ? parsed.FocalLength : undefined,
      };
    }
  } catch {
    // EXIF not present or unreadable
  }

  return {
    width,
    height,
    aspectRatio,
    captureTimestamp,
    cameraModel,
    locationLat,
    locationLng,
    exifData,
    thumbnailBuffer,
  };
}
