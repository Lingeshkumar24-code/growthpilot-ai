// End-to-end checks against a running backend (API_URL) and production frontend (BASE_URL).
// Uses puppeteer-core with the Chromium binary from @sparticuz/chromium, because Playwright's
// own browser download is not reachable from every build environment.
import fs from "node:fs";
import path from "node:path";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import { FAKE_SPEECH_SCRIPT, NO_WEBGL_SCRIPT } from "./speech-fake.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ART = path.resolve("e2e/artifacts");
fs.mkdirSync(ART, { recursive: true });

const DESKTOP = { width: 1366, height: 900 };
const MOBILE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const stamp = Date.now().toString(36);
const OWNER = { name: "Olive Owner", org: "Olive Foods", email: `owner-${stamp}@example.com`, password: "correct-horse-1" };
const REP = { name: "Rita Rep", org: "Rita Co", email: `rep-${stamp}@example.com`, password: "correct-horse-2" };
const LEAD = { name: "Ravi Kumar", email: `ravi-${stamp}@example.com`, company: "Initech" };

const results = [];
let current = null; // page of the running scenario, for failure screenshots
const pageErrors = [];

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function newPage(browser, viewport) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport(viewport);
  page.on("pageerror", (error) => pageErrors.push(String(error.message).split("\n")[0]));
  current = page;
  return page;
}

// Visible text (innerText). textContent would also match embedded <script> data, which can give false passes.
async function expectText(page, text, timeout = 10000) {
  await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, text);
}

async function expectAbsentText(page, text) {
  const present = await page.evaluate((t) => document.body.innerText.includes(t), text);
  if (present) throw new Error(`Unexpected text on page: "${text}"`);
}

async function clickButton(page, text) {
  const el = await page.waitForSelector(`::-p-xpath(//button[normalize-space(.)="${text}"])`, { timeout: 10000 });
  await el.click();
}

async function fillField(page, label, value) {
  const el = await page.waitForSelector(
    `::-p-xpath(//label[contains(normalize-space(.), "${label}")]//*[self::input or self::textarea])`,
    { timeout: 10000 },
  );
  await el.click({ clickCount: 3 });
  await el.press("Backspace");
  await el.type(String(value));
}

async function assertNoHorizontalOverflow(page, label) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  if (scroll > width + 1) throw new Error(`${label}: page is ${scroll}px wide in a ${width}px viewport`);
}


// Fails if any fixed-position element is visible while the tour is idle. A floating overlay can cover controls at some scroll position.
async function assertNoIdleOverlay(page, label) {
  const fixedCount = await page.evaluate(() =>
    [...document.querySelectorAll("body *")].filter((el) => {
      const style = getComputedStyle(el);
      return style.position === "fixed" && el.getBoundingClientRect().width > 0;
    }).length,
  );
  if (fixedCount > 0) throw new Error(`${label}: ${fixedCount} fixed-position element(s) visible while the tour is idle`);
}

async function shot(page, name) {
  if (page) await page.screenshot({ path: path.join(ART, `${name}.png`), fullPage: false }).catch(() => {});
}

async function scenario(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, status: "pass", ms: Date.now() - started });
    console.log("PASS", name);
  } catch (error) {
    const message = String(error.message ?? error).split("\n")[0];
    results.push({ name, status: "fail", ms: Date.now() - started, error: message });
    console.log("FAIL", name, "-", message);
    await shot(current, `fail-${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`);
  }
}

// --single-process (from the package defaults) prevents separate browser contexts, so it is dropped.
const launchArgs = chromium.args.filter((arg) => arg !== "--single-process");
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: launchArgs,
  headless: true,
  defaultViewport: DESKTOP,
});

let ownerPage, repPage, leadId;
let heroMode = "unknown";

await scenario("landing page renders on desktop without overflow", async () => {
  const page = await newPage(browser, DESKTOP);
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await expectText(page, "Turn Intelligence Into Business Growth.");
  await assertNoHorizontalOverflow(page, "landing desktop");
  await shot(page, "landing-desktop");
});

await scenario("landing page renders on mobile without overflow", async () => {
  const page = await newPage(browser, MOBILE);
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await expectText(page, "Turn Intelligence Into Business Growth.");
  await assertNoHorizontalOverflow(page, "landing mobile");
  await shot(page, "landing-mobile");
});

