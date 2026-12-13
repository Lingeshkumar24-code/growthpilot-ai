"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { loadSession, Session } from "@/lib/api";

/** Returns the stored session once mounted, or redirects to /login when there is none. */
export function useSession(): { session: Session | null; ready: boolean } {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = loadSession();
    if (!stored) {
      router.replace("/login");
    } else {
      setSession(stored);
    }
    setReady(true);
  }, [router]);

  return { session, ready };
}
