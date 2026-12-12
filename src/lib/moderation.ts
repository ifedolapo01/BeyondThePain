/**
 * Publication statuses shared by stories, resources and comments.
 *
 * Content created before statuses existed has no `status` field. Firestore rules
 * treat that as published for direct reads; the admin "one-time setup" step
 * writes the status explicitly so list queries (which filter on status) find it.
 */
export const STATUS = {
  pending: "pending",
  published: "published",
  rejected: "rejected",
  archived: "archived",
} as const;

export type ContentStatus = (typeof STATUS)[keyof typeof STATUS];

/** Effective status of a document, treating legacy documents as published. */
export function effectiveStatus(data: { status?: string | null }): ContentStatus {
  return (data.status as ContentStatus) || STATUS.published;
}
