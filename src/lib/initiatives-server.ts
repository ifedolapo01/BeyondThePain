/** Server-only loading for awareness initiatives. Import only from server code. */
import { cache } from "react";
import { getPublicDocument, listPublishedInitiatives } from "@/lib/firestore-rest";
import { initiativeFrom, type Initiative } from "@/lib/initiatives";

/** Every published initiative (cached for a minute). */
export const getPublishedInitiatives = cache(async (): Promise<Initiative[]> => {
  const rows = await listPublishedInitiatives();
  return rows.map(({ id, fields }) => initiativeFrom(id, fields)).filter((i) => i.status === "published");
});

/** One published initiative, read fresh, or null when it doesn't exist or isn't public. */
export const getPublicInitiative = cache(async (id: string): Promise<Initiative | null> => {
  const d = await getPublicDocument("initiatives", id);
  if (!d || d.status !== "published") return null;
  return initiativeFrom(id, d);
});