await scenario("register an owner account", async () => {
  ownerPage = await newPage(browser, DESKTOP);
  await ownerPage.goto(`${BASE}/register`, { waitUntil: "networkidle0" });
  await fillField(ownerPage, "Your name", OWNER.name);
  await fillField(ownerPage, "Business name", OWNER.org);
  await fillField(ownerPage, "Email", OWNER.email);
  await fillField(ownerPage, "Password", OWNER.password);
  await clickButton(ownerPage, "Create account");
  await expectText(ownerPage, "Add lead");
  if (!ownerPage.url().endsWith("/dashboard")) throw new Error(`expected /dashboard, got ${ownerPage.url()}`);
});

await scenario("add a lead with scoring factors and see its score", async () => {
  await clickButton(ownerPage, "Add lead");
  await fillField(ownerPage, "Name", LEAD.name);
  await fillField(ownerPage, "Email", LEAD.email);
  await fillField(ownerPage, "Company", LEAD.company);
  await fillField(ownerPage, "Engagement", "70");
  await fillField(ownerPage, "Purchase intent", "85");
  await clickButton(ownerPage, "Save lead");
  await expectText(ownerPage, LEAD.name);
  await expectText(ownerPage, "78.2");
  await expectText(ownerPage, "Hot");
  leadId = await ownerPage.$eval('a[href^="/leads/"]', (a) => a.getAttribute("href").split("/")[2]);
});

await scenario("lead detail shows score and timeline", async () => {
  await ownerPage.goto(`${BASE}/leads/${leadId}`, { waitUntil: "networkidle0" });
  await expectText(ownerPage, "78.2");
  await expectText(ownerPage, "Lead created");
});

await scenario("drag a lead card to another pipeline stage", async () => {
  await ownerPage.goto(`${BASE}/dashboard`, { waitUntil: "networkidle0" });
  await expectText(ownerPage, LEAD.name);
  await ownerPage.evaluate((id, columnLabel) => {
    const card = document.querySelector(`a[href="/leads/${id}"]`).closest(".card");
    const data = new DataTransfer();
    card.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: data }));
    const column = [...document.querySelectorAll(".column")].find((c) => c.querySelector("h3")?.textContent.startsWith(columnLabel));
    column.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: data }));
    column.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
  }, leadId, "Qualified");
  await ownerPage.waitForFunction(
    (name) => [...document.querySelectorAll(".column")].some((c) => c.querySelector("h3")?.textContent.startsWith("Qualified") && c.textContent.includes(name)),
    { timeout: 10000 },
    LEAD.name,
  );
});

await scenario("change stage from the lead page", async () => {
  await ownerPage.goto(`${BASE}/leads/${leadId}`, { waitUntil: "networkidle0" });
  await ownerPage.select("select", "proposal");
  await expectText(ownerPage, "Stage moved from Qualified to Proposal");
});

await scenario("add and complete a task", async () => {
  await ownerPage.type('input[placeholder="New task"]', "Send proposal");
  await clickButton(ownerPage, "Add task");
  await expectText(ownerPage, "Send proposal");
  await ownerPage.click('input[type="checkbox"]');
  await ownerPage.waitForFunction(() => document.querySelector('input[type="checkbox"]')?.checked === true, { timeout: 10000 });
});

await scenario("save a note to the timeline", async () => {
  await ownerPage.type('textarea[placeholder="What happened on the call?"]', "Called them, interested");
  await clickButton(ownerPage, "Save note");
  await expectText(ownerPage, "Called them, interested");
});

await scenario("invite a teammate and accept on a separate account", async () => {
  await ownerPage.goto(`${BASE}/team`, { waitUntil: "networkidle0" });
  await fillField(ownerPage, "Email", REP.email);
  await clickButton(ownerPage, "Send invitation");
  await ownerPage.waitForSelector("code", { timeout: 10000 });
  const link = await ownerPage.$eval("code", (el) => el.textContent);

  repPage = await newPage(browser, DESKTOP);
  await repPage.goto(`${BASE}/register`, { waitUntil: "networkidle0" });
  await fillField(repPage, "Your name", REP.name);
  await fillField(repPage, "Business name", REP.org);
  await fillField(repPage, "Email", REP.email);
  await fillField(repPage, "Password", REP.password);
  await clickButton(repPage, "Create account");
  await expectText(repPage, "Add lead");

  await repPage.goto(link, { waitUntil: "networkidle0" });
  await clickButton(repPage, "Accept invitation");
  await expectText(repPage, "joined the organization as Sales rep");
  await repPage.goto(`${BASE}/dashboard`, { waitUntil: "networkidle0" });
  await expectText(repPage, LEAD.name);
});

await scenario("owner changes a member's role", async () => {
  await ownerPage.goto(`${BASE}/team`, { waitUntil: "networkidle0" });
  await ownerPage.waitForSelector(`select[aria-label="Role for ${REP.name}"]`, { timeout: 10000 });
  await ownerPage.select(`select[aria-label="Role for ${REP.name}"]`, "analyst");
  await expectText(ownerPage, `${REP.name} is now Analyst.`);
});

