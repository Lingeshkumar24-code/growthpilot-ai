export type ChannelWeight = { name: string; weight: number };

/** Parses "Email:50, LinkedIn:30, Search:20". Throws a readable error for anything else. */
export function parseChannels(text: string): ChannelWeight[] {
  const parts = text.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) throw new Error("Add at least one channel, for example Email:100");
  return parts.map((part) => {
    const [name, weightText, ...rest] = part.split(":").map((piece) => piece.trim());
    const weight = Number(weightText);
    if (!name || rest.length > 0 || !Number.isInteger(weight) || weight < 1 || weight > 100) {
      throw new Error(`Use name:weight with a whole-number weight from 1 to 100 (problem with "${part}")`);
    }
    return { name, weight };
  });
}

/** Converts dollars typed by a person into integer cents, without floating-point drift. */
export function dollarsToCents(text: string): number {
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0) throw new Error("Budget must be zero or more dollars");
  return Math.round(value * 100);
}

export function formatCents(cents: number, currency = "USD"): string {
  return (cents / 100).toLocaleString(undefined, { style: "currency", currency });
}
