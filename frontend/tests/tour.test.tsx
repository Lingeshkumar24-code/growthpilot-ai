import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VoiceTour } from "@/components/VoiceTour";

const mocks = vi.hoisted(() => {
  const push = vi.fn();
  return { push, pathname: "/dashboard", router: { replace: vi.fn(), push } };
});
vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  usePathname: () => mocks.pathname,
  useParams: () => ({}),
}));

describe("guided tour", () => {
  beforeEach(() => {
    mocks.push.mockReset();
    mocks.pathname = "/dashboard";
    document.body.innerHTML = '<section data-tour="pipeline">Board</section><button data-tour="add-lead">Add lead</button>';
  });
  afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
  });

  it("starts at the first step and moves forward with Next", () => {
    render(<VoiceTour onExit={() => {}} />);
    expect(screen.getByText("Step 1 of 5")).toBeTruthy();
    expect(screen.getByText("Your pipeline")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Step 2 of 5")).toBeTruthy();
    expect(screen.getByText("Add a lead")).toBeTruthy();
  });

  it("highlights the real element for the current step", () => {
    render(<VoiceTour onExit={() => {}} />);
    const target = document.querySelector('[data-tour="pipeline"]') as HTMLElement;
    expect(target.getAttribute("data-tour-highlight")).toBe("true");
    expect(target.style.outline).toContain("3px");
  });

  it("navigates to the page a step belongs to", () => {
    render(<VoiceTour onExit={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(mocks.push).toHaveBeenCalledWith("/analytics");
  });

  it("exits through the exit control and clears the highlight", () => {
    const onExit = vi.fn();
    render(<VoiceTour onExit={onExit} />);
    fireEvent.click(screen.getByRole("button", { name: "Exit tour" }));
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-tour="pipeline"]')?.getAttribute("data-tour-highlight")).toBeNull();
  });

  it("keeps captions and explains when speech is unavailable", () => {
    render(<VoiceTour onExit={() => {}} />);
    expect(screen.getByText(/Voice is not available in this browser/)).toBeTruthy();
    expect(screen.getByText(/Leads move through seven stages/)).toBeTruthy();
  });

  it("jumps to the last step with Skip to end", () => {
    render(<VoiceTour onExit={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Skip to end" }));
    expect(screen.getByText("Step 5 of 5")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Finish" })).toBeTruthy();
  });
});

describe("tour accessibility", () => {
  beforeEach(() => {
    mocks.pathname = "/dashboard";
    document.body.innerHTML = '<section data-tour="pipeline">Board</section><button id="launch">Guided tour</button>';
  });
  afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
  });

  it("moves keyboard focus into the panel when the tour starts", () => {
    render(<VoiceTour onExit={() => {}} />);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Guided tour");
  });

  it("returns focus to the element that started the tour on exit", () => {
    (document.getElementById("launch") as HTMLButtonElement).focus();
    const onExit = vi.fn();
    render(<VoiceTour onExit={onExit} />);
    fireEvent.click(screen.getByRole("button", { name: "Exit tour" }));
    expect(onExit).toHaveBeenCalled();
    expect(document.activeElement?.id).toBe("launch");
  });

  it("announces only the caption through the live region", () => {
    const { container } = render(<VoiceTour onExit={() => {}} />);
    const live = container.querySelectorAll("[aria-live]");
    expect(live.length).toBe(1);
    expect(live[0].textContent).toBe("Leads move through seven stages. Drag a card to another column when a deal moves forward.");
  });
});
