export const FACTOR_KEYS = [
  "profile_fit",
  "engagement",
  "purchase_intent",
  "budget_suitability",
  "recent_activity",
] as const;
export type FactorKey = (typeof FACTOR_KEYS)[number];

export const FACTOR_LABELS: Record<FactorKey, string> = {
  profile_fit: "Profile fit",
  engagement: "Engagement",
  purchase_intent: "Purchase intent",
  budget_suitability: "Budget fit",
  recent_activity: "Recent activity",
};

export type LeadDraft = {
  name: string;
  email: string;
  company: string;
  source: string;
} & Record<FactorKey, string>;

export const EMPTY_DRAFT: LeadDraft = {
  name: "",
  email: "",
  company: "",
  source: "",
  profile_fit: "",
  engagement: "",
  purchase_intent: "",
  budget_suitability: "",
  recent_activity: "",
};

export class LeadFormError extends Error {}

function parseScore(key: FactorKey, raw: string): number | null {
  const text = raw.trim();
  if (text === "") return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new LeadFormError(`${FACTOR_LABELS[key]} must be a number from 0 to 100`);
  }
  return value;
}

function normalizeEmail(value: string): string {
  return value.toLowerCase();
}

/** Body for creating a lead: empty optional fields are omitted. */
export function buildLeadPayload(draft: LeadDraft): Record<string, string | number> {
  const payload: Record<string, string | number> = {};
  const name = draft.name.trim();
  if (!name) throw new LeadFormError("Name is required");
  payload.name = name;
  for (const key of ["email", "company", "source"] as const) {
    const value = draft[key].trim();
    if (value) payload[key] = key === "email" ? normalizeEmail(value) : value;
  }
  for (const key of FACTOR_KEYS) {
    const score = parseScore(key, draft[key]);
    if (score !== null) payload[key] = score;
  }
  return payload;
}

/** Body for editing a lead: empty fields are sent as null so they are cleared. */
export function buildLeadUpdate(draft: LeadDraft): Record<string, string | number | null> {
  const name = draft.name.trim();
  if (!name) throw new LeadFormError("Name is required");
  const update: Record<string, string | number | null> = { name };
  for (const key of ["email", "company", "source"] as const) {
    const value = draft[key].trim();
    update[key] = value ? (key === "email" ? normalizeEmail(value) : value) : null;
  }
  for (const key of FACTOR_KEYS) {
    update[key] = parseScore(key, draft[key]);
  }
  return update;
}

type LeadLike = {
  name: string;
  email: string | null;
  company: string | null;
  source: string | null;
} & Record<FactorKey, number | null>;

export function draftFromLead(lead: LeadLike): LeadDraft {
  const draft: LeadDraft = {
    name: lead.name,
    email: lead.email ?? "",
    company: lead.company ?? "",
    source: lead.source ?? "",
    profile_fit: "",
    engagement: "",
    purchase_intent: "",
    budget_suitability: "",
    recent_activity: "",
  };
  for (const key of FACTOR_KEYS) {
    const value = lead[key];
    draft[key] = value === null ? "" : String(value);
  }
  return draft;
}
