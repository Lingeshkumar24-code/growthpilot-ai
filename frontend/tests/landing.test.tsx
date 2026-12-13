import { cleanup, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { afterEach, describe, expect, it } from "vitest";
import HomePage from "@/app/page";

vi.mock("next/dynamic", () => ({ default: () => () => null }));

// jsdom has no WebGL; report that cleanly so the SVG fallback is what renders.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement["getContext"];

describe("landing page", () => {
  afterEach(() => cleanup());

  it("shows the headline and sends visitors to registration", () => {
    render(<HomePage />);
    expect(screen.getByRole("heading", { level: 1, name: "Turn Intelligence Into Business Growth." })).toBeTruthy();
    const cta = screen.getAllByRole("link", { name: "Get Started Free" });
    expect(cta.length).toBeGreaterThan(0);
    for (const link of cta) {
      expect(link.getAttribute("href")).toBe("/register");
    }
  });

  it("shows working modules and states the demo entry requirements", () => {
    render(<HomePage />);
    expect(screen.getByRole("heading", { name: "Explainable lead scoring" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What to try in the demo" })).toBeTruthy();
    expect(screen.getByText(/LangGraph specialist answered/)).toBeTruthy();
    expect(screen.queryByText("These are not available yet.")).toBeNull();
  });

  it("does not claim testimonials, customer logos or statistics", () => {
    const { container } = render(<HomePage />);
    const text = container.textContent ?? "";
    expect(/testimonial|trusted by|customers love|\d+%|\d+x/i.test(text)).toBe(false);
  });

  it("does not link to a demo that has not been built", () => {
    const { container } = render(<HomePage />);
    expect(container.textContent).not.toContain("Watch Interactive Demo");
  });

  it("labels the decorative diagram for assistive technology", () => {
    render(<HomePage />);
    expect(screen.getByRole("img", { name: /AI core connected to leads/ })).toBeTruthy();
  });
});
