import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const BASE = process.env.APP_URL || "http://localhost:3000";
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT_DIR = path.resolve(process.cwd(), "../docs/screenshots");

fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function snap(page, name) {
  await sleep(700);
  const file = path.join(OUT_DIR, name);
  await page.screenshot({ path: file, fullPage: true });
  console.log("Captured:", name);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  defaultViewport: { width: 1440, height: 900 },
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--window-size=1440,900", "--enable-webgl"],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // 1. Landing Page
  await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
  await snap(page, "01-landing.png");

  // 2. Click Get Started Free -> Register
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle2" }),
    page.click('a[href="/register"]'),
  ]);
  await sleep(1200);
  await snap(page, "02-register.png");

  // 3. Register disposable account -> Dashboard
  const email = `docs-${Date.now()}@example.com`;
  const inputs = await page.$$("form input");
  await inputs[0].type("Lingesh Kumar");
  await inputs[1].type("GrowthPilot Studio");
  await inputs[2].type(email);
  await inputs[3].type("SecurePass123!");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle2" }),
    page.click('button[type="submit"]'),
  ]);
  await sleep(1200);

  // Click Load Demo Data
  const buttons = await page.$$("button");
  for (const btn of buttons) {
    const txt = await page.evaluate((el) => el.textContent || "", btn);
    if (txt.includes("Load Demo Data")) {
      await btn.click();
      break;
    }
  }
  await sleep(1500);
  await snap(page, "03-dashboard-pipeline.png");

  // 4. Open 3D Robot Assistant
  await page.click('button[aria-label="Open GrowthPilot AI Robot Assistant"]');
  await sleep(600);
  await snap(page, "04-robot-assistant.png");
  await page.click('button[aria-label="Close assistant"]');

  // 5. Open Lead Detail
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle2" }),
    page.click('a[href^="/leads/"]'),
  ]);
  await sleep(1000);
  await snap(page, "05-lead-detail.png");

  // 6. Outreach / Follow-up Mail
  await page.goto(`${BASE}/outreach`, { waitUntil: "networkidle2" });
  await sleep(900);
  await snap(page, "06-outreach-mail.png");

  // 7. Content Studio — MS Dhoni Viral Kit
  await page.goto(`${BASE}/content`, { waitUntil: "networkidle2" });
  await sleep(800);
  await page.type('input[placeholder*="Lead Scoring"]', "MS Dhoni");
  const cBtns = await page.$$("button");
  for (const btn of cBtns) {
    const txt = await page.evaluate((el) => el.textContent || "", btn);
    if (txt.includes("Generate Viral Kit")) {
      await btn.click();
      break;
    }
  }
  await sleep(1500);
  await snap(page, "07-content-msdhoni.png");

  // 8. Social Planner Calendar
  await page.goto(`${BASE}/planner`, { waitUntil: "networkidle2" });
  await sleep(900);
  await snap(page, "08-planner-calendar.png");

  // 9. Campaigns + Bright Data Scraper
  await page.goto(`${BASE}/campaigns`, { waitUntil: "networkidle2" });
  await sleep(900);
  await page.evaluate(() => {
    const d = document.querySelector("details");
    if (d) d.open = true;
  });
  await snap(page, "09-campaigns-scraper.png");

  // 10. Analytics + Generate Detailed Report
  await page.goto(`${BASE}/analytics`, { waitUntil: "networkidle2" });
  await sleep(1000);
  const aBtns = await page.$$("button");
  for (const btn of aBtns) {
    const txt = await page.evaluate((el) => el.textContent || "", btn);
    if (txt.includes("Generate Detailed Report")) {
      await btn.click();
      break;
    }
  }
  await sleep(1500);
  await snap(page, "10-analytics-report.png");

  // 11. AI Copilot & RAG
  await page.goto(`${BASE}/copilot`, { waitUntil: "networkidle2" });
  await sleep(800);
  await page.type("textarea", "Research our Ideal Customer Profile in the knowledge base");
  const pBtns = await page.$$("button");
  for (const btn of pBtns) {
    const txt = await page.evaluate((el) => el.textContent || "", btn);
    if (txt.trim() === "Ask") {
      await btn.click();
      break;
    }
  }
  await sleep(1500);
  await snap(page, "11-copilot-rag.png");

  // 12. Team & Roles
  await page.goto(`${BASE}/team`, { waitUntil: "networkidle2" });
  await sleep(900);
  await snap(page, "12-team-roles.png");

  console.log("ALL 12 SCREENSHOTS CAPTURED!");
} finally {
  await browser.close();
}
