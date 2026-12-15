import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const BASE = env.AIG_BASE_URL;
const KEY = "10784a0d95f2fd05ec65eb7c4b82ef75a8cf46dc561eb454b2f2d355c978d788";
const out = {};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport:{width:1720,height:1400}, ignoreHTTPSErrors:true });
await page.addInitScript(() => localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil:"domcontentloaded" });
await page.locator('input[name="username"]').fill("admin@sinocipher.local");
await page.locator('input[name="password"]').fill("Sinocipher@2026");
await page.locator('button[type="submit"]').first().click();
await page.waitForURL((u)=>!u.toString().includes("/login"), { timeout:40000 });
await page.waitForTimeout(2500);
await page.goto(`${BASE}/ui/api-keys?key=${KEY}`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3500);
await page.getByRole("tab", { name:"设置", exact:true }).first().click().catch(()=>{});
await page.waitForTimeout(2000);
await page.getByRole("button", { name:/编辑设置/ }).first().click().catch(()=>{});
await page.waitForTimeout(2500);

// 团队选择清空按钮
const teamTrigger = page.getByRole("combobox").filter({ hasText:/QA验证团队/ }).first();
out.teamSelected = await teamTrigger.count() > 0;
const clearTeam = page.getByTestId("clear-team-selection");
out.teamClearVisible = await clearTeam.count() > 0;
if (await clearTeam.count()) {
  await clearTeam.click();
  await page.waitForTimeout(800);
  out.teamCleared = !/QA验证团队/.test(await page.getByRole("combobox").first().innerText().catch(()=>""));
  out.teamClearStillThere = await page.getByTestId("clear-team-selection").count();
}
// 技能占位中文化
const skillInput = page.locator('input[placeholder*="选择技能"], input[aria-label*="技能"]').first();
out.skillPlaceholder = (await skillInput.count()) ? await skillInput.getAttribute("placeholder") : null;
// 多选 chip 删除按钮（若有已选）与清空按钮
out.chipClearCount = await page.locator('[data-slot="combobox-chip-remove"]').count();
out.comboboxClearCount = await page.locator('[data-slot="combobox-clear"]').count();
fs.writeFileSync("/tmp/verify_1680.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
