/**
 * Decorative hero diagram: a central core linked to five business areas.
 * It is a pure SVG with CSS animation, so it needs no WebGL and renders on the server.
 * Motion is disabled under prefers-reduced-motion (see globals.css).
 */

const CENTER = 200;
const RADIUS = 150;
const NODE_LABELS = ["Leads", "Customers", "Content", "Campaigns", "Revenue"];

const NODES = NODE_LABELS.map((label, index) => {
  const angle = ((-90 + index * 72) * Math.PI) / 180;
  return {
    label,
    x: Number((CENTER + RADIUS * Math.cos(angle)).toFixed(1)),
    y: Number((CENTER + RADIUS * Math.sin(angle)).toFixed(1)),
  };
});

export function GrowthEngine() {
  return (
    <svg
      viewBox="0 0 400 400"
      role="img"
      aria-label="Diagram of an AI core connected to leads, customers, content, campaigns and revenue"
      className="engine"
    >
      <circle cx={CENTER} cy={CENTER} r={RADIUS} className="engine-orbit" />
      {NODES.map((node) => (
        <line key={`line-${node.label}`} x1={CENTER} y1={CENTER} x2={node.x} y2={node.y} className="engine-flow" />
      ))}
      <circle cx={CENTER} cy={CENTER} r={58} className="engine-core" />
      <text x={CENTER} y={CENTER - 4} textAnchor="middle" className="engine-core-label">AI core</text>
      <text x={CENTER} y={CENTER + 14} textAnchor="middle" className="engine-core-sub">growth</text>
      {NODES.map((node) => (
        <g key={`node-${node.label}`}>
          <circle cx={node.x} cy={node.y} r={34} className="engine-node" />
          <text x={node.x} y={node.y + 4} textAnchor="middle" className="engine-node-label">{node.label}</text>
        </g>
      ))}
    </svg>
  );
}
