// Accessibility checks: axe-core (WCAG 2.x A/AA tags), keyboard-only navigation, focus management,
// focus visibility, and a pixel-level check that the reduced-motion hero stops animating.
// Requires the API on :8000 and `next start` on :3000.
import fs from "node:fs";
import path from "node:path";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const API = process.env.API_URL ?? "http://localhost:8000";
const DESKTOP = { width: 1366, height: 900 };
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const AXE_PATH = path.resolve("node_modules/axe-core/axe.min.js");
const results = [];
const stamp = Date.now().toString(36);

function record(name, ok, detail = "") {
  results.push({ name, status: ok ? "pass" : "fail", detail });
  console.log(ok ? "PASS" : "FAIL", name, detail ? `- ${detail}` : "");
}

async function runAxe(page) {
  await page.addScriptTag({ path: AXE_PATH });
  return page.evaluate(async (tags) => {
    const result = await window.axe.run(document, { runOnly: { type: "tag", values: tags } });
    return result.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length,
      targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    }));
  }, WCAG_TAGS);
}

async function newPage(browser, viewport = DESKTOP) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport(viewport);
  return page;
}

// Creates a user through the API and stores the session in the browser, without using the UI.
async function signedInPage(browser) {
  const email = `a11y-${stamp}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  const password = "correct-horse-a11y";
  const reg = await fetch(`${API}/api/v1/auth/register`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, name: "A11y Tester", organization_name: "A11y Co" }),
  }).then((r) => r.json());
  const orgs = await fetch(`${API}/api/v1/organizations`, { headers: { Authorization: `Bearer ${reg.access_token}` } }).then((r) => r.json());
  const page = await newPage(browser);
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.evaluate((session) => localStorage.setItem("growthpilot.session", JSON.stringify(session)), {
    token: reg.access_token, orgId: orgs[0].id, email, name: "A11y Tester",
  });
  await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle0" });
  return page;
}

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter((arg) => arg !== "--single-process"),
  headless: true,
  defaultViewport: DESKTOP,
});

// 1. axe on the landing page, light and dark
for (const scheme of ["light", "dark"]) {
  const page = await newPage(browser);
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await page.waitForSelector("svg.engine, .hero-scene canvas", { timeout: 20000 });
  const violations = await runAxe(page);
  record(`axe WCAG 2.2 AA: landing page (${scheme})`, violations.length === 0,
    violations.length ? JSON.stringify(violations) : "0 violations");
  fs.writeFileSync(path.resolve(`e2e/a11y-landing-${scheme}.json`), JSON.stringify(violations, null, 2));
  await page.close();
}

// 2. keyboard-only: tab order reaches the main links, each focused element shows a visible focus indicator
{
  const page = await newPage(browser);
  await page.goto(BASE, { waitUntil: "networkidle0" });
  const order = [];
  let visibleFocus = true;
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press("Tab");
    const atEnd = await page.evaluate(() => document.activeElement === document.body);
    if (atEnd) break; // focus left the page: stop, so body is not counted as a focus target
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      const style = getComputedStyle(el);
      const hasRing = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
      return { text: (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 40), hasRing };
    });
    order.push(info.text);
    if (!info.hasRing) visibleFocus = false;
  }
  const expected = ["Features", "Try the demo", "Sign in", "Get Started Free"];
  const inOrder = expected.every((label) => order.some((item) => item.startsWith(label)));
  record("keyboard: landing navigation reachable with Tab", inOrder, order.join(" | "));
  record("keyboard: focused elements show a visible focus ring", visibleFocus);
  await page.close();
}

// 3. keyboard-only: the guided tour takes focus when started and returns it when exited
{
  const page = await signedInPage(browser);
  // Focus the launcher with the keyboard, then start with Enter.
  const launcherIndex = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll("button")];
    return buttons.findIndex((b) => b.textContent.trim() === "Guided tour");
  });
  await page.evaluate((index) => {
    [...document.querySelectorAll("button")][index].focus();
  }, launcherIndex);
  await page.keyboard.press("Enter");
  await page.waitForSelector('aside[aria-label="Guided tour"]', { timeout: 10000 });
  const focusedInTour = await page.evaluate(() => {
    const active = document.activeElement;
    return Boolean(active && active.closest('aside[aria-label="Guided tour"]'));
  });
  record("tour: starting moves keyboard focus into the tour panel", focusedInTour);

  // Exit with keyboard and check focus returns to the launcher.
  await page.evaluate(() => {
    const exit = [...document.querySelectorAll("aside button")].find((b) => b.textContent.trim() === "Exit tour");
    exit.focus();
  });
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.querySelector('aside[aria-label="Guided tour"]'), { timeout: 5000 });
  const returned = await page.evaluate(() => document.activeElement?.textContent.trim() === "Guided tour");
  record("tour: exiting returns focus to the Guided tour button", returned);
  await page.close();
}

// 4. axe on the tour while it is open
{
  const page = await signedInPage(browser);
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Guided tour").click());
  await page.waitForSelector('aside[aria-label="Guided tour"]', { timeout: 10000 });
  const violations = await runAxe(page);
  record("axe WCAG 2.2 AA: guided tour open on dashboard", violations.length === 0,
    violations.length ? JSON.stringify(violations) : "0 violations");
  fs.writeFileSync(path.resolve("e2e/a11y-tour.json"), JSON.stringify(violations, null, 2));
  await page.close();
}

// 5. the live region announces only the caption, not the whole panel
{
  const page = await signedInPage(browser);
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Guided tour").click());
  await page.waitForSelector('aside[aria-label="Guided tour"]', { timeout: 10000 });
  const liveText = await page.evaluate(() => [...document.querySelectorAll("[aria-live]")].map((el) => el.textContent.trim().slice(0, 60)));
  const onlyCaption = liveText.length === 1 && liveText[0].startsWith("Leads move through seven stages");
  record("tour: live region announces only the step caption", onlyCaption, JSON.stringify(liveText));
  await page.close();
}

// 6. reduced motion: the hero stops animating (pixels stop changing); full motion keeps changing
async function heroFrames(page) {
  const box = await page.$eval(".hero-scene", (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  const first = await page.screenshot({ clip: box });
  await new Promise((r) => setTimeout(r, 1500));
  const second = await page.screenshot({ clip: box });
  return Buffer.from(first).equals(Buffer.from(second));
}
{
  const reduced = await newPage(browser);
  await reduced.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await reduced.goto(BASE, { waitUntil: "networkidle0" });
  await reduced.waitForSelector(".hero-scene canvas", { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 1500));
  const stillReduced = await heroFrames(reduced);
  record("reduced motion: hero pixels stop changing over 1.5 s", stillReduced);
  await reduced.close();

  const full = await newPage(browser);
  await full.goto(BASE, { waitUntil: "networkidle0" });
  await full.waitForSelector(".hero-scene canvas", { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 800));
  const stillFull = await heroFrames(full);
  record("control: full motion hero pixels DO change over 1.5 s (test is sensitive)", !stillFull);
  await full.close();
}

await browser.close();
const failed = results.filter((r) => r.status === "fail");
fs.writeFileSync(path.resolve("e2e/a11y-results.json"), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
console.log(`\nA11Y: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
