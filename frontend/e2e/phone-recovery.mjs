import assert from "node:assert/strict";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";

const base = process.env.BASE_URL || "http://localhost:3000";
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter((arg) => arg !== "--single-process"),
  headless: true,
});
try {
  const phone = await browser.newPage();
  const errors = [];
  phone.on("pageerror", (err) => errors.push(String(err)));
  await phone.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await phone.goto(base, { waitUntil: "networkidle0", timeout: 45000 });
  await phone.waitForSelector('svg[aria-label*="AI core"]');
  assert.equal(await phone.$(".hero-scene canvas"), null);
  assert.match(await phone.$eval("h1", (h) => h.textContent), /Turn Intelligence/);
  console.log("PASS: 390px homepage uses the lightweight hero");

  await phone.evaluateOnNewDocument(() => {
    if (location.pathname === "/dashboard") localStorage.setItem("growthpilot.session", "{stale-session");
  });
  await phone.goto(base + "/dashboard", { waitUntil: "networkidle0", timeout: 45000 });
  await phone.waitForFunction(() => location.pathname === "/login");
  assert.match(await phone.$eval("h1", (h) => h.textContent), /Sign in/i);
  assert.deepEqual(errors, [], "Phone flow should not throw a client exception");
  console.log("PASS: corrupt session redirects to sign-in without crashing");
} finally {
  await browser.close();
}
