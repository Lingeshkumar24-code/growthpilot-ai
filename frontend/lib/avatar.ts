/** Deterministic professional SVG portrait/monogram image generated from a lead's name. */

const PALETTES = [
  { bg: "#0f0f0f", ring: "#f5efe2", text: "#ffffff", accent: "#d4c5a9" },
  { bg: "#262626", ring: "#ffffff", text: "#f5efe2", accent: "#a3a3a3" },
  { bg: "#f5efe2", ring: "#0f0f0f", text: "#0f0f0f", accent: "#404040" },
  { bg: "#1c1917", ring: "#e7e5e4", text: "#fafaf9", accent: "#a8a29e" },
  { bg: "#ebe3d3", ring: "#141414", text: "#141414", accent: "#525252" },
];

function hashName(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function leadAvatarUrl(name: string, company?: string | null): string {
  const key = `${name}|${company ?? ""}`;
  const hash = hashName(key);
  const pal = PALETTES[hash % PALETTES.length];
  const initials = getInitials(name);
  const angle = (hash % 360);

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80">`,
    `<defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%" gradientTransform="rotate(${angle} 0.5 0.5)">`,
    `<stop offset="0%" stop-color="${pal.bg}"/>`,
    `<stop offset="100%" stop-color="${pal.accent}"/>`,
    `</linearGradient></defs>`,
    `<rect width="80" height="80" rx="20" fill="url(#g)"/>`,
    `<circle cx="40" cy="40" r="34" fill="none" stroke="${pal.ring}" stroke-width="2" stroke-opacity="0.35"/>`,
    `<circle cx="62" cy="18" r="10" fill="${pal.ring}" fill-opacity="0.14"/>`,
    `<text x="40" y="48" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="26" font-weight="800" fill="${pal.text}">${initials}</text>`,
    `</svg>`,
  ].join("");

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
