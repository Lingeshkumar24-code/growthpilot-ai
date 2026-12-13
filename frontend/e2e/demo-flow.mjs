// One reproducible demo, from the public landing page through all seven modules, using disposable data.
// Covers: landing -> register -> lead + scoring -> guided tour -> follow-up (drafted, approved by a teammate,
// mock send) -> content -> planner -> campaign -> analytics -> copilot. Nothing is sent or published.
// Requires the API on :8000 and the web app on :3000 (from `next start`).
import fs from "node:fs";
import path from "node:path";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const API = process.env.API_URL ?? "http://localhost:8000";
const DESKTOP = { width: 1366, height: 900 };
const stamp = Date.now().toString(36);
const OWNER = { name: "Demo Owner", org: "Demo Bakery", email: `demo-owner-${stamp}@example.com`, password: "demo-owner-pass" };
const TEAMMATE = { name: "Demo Teammate", org: "Teammate Co", email: `demo-mate-${stamp}@example.com`, password: "demo-mate-pass" };
const LEAD = { name: "Ravi Kumar", email: `ravi-${stamp}@example.com`, company: "Initech" };
const steps = [];

function step(name, ok, detail = "") {
  steps.push({ name, status: ok ? "pass" : "fail", detail });
  console.log(ok ? "PASS" : "FAIL", name, detail ? `- ${detail}` : "");
}

async function run(name, fn) {
  try {
    await fn();
    step(name, true);
  } catch (error) {
    step(name, false, String(error.message).split("\n")[0]);
    throw error; // a broken step stops the demo: later steps depend on earlier data
  }
}

async function api(method, route, token, orgId, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (orgId) headers["X-Organization-Id"] = orgId;
  const response = await fetch(`${API}${route}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw new Error(`${method} ${route} -> ${response.status}: ${await response.text()}`);
  return response.status === 204 ? null : response.json();
}

// innerText = visible text. textContent also matches embedded <script> data, which gave a false pass.
async function expectText(page, text, timeout = 15000) {
  await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, text);
}
async function clickButton(page, text) {
  const el = await page.waitForSelector(`::-p-xpath(//button[normalize-space(.)="${text}"])`, { timeout: 15000 });
  await el.click();
}
async function fillField(page, label, value) {
  const el = await page.waitForSelector(`::-p-xpath(//label[contains(normalize-space(.), "${label}")]//*[self::input or self::textarea])`, { timeout: 15000 });
  await el.click({ clickCount: 3 });
  await el.press("Backspace");
  await el.type(String(value));
}

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter((arg) => arg !== "--single-process"),
  headless: true,
  defaultViewport: DESKTOP,
});
const pageErrors = new Set();
async function newPage() {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport(DESKTOP);
  page.on("pageerror", (error) => pageErrors.add(String(error.message).split("\n")[0]));
  return page;
}

let owner, mate, owner_token, owner_org, lead_id;

await run("1. landing page loads and links to registration", async () => {
  owner = await newPage();
  await owner.goto(BASE, { waitUntil: "networkidle0" });
  await expectText(owner, "Turn Intelligence Into Business Growth.");
  await clickButton(owner, "Get Started Free").catch(async () => {
    const link = await owner.waitForSelector('::-p-xpath(//a[normalize-space(.)="Get Started Free"])', { timeout: 10000 });
    await link.click();
  });
  await owner.waitForFunction(() => location.pathname === "/register", { timeout: 10000 });
  // Client-side navigation: wait until the form is hydrated and the page has no pending requests.
  await owner.waitForSelector('::-p-xpath(//button[normalize-space(.)="Create account"])', { timeout: 10000 });
  await owner.waitForNetworkIdle({ idleTime: 500, timeout: 10000 });
});

await run("2. register a disposable owner account", async () => {
  await fillField(owner, "Your name", OWNER.name);
  await fillField(owner, "Business name", OWNER.org);
  await fillField(owner, "Email", OWNER.email);
  await fillField(owner, "Password", OWNER.password);
  await clickButton(owner, "Create account");
  await owner.waitForFunction(() => location.pathname === "/dashboard", { timeout: 15000 }).catch(async () => {
    const shown = await owner.evaluate(() => document.body.innerText.slice(0, 200));
    throw new Error(`registration did not reach /dashboard; page shows: ${shown.replace(/\n/g, " | ")}`);
  });
  await expectText(owner, "Add lead");
  const session = await owner.evaluate(() => JSON.parse(localStorage.getItem("growthpilot.session")));
  if (!session) {
    const where = await owner.evaluate(() => ({ url: location.href, keys: Object.keys(localStorage) }));
    throw new Error(`no stored session; page state ${JSON.stringify(where)}`);
  }
  owner_token = session.token;
  owner_org = session.orgId;
});

await run("3. add a lead with scoring factors (Pipeline)", async () => {
  await clickButton(owner, "Add lead");
  await fillField(owner, "Name", LEAD.name);
  await fillField(owner, "Email", LEAD.email);
  await fillField(owner, "Company", LEAD.company);
  await fillField(owner, "Engagement", "70");
  await fillField(owner, "Purchase intent", "85");
  await clickButton(owner, "Save lead");
  // CSS capitalizes the badge, so check the score and the class separately.
  await expectText(owner, "78.2");
  await expectText(owner, "Hot");
  lead_id = await owner.$eval('a[href^="/leads/"]', (a) => a.getAttribute("href").split("/")[2]);
});

