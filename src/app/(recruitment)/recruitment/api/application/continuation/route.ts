import { loadApplicantDraft } from "@/recruitment/lib/server/drafts";
import { hasPublishedAcceptance } from "@/recruitment/lib/acceptance";

export async function GET() {
  const entry = await loadApplicantDraft();
  const accepted = entry.kind === "ready" && hasPublishedAcceptance(entry.applications);
  const continuation = accepted
    ? { accepted: true, canContinue: false }
    : entry.kind === "ready" && (entry.draft || entry.application)
      ? { canContinue: true, name: entry.applicant.name.trim() }
      : { canContinue: false };
  return Response.json(continuation, {
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}
