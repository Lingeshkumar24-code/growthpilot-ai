"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { GrowthEngine } from "@/components/GrowthEngine";
import { prefersReducedMotion, supportsWebGL } from "@/lib/device";

// three.js is downloaded and started only after the page has loaded and the browser is idle.
// The SVG diagram shows first, so the first paint and the first interaction are not competing with 3D setup.
const HeroScene = dynamic(() => import("@/components/HeroScene"), {
  ssr: false,
  loading: () => <GrowthEngine />,
});

/** Runs `callback` once the page has loaded and the browser has spare time. The returned function cancels it. */
export function whenIdleAfterLoad(callback: () => void): () => void {
  type IdleWindow = Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (handle: number) => void;
  };
  const host = window as IdleWindow;
  let idleHandle: number | undefined;
  let timerHandle: number | undefined;
  let cancelled = false;

  const run = () => {
    if (cancelled) return;
    if (typeof host.requestIdleCallback === "function") {
      idleHandle = host.requestIdleCallback(callback, { timeout: 2000 });
    } else {
      timerHandle = window.setTimeout(callback, 300);
    }
  };
  const onLoad = () => run();

  if (document.readyState === "complete") {
    run();
  } else {
    window.addEventListener("load", onLoad, { once: true });
  }
  return () => {
    cancelled = true;
    window.removeEventListener("load", onLoad);
    if (idleHandle !== undefined) host.cancelIdleCallback?.(idleHandle);
    if (timerHandle !== undefined) window.clearTimeout(timerHandle);
  };
}

/** Shows the SVG diagram at first, then the 3D scene when WebGL works. Non-WebGL browsers keep the SVG. */
export function HeroVisual() {
  const [mode, setMode] = useState<"checking" | "webgl" | "svg">("checking");
  const [reduced, setReduced] = useState(false);
  const [mountScene, setMountScene] = useState(false);

  useEffect(() => {
    const webgl = supportsWebGL();
    setMode(webgl ? "webgl" : "svg");
    setReduced(prefersReducedMotion());
    if (!webgl) return undefined;
    return whenIdleAfterLoad(() => setMountScene(true));
  }, []);

  if (mode !== "webgl" || !mountScene) return <GrowthEngine />;
  return <HeroScene reduced={reduced} />;
}