await run("4. lead detail shows the scoring breakdown", async () => {
  await owner.goto(`${BASE}/leads/${lead_id}`, { waitUntil: "networkidle0" });
  await expectText(owner, "Contributes");
  await expectText(owner, "pts");
});

await run("5. guided tour starts, highlights a real control and steps forward", async () => {
  await owner.goto(`${BASE}/dashboard`, { waitUntil: "networkidle0" });
  await clickButton(owner, "Guided tour");
  await expectText(owner, "Your pipeline");
  await owner.waitForSelector('[data-tour="pipeline"][data-tour-highlight="true"]', { timeout: 10000 });
  await clickButton(owner, "Next");
  await expectText(owner, "Add a lead");
  await clickButton(owner, "Exit tour");
  await owner.waitForFunction(() => !document.querySelector('aside[aria-label="Guided tour"]'), { timeout: 5000 });
});

await run("6. follow-up: template draft, approved by a teammate, mock send", async () => {
  await owner.goto(`${BASE}/outreach`, { waitUntil: "networkidle0" });
  await owner.waitForSelector("select", { timeout: 10000 });
  await owner.select("select", lead_id);
  await clickButton(owner, "Create template draft");
  await expectText(owner, "Draft created from a template");

  // A second person approves. Created through the API so the flow stays disposable.
  const invite = await api("POST", "/api/v1/invitations", owner_token, owner_org, { email: TEAMMATE.email, role: "marketing_manager" });
  const reg = await api("POST", "/api/v1/auth/register", null, null, { email: TEAMMATE.email, password: TEAMMATE.password, name: TEAMMATE.name, organization_name: TEAMMATE.org });
  const accepted = await api("POST", "/api/v1/invitations/accept", reg.access_token, null, { token: invite.token });
  mate = await newPage();
  await mate.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await mate.evaluate((session) => localStorage.setItem("growthpilot.session", JSON.stringify(session)), {
    token: reg.access_token, orgId: accepted.organization_id, email: TEAMMATE.email, name: TEAMMATE.name,
  });
  await mate.goto(`${BASE}/outreach`, { waitUntil: "networkidle0" });
  await expectText(mate, "Following up");
  await clickButton(mate, "Approve");
  await expectText(mate, "Approved.");
  await clickButton(mate, "Record send (mock)");
  await expectText(mate, "Nothing was sent to a real inbox");
});

await run("7. content: generate a template draft and see its version history", async () => {
  await owner.goto(`${BASE}/content`, { waitUntil: "networkidle0" });
  await expectText(owner, "template (no LLM provider configured)");
  await fillField(owner, "Title", "Spring menu");
  await fillField(owner, "Audience", "local customers");
  await clickButton(owner, "Generate draft");
  await expectText(owner, "Draft generated from a template");
  const titled = await owner.waitForSelector('::-p-xpath(//button[contains(., "Spring menu")])', { timeout: 10000 });
  await titled.click();
  await expectText(owner, "Version history");
});

await run("8. social planner: save a draft and see the calendar", async () => {
  await owner.goto(`${BASE}/planner`, { waitUntil: "networkidle0" });
  await owner.type("textarea", "Demo post: fresh bread on Saturday");
  await clickButton(owner, "Save draft");
  await expectText(owner, "Draft saved");
  await owner.waitForSelector('[aria-label="Content calendar"]', { timeout: 10000 });
});

await run("9. campaign: save a plan, see the budget split and strategy, nothing spent", async () => {
  await owner.goto(`${BASE}/campaigns`, { waitUntil: "networkidle0" });
  await fillField(owner, "Name", "Spring push");
  await fillField(owner, "Budget (USD)", "1200");
  await clickButton(owner, "Save plan");
  await expectText(owner, "Nothing has been spent");
  await expectText(owner, "$1,200.00");
  await expectText(owner, "Strategy (template)");
});

await run("10. analytics: charts render from the stored records", async () => {
  await owner.goto(`${BASE}/analytics`, { waitUntil: "networkidle0" });
  await expectText(owner, "Pipeline funnel");
  await owner.waitForFunction(() => document.querySelectorAll('svg[role="img"]').length >= 3, { timeout: 10000 });
});

await run("11. growth copilot routes a question to a specialist and shows its trace", async () => {
  await owner.goto(`${BASE}/copilot`, { waitUntil: "networkidle0" });
  await fillField(owner, "Ask the copilot", "Which leads should I prioritize this week?");
  await clickButton(owner, "Ask");
  await expectText(owner, "lead intelligence");
  await expectText(owner, "lead_intelligence");
});

await run("12. live AI is off by default in this run", async () => {
  const status = await api("GET", "/api/v1/content/ai-status", owner_token, owner_org);
  if (status.configured !== false || status.live_verified !== false) throw new Error(JSON.stringify(status));
});

await browser.close();
const failed = steps.filter((s) => s.status === "fail");
const summary = { base: BASE, ranAt: new Date().toISOString(), passed: steps.length - failed.length, failed: failed.length,
  pageErrors: [...pageErrors], steps };
fs.writeFileSync(path.resolve("e2e/demo-results.json"), JSON.stringify(summary, null, 2));
console.log(`\nDEMO: ${summary.passed}/${steps.length} steps passed, ${summary.pageErrors.length} distinct page errors`);
process.exit(failed.length ? 1 : 0);
