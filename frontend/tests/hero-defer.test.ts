import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { whenIdleAfterLoad } from "@/components/HeroVisual";

describe("3D scene deferral", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestIdleCallback", undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("runs after the timer fallback when the page is already loaded", () => {
    const callback = vi.fn();
    whenIdleAfterLoad(callback);
    expect(callback).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("can be cancelled before it runs", () => {
    const callback = vi.fn();
    const cancel = whenIdleAfterLoad(callback);
    cancel();
    vi.advanceTimersByTime(1000);
    expect(callback).not.toHaveBeenCalled();
  });

  it("uses requestIdleCallback when the browser provides it", () => {
    const idle = vi.fn((cb: () => void) => { cb(); return 1; });
    vi.stubGlobal("requestIdleCallback", idle);
    const callback = vi.fn();
    whenIdleAfterLoad(callback);
    expect(idle).toHaveBeenCalledWith(callback, { timeout: 2000 });
    expect(callback).toHaveBeenCalledTimes(1);
  });
});
