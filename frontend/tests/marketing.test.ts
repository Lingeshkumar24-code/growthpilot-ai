import { describe, expect, it } from "vitest";
import { dollarsToCents, formatCents, parseChannels } from "@/lib/marketing";

describe("campaign input helpers", () => {
  it("parses channel weights", () => {
    expect(parseChannels("Email:50, LinkedIn:30, Search:20")).toEqual([
      { name: "Email", weight: 50 },
      { name: "LinkedIn", weight: 30 },
      { name: "Search", weight: 20 },
    ]);
  });

  it("rejects malformed channel input with the offending part named", () => {
    expect(() => parseChannels("Email")).toThrow('problem with "Email"');
    expect(() => parseChannels("Email:abc")).toThrow("whole-number weight");
    expect(() => parseChannels("Email:50:extra")).toThrow("problem with");
    expect(() => parseChannels("   ")).toThrow("Add at least one channel");
  });

  it("converts dollars to exact cents", () => {
    expect(dollarsToCents("19.99")).toBe(1999);
    expect(dollarsToCents("0.1") + dollarsToCents("0.2")).toBe(30);
    expect(() => dollarsToCents("-5")).toThrow();
    expect(() => dollarsToCents("abc")).toThrow();
  });

  it("formats cents as currency", () => {
    expect(formatCents(123456)).toContain("1,234.56");
  });
});
