import { BarDatum, chartSummary } from "@/lib/chart";

const ROW = 28;
const LABEL_WIDTH = 120;
const BAR_MAX = 220;

/** Horizontal bar chart drawn as SVG. Values are printed on the bars, so it is readable without color. */
export function BarChart({ title, data }: { title: string; data: BarDatum[] }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  const height = Math.max(data.length, 1) * ROW + 8;
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${LABEL_WIDTH + BAR_MAX + 40} ${height}`} width="100%" role="img" aria-label={chartSummary(title, data)}>
        {data.length === 0 && <text x={0} y={20} className="chart-label">No data yet</text>}
        {data.map((item, index) => {
          const width = (item.value / max) * BAR_MAX;
          const y = index * ROW + 4;
          return (
            <g key={item.label} transform={`translate(0,${y})`}>
              <text x={0} y={16} className="chart-label">{item.label}</text>
              <rect x={LABEL_WIDTH} y={4} width={Math.max(width, item.value > 0 ? 2 : 0)} height={16} rx={3} className="chart-bar" />
              <text x={LABEL_WIDTH + width + 6} y={16} className="chart-value">{item.value}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
