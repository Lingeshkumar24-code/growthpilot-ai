export type BarDatum = { label: string; value: number };

/** Plain-language summary used as the chart's accessible name. */
export function chartSummary(title: string, data: BarDatum[]): string {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  if (total === 0) return `${title}: no data yet`;
  return `${title}: ${data.map((item) => `${item.label} ${item.value}`).join(", ")}`;
}
