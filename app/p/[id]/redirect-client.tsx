"use client";

import { useEffect } from "react";

interface RedirectClientProps {
  targetUrl: string;
  disableRedirect?: boolean;
}

/** Client-side immediate redirect to the CPC order page unless preview mode is active. */
export function RedirectClient({
  targetUrl,
  disableRedirect = false,
}: RedirectClientProps) {
  useEffect(() => {
    if (!disableRedirect && targetUrl) {
      window.location.replace(targetUrl);
    }
  }, [disableRedirect, targetUrl]);

  return null;
}
