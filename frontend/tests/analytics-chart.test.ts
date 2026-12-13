import { describe, expect, it } from "vitest";
import { chartSummary } from "@/lib/chart";
import { dateKey, groupByDay, monthGrid } from "@/lib/calendar";

describe("chart summary", () => {
  it("lists every bar value for assistive technology", () => {
    expect(chartSummary("Lead sources", [{ label: "referral", value: 3 }, { label: "ads", value: 1 }]))
      .toBe("Lead sources: referral 3, ads 1");
  });
  it("says when there is no data", () => {
    expect(chartSummary("Lead sources", [{ label: "referral", value: 0 }])).toBe("Lead sources: no data yet");
  });
});

describe("social calendar helpers", () => {
  it("builds six full Sunday-first weeks around the month", () => {
    const grid = monthGrid(new Date(2030, 4, 15)); // May 2030
    expect(grid.length).toBe(42);
    expect(grid[0].getDay()).toBe(0);
    expect(dateKey(grid[0])).toBe("2030-04-28");
    expect(grid.some((d) => dateKey(d) === "2030-05-31")).toBe(true);
  });

  it("groups posts by local day and ignores unscheduled posts", () => {
    const local = new Date(2030, 4, 10, 23, 30);
    const groups = groupByDay([
      { id: "a", scheduled_for: local.toISOString() },
      { id: "b", scheduled_for: null },
      { id: "c", scheduled_for: new Date(2030, 4, 10, 8, 0).toISOString() },
    ]);
    expect(Object.keys(groups)).toEqual(["2030-05-10"]);
    expect(groups["2030-05-10"].map((p) => p.id)).toEqual(["a", "c"]);
  });
});
