"use client";

import { useEffect, useState } from "react";
import { RECRUITMENT_URL } from "@/lib/recruitment";
import { acceptanceMessage, membershipAction, membershipPath } from "@/recruitment/lib/acceptance";

const applicationPath = RECRUITMENT_URL + "/application";

export default function ApplicationNavBanner({ pathname, inert }: {
  pathname: string;
  inert?: boolean;
}) {
  type Banner = { kind: "accepted" } | { kind: "continue"; name: string };
  const [banner, setBanner] = useState<Banner | null>(null);
  const inApplication = pathname === applicationPath || pathname === RECRUITMENT_URL + "/apply" || pathname === membershipPath;

  useEffect(() => {
    if (inApplication) return;
    let request: AbortController | undefined;

    async function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      let continuation: Banner | null = null;
      try {
        const response = await fetch(RECRUITMENT_URL + "/api/application/continuation", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.ok) {
          const result = await response.json();
          if (result?.accepted === true) {
            continuation = { kind: "accepted" };
          } else if (result?.canContinue === true) {
            continuation = { kind: "continue", name: typeof result.name === "string" ? result.name : "" };
          }
        }
      } catch {
        // Hide the application link when its status cannot be verified.
      }
      if (!controller.signal.aborted) setBanner(continuation);
    }

    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      request?.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [pathname, inApplication]);

  if (inApplication || !banner) return null;
  const accepted = banner.kind === "accepted";

  return (
    <a className="alpha-recruiting-banner alpha-application-banner" data-accepted={accepted} href={accepted ? membershipPath : applicationPath + "?resume=1"} inert={inert}>
      <span className="alpha-recruiting-dot" aria-hidden="true" />
      <strong className="alpha-application-banner-label">
        {accepted ? <>{acceptanceMessage} <span>{membershipAction}</span></> : <>Continue your application{banner.name && <>, <bdi>{banner.name}</bdi></>}</>}
      </strong>
      <span className="alpha-recruiting-cta" aria-hidden="true">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14m-7-7 7 7-7 7" />
        </svg>
      </span>
    </a>
  );
}