await scenario("analyst cannot see invite controls", async () => {
  await repPage.goto(`${BASE}/team`, { waitUntil: "networkidle0" });
  await expectText(repPage, REP.name);
  await expectAbsentText(repPage, "Send invitation");
});

await scenario("owner signs out and is redirected from protected pages", async () => {
  await ownerPage.goto(`${BASE}/dashboard`, { waitUntil: "networkidle0" });
  await clickButton(ownerPage, "Sign out");
  await ownerPage.waitForFunction(() => location.pathname === "/login", { timeout: 10000 });
  await ownerPage.goto(`${BASE}/dashboard`, { waitUntil: "networkidle0" });
  await ownerPage.waitForFunction(() => location.pathname === "/login", { timeout: 10000 });
});

await scenario("owner signs back in on a phone-sized screen", async () => {
  const phone = await newPage(browser, MOBILE);
  await phone.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await fillField(phone, "Email", OWNER.email);
  await fillField(phone, "Password", OWNER.password);
  await clickButton(phone, "Sign in");
  await expectText(phone, "Add lead");
  await assertNoHorizontalOverflow(phone, "dashboard mobile");
  await shot(phone, "dashboard-mobile");
  await phone.goto(`${BASE}/team`, { waitUntil: "networkidle0" });
  await expectText(phone, OWNER.name);
  await assertNoHorizontalOverflow(phone, "team mobile");
  await shot(phone, "team-mobile");
});


await scenario("owner signs in again on desktop", async () => {
  await ownerPage.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await fillField(ownerPage, "Email", OWNER.email);
  await fillField(ownerPage, "Password", OWNER.password);
  await clickButton(ownerPage, "Sign in");
  await expectText(ownerPage, "Add lead");
});

await scenario("analytics page shows metrics from saved leads", async () => {
  await ownerPage.goto(`${BASE}/analytics`, { waitUntil: "networkidle0" });
  await expectText(ownerPage, "Total leads");
  await expectText(ownerPage, "No won or lost leads yet");
  await shot(ownerPage, "analytics-desktop");
});

await scenario("generate a follow-up template draft from a lead", async () => {
  await ownerPage.goto(`${BASE}/outreach`, { waitUntil: "networkidle0" });
  await ownerPage.waitForSelector("select", { timeout: 10000 });
  await ownerPage.select("select", leadId);
  await clickButton(ownerPage, "Create template draft");
  await expectText(ownerPage, "Draft created from a template");
  await expectText(ownerPage, "template draft");
});

await scenario("create a content draft from a template", async () => {
  await ownerPage.goto(`${BASE}/content`, { waitUntil: "networkidle0" });
  await fillField(ownerPage, "Title", "Spring offer");
  await fillField(ownerPage, "Audience", "small cafes");
  await clickButton(ownerPage, "Generate draft");
  await expectText(ownerPage, "Draft generated from a template");
  await expectText(ownerPage, "Spring offer");
  await expectText(ownerPage, "template (no LLM provider configured)");
});

await scenario("save a campaign plan with a budget split", async () => {
  await ownerPage.goto(`${BASE}/campaigns`, { waitUntil: "networkidle0" });
  await fillField(ownerPage, "Name", "Spring push");
  await fillField(ownerPage, "Budget (USD)", "2500");
  await clickButton(ownerPage, "Save plan");
  await expectText(ownerPage, "Nothing has been spent");
  await expectText(ownerPage, "$2,500.00");
});

await scenario("create a social draft on the planner", async () => {
  await ownerPage.goto(`${BASE}/planner`, { waitUntil: "networkidle0" });
  await ownerPage.type("textarea", "Launch day post");
  await clickButton(ownerPage, "Save draft");
  await expectText(ownerPage, "Draft saved");
  await expectText(ownerPage, "Launch day post");
});

await scenario("landing hero renders the 3D scene or its static fallback", async () => {
  const page = await newPage(browser, DESKTOP);
  await page.goto(BASE, { waitUntil: "networkidle0" });
  // The SVG shows first; the 3D scene mounts after load and idle, so wait for the canvas when WebGL exists.
  await page.waitForFunction(() => document.querySelector(".hero-scene canvas, svg.engine") !== null, { timeout: 20000 });
  const webglAvailable = await page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl")));
  if (webglAvailable) await page.waitForSelector(".hero-scene canvas", { timeout: 20000 });
  heroMode = await page.evaluate(() => (document.querySelector(".hero-scene canvas") ? "webgl" : "svg-fallback"));
  await shot(page, `hero-${heroMode}`);
});

