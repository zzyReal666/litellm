import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const BASE = env.AIG_BASE_URL;
const MODEL_ID = "9d079edb-9ba4-4c6a-873b-ac9e081b6cff";
const out = {};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport:{width:1720,height:1400}, ignoreHTTPSErrors:true });
const text = () => page.evaluate(()=>document.body.innerText);
await page.addInitScript(() => localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil:"domcontentloaded" });
await page.locator('input[name="username"]').fill("admin@sinocipher.local");
await page.locator('input[name="password"]').fill("Sinocipher@2026");
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(4500);

// 1683：模型编辑价格与超时上限 1000
await page.goto(`${BASE}/ui/models-and-endpoints?model=${MODEL_ID}`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
await page.getByRole("button", { name:/编辑设置/ }).first().click().catch(()=>{});
await page.waitForTimeout(2500);
const inputCost = page.getByLabel(/输入费用/).first();
const timeout = page.getByLabel(/^超时/).first();
out.fieldsFound = { inputCost: await inputCost.count(), timeout: await timeout.count() };
if (await inputCost.count()) {
  await inputCost.fill("1001");
  await page.waitForTimeout(1200);
  out.priceOverLimitError = /0 到 1000/.test(await text());
  out.priceValue = await inputCost.inputValue();
}
if (await timeout.count()) {
  await timeout.fill("1001");
  await page.waitForTimeout(1200);
  out.timeoutOverLimitError = /0 到 1000/.test(await text());
  out.timeoutValue = await timeout.inputValue();
}
await page.screenshot({ path: "/tmp/zh49_model_limits.png", fullPage: true });

// 1690：添加模型，公开模型名称先空保存出错误，填写后错误应消失
await page.goto(`${BASE}/ui/models-and-endpoints`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2500);
const addBtn = page.locator('button:has-text("添加模型")').first();
out.addModelButton = await addBtn.count();
if (await addBtn.count()) {
  await addBtn.click();
  await page.waitForTimeout(3000);
  const dialogText = await text();
  out.addDialogOpen = /提供商|Provider/.test(dialogText);
}
fs.writeFileSync("/tmp/verify_1683_1690.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
