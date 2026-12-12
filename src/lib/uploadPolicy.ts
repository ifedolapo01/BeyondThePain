/**
 * Upload policy shared by the browser (to validate early) and the /api/upload
 * route (to enforce). The route is the authority: never trust the browser.
 */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Kept small on purpose: the free Vercel Blob allowance is limited and videos use it fastest. */
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export const UPLOAD_KINDS = ["stories", "resources"] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg", // all images are re-encoded to JPEG in the browser (metadata stripped)
  mp4: "video/mp4",
  webm: "video/webm",
};

// stories|resources / Firestore auto-ID (20 chars) / random UUID . ext
const PATHNAME_PATTERN =
  /^(stories|resources)\/[A-Za-z0-9]{20}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|mp4|webm)$/;

/** Returns the allowed content type and size for a pathname, or null if the pathname isn't allowed. */
export function policyForPathname(pathname: string): { contentType: string; maxBytes: number } | null {
  const match = PATHNAME_PATTERN.exec(pathname);
  if (!match) return null;
  const ext = match[2];
  const contentType = CONTENT_TYPES[ext];
  return { contentType, maxBytes: ext === "jpg" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES };
}
