import { chromium } from "playwright-core";
import fs from "node:fs";

const env = Object.fromEntries(
  fs.readFileSync(".env", "utf8")
    .split("\n")
    .filter((l) => l.includes("="))
    .map((l) => [l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]),
);
const BASE = env.AIG_BASE_URL;
const out = {};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1680, height: 1200 }, ignoreHTTPSErrors: true });
const text = () => page.evaluate(() => document.body.innerText);
const shot = async (name) => {
  await page.screenshot({ path: `/tmp/zh44_${name}.png`, fullPage: false });
};

await page.addInitScript(() => localStorage.setItem("litellm_ui_language", "zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil: "domcontentloaded" });
await page.locator('input[name="username"]').fill(env.AIG_USER);
await page.locator('input[name="password"]').fill(env.AIG_PASS);
await page.locator('button[type="submit"]').first().click();
await page.waitForURL((u) => !u.toString().includes("/login"), { timeout: 40000 });
await page.waitForTimeout(2500);

await page.goto(`${BASE}/ui/guardrails`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3000);
out.listText = await text();
out.rows = await page.evaluate(() =>
  Array.from(document.querySelectorAll("table tbody tr")).map((tr) => ({
    cells: Array.from(tr.querySelectorAll("td")).map((td) => ({
      text: (td.innerText || "").trim().slice(0, 60),
      title: td.querySelector("[title]")?.getAttribute("title") ?? td.getAttribute("title"),
      scrollWidth: td.scrollWidth,
      clientWidth: td.clientWidth,
    })),
  })),
);
out.longNameNodes = await page.evaluate(() =>
  Array.from(document.querySelectorAll("*"))
    .filter((el) => (el.textContent || "").includes("紫玉"))
    .slice(0, 10)
    .map((el) => ({
      tag: el.tagName,
      cls: el.className,
      text: (el.textContent || "").slice(0, 80),
      title: el.getAttribute("title"),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      rect: el.getBoundingClientRect().toJSON(),
    })),
);
await shot("list");

const firstGuardrailLink = page.getByRole("link").filter({ hasText: /1207test|紫玉/ }).first();
out.linkCount = await firstGuardrailLink.count();
if (await firstGuardrailLink.count()) {
  await firstGuardrailLink.click().catch(() => {});
  await page.waitForTimeout(2500);
}
out.afterClickUrl = page.url();
out.detailText = await text();
await shot("detail");

fs.writeFileSync("/tmp/probe_zh44_guardrails.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();