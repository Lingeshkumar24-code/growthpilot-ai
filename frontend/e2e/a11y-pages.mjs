// axe-core scan of the seven authenticated module pages, at desktop and 390px widths.
// Seeds one real record per module through the API so each page shows real content, not only empty states.
// Requires the API on :8000 and `next start` on :3000.
import fs from "node:fs";
import path from "node:path";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const API = process.env.API_URL ?? "http://localhost:8000";
const AXE_PATH = path.resolve("node_modules/axe-core/axe.min.js");
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const ROUTES = ["/dashboard", "/analytics", "/outreach", "/content", "/planner", "/campaigns", "/team"];
const VIEWPORTS = { desktop: { width: 1366, height: 900 }, phone: { width: 390, height: 844, isMobile: true, hasTouch: true } };
// Each case: [name, viewport, colour scheme]. Light and dark are both scanned on desktop; phone is light.
const CASES = [["desktop-light", VIEWPORTS.desktop, "light"], ["desktop-dark", VIEWPORTS.desktop, "dark"], ["phone-light", VIEWPORTS.phone, "light"]];
const stamp = Date.now().toString(36);

async function api(method, route, token, orgId, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (orgId) headers["X-Organization-Id"] = orgId;
  const response = await fetch(`${API}${route}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw new Error(`${method} ${route} -> ${response.status}: ${await response.text()}`);
  return response.status === 204 ? null : response.json();
}

// Seed a real owner with one lead, a content draft, a campaign, a social post and a follow-up draft.
async function seed() {
  const email = `pages-${stamp}@example.com`;
  const reg = await api("POST", "/api/v1/auth/register", null, null,
    { email, password: "correct-horse-pages", name: "Page Auditor", organization_name: "Audit Co" });
  const token = reg.access_token;
  const orgId = (await api("GET", "/api/v1/organizations", token))[0].id;
  const lead = await api("POST", "/api/v1/leads", token, orgId,
    { name: "Ravi Kumar", email: `ravi-${stamp}@example.com`, company: "Initech", engagement: 70, purchase_intent: 85 });
  await api("POST", "/api/v1/content", token, orgId, { title: "Spring offer", content_type: "blog", audience: "cafes" });
  await api("POST", "/api/v1/campaigns", token, orgId, {
    name: "Spring push", budget_cents: 250000, channels: [{ name: "Email", weight: 60 }, { name: "Search", weight: 40 }],
  });
  await api("POST", "/api/v1/social/posts", token, orgId, { platform: "linkedin", body: "Seeded post", scheduled_for: new Date().toISOString() });
  await api("POST", "/api/v1/outreach/drafts/generate", token, orgId, { lead_id: lead.id });
  return { email, password: "correct-horse-pages", token, orgId };
}

async function sessionPage(browser, viewport, seeded) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport(viewport);
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.evaluate((session) => localStorage.setItem("growthpilot.session", JSON.stringify(session)), {
    token: seeded.token, orgId: seeded.orgId, email: seeded.email, name: "Page Auditor",
  });
  return page;
}

async function runAxe(page) {
  await page.addScriptTag({ path: AXE_PATH });
  return page.evaluate(async (tags) => {
    const result = await window.axe.run(document, { runOnly: { type: "tag", values: tags } });
    return result.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length,
      targets: v.nodes.slice(0, 4).map((n) => n.target.join(" ")),
      sample: v.nodes[0]?.html.slice(0, 160),
    }));
  }, WCAG_TAGS);
}

const seeded = await seed();
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter((arg) => arg !== "--single-process"),
  headless: true,
});

const results = [];
for (const [viewportName, viewport, scheme] of CASES) {
  const page = await sessionPage(browser, viewport, seeded);
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  for (const route of ROUTES) {
    await page.goto(`${BASE}${route}`, { waitUntil: "networkidle0" });
    await page.waitForFunction(() => !document.body.textContent.includes("Loading"), { timeout: 15000 }).catch(() => {});
    const violations = await runAxe(page);
    results.push({ viewport: viewportName, route, violations });
    console.log(violations.length === 0 ? "PASS" : "FAIL", `${viewportName} ${route}`,
      violations.length ? JSON.stringify(violations.map((v) => `${v.id}(${v.nodes})`)) : "0 violations");
  }
  await page.close();
}
await browser.close();

const failing = results.filter((r) => r.violations.length);
fs.writeFileSync(path.resolve("e2e/a11y-pages-results.json"),
  JSON.stringify({ ranAt: new Date().toISOString(), rules: WCAG_TAGS, results }, null, 2));
console.log(`\nAXE PAGES: ${results.length - failing.length}/${results.length} pages with 0 violations`);
process.exit(failing.length ? 1 : 0);
