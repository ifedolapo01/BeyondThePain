import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { policyForPathname } from "@/lib/uploadPolicy";
import { uploadAppCheckEnforced, verifyBrowserAppCheckToken } from "@/lib/app-check-server";

/**
 * Issues short-lived Vercel Blob upload tokens for story/resource media.
 *
 * Files go straight from the browser to Blob storage; this route only decides
 * what may be uploaded: the folder, a random file name, the content type and
 * the size. Tokens expire after 10 minutes and can't overwrite existing files.
 *
 * Requires the BLOB_READ_WRITE_TOKEN environment variable (added automatically
 * when a Blob store is connected to the project in the Vercel dashboard).
 *
 * Firebase App Check: when the server has FIREBASE_SERVICE_ACCOUNT, the browser's
 * App Check token is verified. Failures are only logged until
 * APP_CHECK_ENFORCE_UPLOADS=true, then they're refused (monitor first, then enforce).
 */
export async function POST(request: Request): Promise<NextResponse> {
  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (body.type === "blob.generate-client-token") {
    const appCheck = await verifyBrowserAppCheckToken(request.headers.get("X-Firebase-AppCheck"));
    if (appCheck === "missing" || appCheck === "invalid") {
      if (uploadAppCheckEnforced()) {
        return NextResponse.json({ error: "Upload not allowed." }, { status: 401 });
      }
      console.warn(`Upload token requested with ${appCheck} App Check token (not enforced yet).`);
    }
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const policy = policyForPathname(pathname);
        if (!policy) throw new Error("This file can't be uploaded.");
        return {
          allowedContentTypes: [policy.contentType],
          maximumSizeInBytes: policy.maxBytes,
          addRandomSuffix: false, // the file name is already a random UUID
          allowOverwrite: false,
          validUntil: Date.now() + 10 * 60 * 1000,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("Upload token request rejected:", error);
    return NextResponse.json({ error: "Upload not allowed." }, { status: 400 });
  }
}
