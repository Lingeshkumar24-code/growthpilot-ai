"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { loadSession } from "@/lib/api";
import { START_TOUR_EVENT } from "@/lib/tourEvents";
import { VoiceTour } from "@/components/VoiceTour";

const PUBLIC_PATHS = new Set(["/", "/login", "/register"]);

/** Runs the guided tour when a header button requests it. Renders nothing while idle. */
export function TourHost() {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    setSignedIn(loadSession() !== null);
  }, [pathname]);

  useEffect(() => {
    const start = () => setActive(true);
    window.addEventListener(START_TOUR_EVENT, start);
    return () => window.removeEventListener(START_TOUR_EVENT, start);
  }, []);

  if (!signedIn || PUBLIC_PATHS.has(pathname) || !active) return null;
  return <VoiceTour onExit={() => setActive(false)} />;
}
