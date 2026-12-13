import { describe, expect, it } from "vitest";
import { buildLeadPayload, buildLeadUpdate, draftFromLead, EMPTY_DRAFT, LeadFormError } from "@/lib/leadForm";

describe("lead form helpers", () => {
  it("omits empty optional fields and converts scores to numbers when creating", () => {
    const payload = buildLeadPayload({ ...EMPTY_DRAFT, name: " Ravi ", email: "Ravi@Example.com", engagement: "70", purchase_intent: "85" });
    expect(payload).toEqual({ name: "Ravi", email: "ravi@example.com", engagement: 70, purchase_intent: 85 });
  });

  it("requires a name", () => {
    expect(() => buildLeadPayload({ ...EMPTY_DRAFT, name: "   " })).toThrow(LeadFormError);
  });

  it("rejects scores outside 0 to 100 with the factor's label", () => {
    expect(() => buildLeadPayload({ ...EMPTY_DRAFT, name: "A", engagement: "140" })).toThrow("Engagement must be a number from 0 to 100");
    expect(() => buildLeadPayload({ ...EMPTY_DRAFT, name: "A", profile_fit: "abc" })).toThrow(LeadFormError);
  });

  it("sends empty fields as null on update so they are cleared", () => {
    const update = buildLeadUpdate({ ...EMPTY_DRAFT, name: "A", company: "", engagement: "" });
    expect(update.company).toBeNull();
    expect(update.engagement).toBeNull();
    expect(update.name).toBe("A");
  });

  it("round-trips a lead into an editable draft", () => {
    const draft = draftFromLead({
      name: "Ravi",
      email: null,
      company: "Initech",
      source: null,
      profile_fit: null,
      engagement: 70,
      purchase_intent: 0,
      budget_suitability: null,
      recent_activity: null,
    });
    expect(draft.company).toBe("Initech");
    expect(draft.email).toBe("");
    expect(draft.engagement).toBe("70");
    expect(draft.purchase_intent).toBe("0");
    expect(draft.profile_fit).toBe("");
  });
});
