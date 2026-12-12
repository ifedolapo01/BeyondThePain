import { upload } from "@vercel/blob/client";
import { getAppCheckToken } from "@/lib/firebase";
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, type UploadKind } from "@/lib/uploadPolicy";

const MAX_IMAGE_DIMENSION = 2000;
const JPEG_QUALITY = 0.85;

/**
 * Re-draws an image onto a canvas and re-encodes it as JPEG.
 *
 * This drops all embedded metadata (EXIF, GPS location, camera details, original
 * file name), applies the photo's orientation, and resizes very large photos.
 * Contributors who post anonymously must not be identifiable from their uploads.
 */
export async function sanitizeImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`We couldn't read "${file.name}". Please use a JPG, PNG or WebP image.`);
  }

  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't process this image.");

  // JPEG has no transparency; paint a white background so transparent PNGs don't turn black.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY)
  );
  if (!blob) throw new Error("Your browser couldn't process this image.");
  return blob;
}

const VIDEO_EXTENSIONS: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
};

const UPLOAD_FAILED =
  `Your photo or video couldn't be uploaded. Please check that photos are under ${MAX_IMAGE_BYTES / 1024 / 1024}MB ` +
  `and videos under ${MAX_VIDEO_BYTES / 1024 / 1024}MB, then try again. Your writing is still here.`;

async function uploadOne(pathname: string, body: Blob, contentType: string): Promise<string> {
  try {
    const appCheckToken = await getAppCheckToken();
    const result = await upload(pathname, body, {
      access: "public",
      handleUploadUrl: "/api/upload",
      contentType,
      headers: appCheckToken ? { "X-Firebase-AppCheck": appCheckToken } : undefined,
    });
    return result.url;
  } catch (error) {
    console.error("Upload failed:", error);
    throw new Error(UPLOAD_FAILED);
  }
}

/**
 * Uploads a submission's media to Vercel Blob under a random file name, so the
 * contributor's original file names (which often contain real names) are never stored.
 * Images are stripped of metadata first. Returns public URLs.
 */
export async function uploadSubmissionMedia(
  kind: UploadKind,
  docId: string,
  media: { images: File[]; video: File | null }
): Promise<{ mediaUrls: string[]; videoUrl: string | null }> {
  const mediaUrls: string[] = [];

  for (const image of media.images) {
    const clean = await sanitizeImage(image);
    if (clean.size > MAX_IMAGE_BYTES) throw new Error(UPLOAD_FAILED);
    mediaUrls.push(await uploadOne(`${kind}/${docId}/${crypto.randomUUID()}.jpg`, clean, "image/jpeg"));
  }

  let videoUrl: string | null = null;
  if (media.video) {
    const ext = VIDEO_EXTENSIONS[media.video.type];
    if (!ext) throw new Error("Videos must be MP4 or WebM.");
    if (media.video.size > MAX_VIDEO_BYTES) throw new Error(UPLOAD_FAILED);
    videoUrl = await uploadOne(`${kind}/${docId}/${crypto.randomUUID()}.${ext}`, media.video, media.video.type);
  }

  return { mediaUrls, videoUrl };
}

/** Turns Firebase, upload and network errors into a message a contributor can act on. */
export function describeSubmitError(error: unknown): string {
  const e = error as { code?: string; message?: string };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return "You appear to be offline. Your writing is still here: reconnect and try again.";
  }
  switch (e.code) {
    case "permission-denied":
      return "Your submission couldn't be accepted. Please check that every required field is filled in and not too long, then try again.";
    case "unavailable":
      return "We couldn't reach our servers. Please check your connection and try again.";
  }
  if (e.message && !e.code) return e.message; // our own validation messages
  return "Something went wrong while sending your submission. Your writing is still here; please try again.";
}
