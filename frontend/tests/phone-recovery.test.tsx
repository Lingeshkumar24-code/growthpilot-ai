import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { HeroRenderBoundary } from "@/components/HeroVisual";
import { clearSession, loadSession, saveSession } from "@/lib/api";
import { prefersLightweightHero } from "@/lib/device";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearSession();
});

it("keeps narrow or coarse-pointer browsers out of the WebGL renderer", () => {
  const media = vi.fn().mockReturnValue({ matches: true });
  vi.stubGlobal("matchMedia", media);
  expect(prefersLightweightHero()).toBe(true);
  expect(media).toHaveBeenCalledWith("(max-width: 767px), (pointer: coarse)");
  media.mockReturnValue({ matches: false });
  expect(prefersLightweightHero()).toBe(false);
});

it("uses the lightweight diagram when the optional renderer throws", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  function BrokenGraphic(): never { throw new Error("renderer test failure"); }
  render(<section><h1>Page still works</h1><HeroRenderBoundary><BrokenGraphic /></HeroRenderBoundary></section>);
  expect(screen.getByRole("heading", { name: "Page still works" })).toBeTruthy();
  expect(screen.getByRole("img", { name: /AI core connected to leads/ })).toBeTruthy();
});

it("discards a corrupt stored session without raising a client exception", () => {
  localStorage.setItem("growthpilot.session", "{invalid");
  expect(loadSession()).toBeNull();
  expect(localStorage.getItem("growthpilot.session")).toBeNull();
});

it("supports in-tab signing in and signing out if storage is disabled", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
  const sample = { token: "test", orgId: "demo", email: "", name: "" };
  saveSession(sample);
  expect(loadSession()).toEqual(sample);
  expect(() => clearSession()).not.toThrow();
  expect(loadSession()).toBeNull();
});