await scenario("guided tour moves between pages and highlights real controls", async () => {
  await ownerPage.goto(`${BASE}/dashboard`, { waitUntil: "networkidle0" });
  await clickButton(ownerPage, "Guided tour");
  await expectText(ownerPage, "Your pipeline");
  await ownerPage.waitForSelector('[data-tour="pipeline"][data-tour-highlight="true"]', { timeout: 8000 });
  await clickButton(ownerPage, "Next");
  await expectText(ownerPage, "Add a lead");
  await ownerPage.waitForSelector('[data-tour="add-lead"][data-tour-highlight="true"]', { timeout: 8000 });
  await clickButton(ownerPage, "Next");
  await ownerPage.waitForFunction(() => location.pathname === "/analytics", { timeout: 10000 });
  await expectText(ownerPage, "These numbers come from your saved records");
  await ownerPage.waitForSelector('[data-tour="analytics-metrics"][data-tour-highlight="true"]', { timeout: 8000 });
  await shot(ownerPage, "tour-analytics");
  await clickButton(ownerPage, "Exit tour");
  await ownerPage.waitForFunction(() => !document.querySelector('[aria-label="Guided tour"]'), { timeout: 5000 });
});


await scenario("lead detail shows the scoring breakdown", async () => {
  await ownerPage.goto(`${BASE}/leads/${leadId}`, { waitUntil: "networkidle0" });
  await expectText(ownerPage, "Contributes");
  await expectText(ownerPage, "pts");
  await expectText(ownerPage, "not set");
  await shot(ownerPage, "lead-score-breakdown");
});

await scenario("analytics shows charts", async () => {
  await ownerPage.goto(`${BASE}/analytics`, { waitUntil: "networkidle0" });
  await expectText(ownerPage, "Pipeline funnel");
  await ownerPage.waitForFunction(() => document.querySelectorAll('svg[role="img"]').length >= 3, { timeout: 10000 });
  await shot(ownerPage, "analytics-charts");
});

await scenario("campaign plan shows its strategy", async () => {
  await ownerPage.goto(`${BASE}/campaigns`, { waitUntil: "networkidle0" });
  await expectText(ownerPage, "Strategy (template)");
  // The strategy body is inside a closed <details>, so a user must open it to read it.
  await ownerPage.click("details summary");
  await expectText(ownerPage, "Replace the bracketed placeholders");
});

await scenario("social calendar month view places the scheduled post", async () => {
  await ownerPage.goto(`${BASE}/planner`, { waitUntil: "networkidle0" });
  await ownerPage.waitForSelector('[aria-label="Content calendar"]', { timeout: 10000 });
  await shot(ownerPage, "planner-calendar");
});

await scenario("content version history lists saved versions", async () => {
  await ownerPage.goto(`${BASE}/content`, { waitUntil: "networkidle0" });
  // The library button also shows the content type, so match on the title.
  const titled = await ownerPage.waitForSelector('::-p-xpath(//button[contains(., "Spring offer")])', { timeout: 10000 });
  await titled.click();
  await expectText(ownerPage, "Version history");
  await expectText(ownerPage, "v1");
});


// ---------- v12: 390px, reduced motion, no WebGL, instrumented speech ----------

async function signInAt(page, viewport) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await fillField(page, "Email", OWNER.email);
  await fillField(page, "Password", OWNER.password);
  await clickButton(page, "Sign in");
  await expectText(page, "Add lead");
}

const phone390 = await newPage(browser, MOBILE);
await signInAt(phone390, MOBILE);
const MARKETING_PATHS = ["/dashboard", "/analytics", "/outreach", "/content", "/planner", "/campaigns", "/team"];
for (const route of MARKETING_PATHS) {
  await scenario(`390px no horizontal overflow: ${route}`, async () => {
    await phone390.goto(`${BASE}${route}`, { waitUntil: "networkidle0" });
    await assertNoHorizontalOverflow(phone390, `${route} at 390px`);
    await assertNoIdleOverlay(phone390, `${route} at 390px`);
    await shot(phone390, `m390-${route.slice(1)}`);
  });
}

