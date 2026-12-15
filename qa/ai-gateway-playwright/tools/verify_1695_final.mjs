import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const BASE = env.AIG_BASE_URL;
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
await page.goto(`${BASE}/ui/guardrails`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
await page.locator('button:has-text("添加新护栏")').first().click();
await page.waitForTimeout(1200);
const menuItem = page.getByRole("menuitem", { name:/添加提供商护栏/ }).first();
out.menuItem = await menuItem.count();
if (await menuItem.count()) {
  await menuItem.click();
  await page.waitForTimeout(2500);
}
out.dialogText = /创建护栏|更新护栏/.test(await text());
const nextBtn = page.locator('button:has-text("下一步"), button:has-text("Next")').first();
out.nextFound = await nextBtn.count();
if (await nextBtn.count()) {
  await nextBtn.click();
  await page.waitForTimeout(1200);
  out.errorBeforeType = /请输入护栏名称|Please enter a guardrail name/.test(await text());
  const name = page.getByLabel(/护栏名称/).first();
  out.nameFound = await name.count();
  if (await name.count()) {
    await name.fill("qa-1695-live");
    await page.waitForTimeout(1500);
    out.errorAfterTypeNoBlur = /请输入护栏名称|Please enter a guardrail name/.test(await text());
    await page.screenshot({ path: "/tmp/zh50_1695.png", fullPage: true });
  }
}
fs.writeFileSync("/tmp/verify_1695_final.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
