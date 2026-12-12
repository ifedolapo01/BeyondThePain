/** Server-only loading for the encouragement wall. Import only from server code. */
import { listPublishedEncouragement } from "@/lib/firestore-rest";
import { CONTRIBUTOR_TYPE_IDS, type ContributorTypeId } from "@/lib/taxonomy";
import type { EncouragementNote } from "@/lib/encouragement";

export async function getPublishedNotes(): Promise<EncouragementNote[]> {
  const rows = await listPublishedEncouragement();
  return rows
    .map(({ id, fields: f }) => ({
      id,
      message: typeof f.message === "string" ? f.message : "",
      authorName: typeof f.authorName === "string" && f.authorName.trim() ? f.authorName : "Anonymous",
      contributorType:
        typeof f.contributorType === "string" && (CONTRIBUTOR_TYPE_IDS as string[]).includes(f.contributorType)
          ? (f.contributorType as ContributorTypeId)
          : null,
      createdAtMs: f.createdAt instanceof Date ? f.createdAt.getTime() : null,
    }))
    .filter((n) => n.message)
    .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
}