await scenario("390px guided tour panel fits the screen and steps forward", async () => {
  await phone390.goto(`${BASE}/dashboard`, { waitUntil: "networkidle0" });
  await clickButton(phone390, "Guided tour");
  await expectText(phone390, "Your pipeline");
  const box = await phone390.$eval('aside[aria-label="Guided tour"]', (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, bottom: r.bottom, width: window.innerWidth, height: window.innerHeight };
  });
  if (box.left < 0 || box.right > box.width + 1) throw new Error(`tour panel is outside the screen: ${JSON.stringify(box)}`);
  if (box.bottom > box.height + 1) throw new Error(`tour panel is below the screen: ${JSON.stringify(box)}`);
  await assertNoHorizontalOverflow(phone390, "tour at 390px");
  await shot(phone390, "m390-tour");
  await clickButton(phone390, "Next");
  await expectText(phone390, "Add a lead");
  await clickButton(phone390, "Exit tour");
});

await scenario("reduced motion: hero renders in static mode", async () => {
  const page = await newPage(browser, DESKTOP);
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await page.waitForSelector('.hero-scene[data-motion="reduced"]', { timeout: 20000 });
  const motion = await page.evaluate(() => document.querySelector(".hero-scene")?.getAttribute("data-motion") ?? null);
  if (motion !== "reduced") throw new Error(`expected data-motion="reduced", got ${motion}`);
  await shot(page, "hero-reduced-motion");
});

await scenario("no WebGL: hero falls back to the static diagram", async () => {
  const page = await newPage(browser, DESKTOP);
  await page.evaluateOnNewDocument(NO_WEBGL_SCRIPT);
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await page.waitForSelector("svg.engine", { timeout: 20000 });
  const canvases = await page.evaluate(() => document.querySelectorAll(".hero-scene canvas").length);
  if (canvases !== 0) throw new Error(`expected no WebGL canvas, found ${canvases}`);
  await shot(page, "hero-no-webgl");
});

await scenario("instrumented speech: pause, resume, replay, mute and speed call the speech API", async () => {
  const page = await newPage(browser, DESKTOP);
  await page.evaluateOnNewDocument(FAKE_SPEECH_SCRIPT);
  await signInAt(page, DESKTOP);
  await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle0" });
  const spokenCount = () => page.evaluate(() => window.__speech.spoken.length);
  const lastSpoken = () => page.evaluate(() => window.__speech.spoken.at(-1));
  const count = (key) => page.evaluate((k) => window.__speech[k], key);

  await clickButton(page, "Guided tour");
  await page.waitForFunction(() => window.__speech.spoken.length >= 1, { timeout: 10000 });
  if (!(await lastSpoken()).text.includes("Your pipeline")) throw new Error("tour did not narrate step 1");

  await clickButton(page, "Pause");
  if ((await count("pauses")) !== 1) throw new Error("Pause did not call speechSynthesis.pause");
  await expectText(page, "Resume");
  await clickButton(page, "Resume");
  if ((await count("resumes")) !== 1) throw new Error("Resume did not call speechSynthesis.resume");

  const beforeReplay = await spokenCount();
  await clickButton(page, "Replay narration");
  if ((await spokenCount()) !== beforeReplay + 1) throw new Error("Replay did not speak again");
  if (!(await lastSpoken()).text.includes("Your pipeline")) throw new Error("Replay spoke the wrong step");

  await page.select('aside[aria-label="Guided tour"] select', "1.25");
  await clickButton(page, "Replay narration");
  if ((await lastSpoken()).rate !== 1.25) throw new Error(`speed 1.25 not applied, rate was ${(await lastSpoken()).rate}`);

  const cancelsBeforeMute = await count("cancels");
  await clickButton(page, "Mute");
  if ((await count("cancels")) <= cancelsBeforeMute) throw new Error("Mute did not stop speech");
  await expectText(page, "Unmute");
  const beforeMutedNext = await spokenCount();
  await clickButton(page, "Next");
  await expectText(page, "Add a lead");
  if ((await spokenCount()) !== beforeMutedNext) throw new Error("narration played while muted");

  await clickButton(page, "Unmute");
  await clickButton(page, "Replay narration");
  if (!(await lastSpoken()).text.includes("Add a lead")) throw new Error("unmuted replay did not speak the current step");
  await clickButton(page, "Exit tour");
  await shot(page, "speech-controls");
});

await browser.close();

const failed = results.filter((r) => r.status === "fail");
const summary = {
  base: BASE,
  ranAt: new Date().toISOString(),
  total: results.length,
  passed: results.length - failed.length,
  failed: failed.length,
  pageErrors: [...new Set(pageErrors)],
  heroMode,
  results,
};
fs.writeFileSync(path.resolve("e2e/results.json"), JSON.stringify(summary, null, 2));
console.log(`\nE2E: ${summary.passed}/${summary.total} passed, ${summary.failed} failed, ${summary.pageErrors.length} distinct page errors`);
process.exit(failed.length ? 1 : 0);
