import { AdminPageSkeleton } from "@/app/(recruitment)/recruitment/components/workspace-skeleton";
import { Suspense } from "react";
import { AccessGuard } from "@/app/(recruitment)/recruitment/components/access-guard";
import { administratorSession, AdminUnavailable } from "../access";

async function IntakeContent() {
  const session = await administratorSession();
  if (session) {
    return <AccessGuard accountId={session.identity.id} expected="administrator"><main id="main-content" className="container portal workspace-redesign workspace-intake"><h1>Intake</h1><p>Applications can be submitted at any time. The previous intake schedule and controls no longer restrict submissions.</p></main></AccessGuard>;
  }
  return <AdminUnavailable title="Intake is unavailable" />;
}
export default function IntakePage() {
  return <Suspense fallback={<AdminPageSkeleton view="intake" />}><IntakeContent /></Suspense>;
}
