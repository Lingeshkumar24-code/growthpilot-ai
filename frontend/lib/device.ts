/** True when this browser can create a WebGL context. Never throws. */
export function supportsWebGL(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}


/** Keep optional GPU effects off touch-first devices and narrow viewports. */
export function prefersLightweightHero(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 767px), (pointer: coarse)").matches
      : window.innerWidth <= 767;
  } catch {
    return true;
  }
}
