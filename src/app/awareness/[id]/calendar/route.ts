import { getPublicInitiative } from "@/lib/initiatives-server";
import { initiativeIcs } from "@/lib/initiatives";
import { SITE } from "@/lib/site";

/** An .ics file for a published, dated initiative, so people can add it to their calendar. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const i = await getPublicInitiative(id);
  const ics = i ? initiativeIcs(i, `${SITE.url}/awareness/${id}`) : null;
  if (!ics) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const filename = i!.title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "event";
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
