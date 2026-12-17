import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const BASE = env.AIG_BASE_URL;
const out = {};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport:{width:1720,height:1400}, ignoreHTTPSErrors:true });
await page.addInitScript(() => localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil:"domcontentloaded" });
await page.locator('input[name="username"]').fill(env.AIG_USER);
await page.locator('input[name="password"]').fill(env.AIG_PASS);
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(4500);

// 日志详情中文
await page.goto(`${BASE}/ui/logs`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
const rows = page.locator("tbody tr");
out.logRows = await rows.count();
const failRow = page.locator("tbody tr").filter({ hasText: /失败|Failure/ }).first();
if (await failRow.count()) { await failRow.click(); await page.waitForTimeout(2500); out.logDetail = (await page.evaluate(()=>document.body.innerText)).slice(0,1200); }
else if (await rows.count()) { await rows.first().click(); await page.waitForTimeout(2000); out.logDetailFirst = (await page.evaluate(()=>document.body.innerText)).slice(0,900); }

// 模型访问组空态
await page.goto(`${BASE}/ui/models-and-endpoints?model=deepseek-v4-flash`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2500);
await page.getByRole("button", { name:/编辑设置/ }).first().click().catch(()=>{});
await page.waitForTimeout(2000);
const combos = await page.locator('input[placeholder]').evaluateAll(els=>els.map(e=>e.getAttribute("placeholder")).filter(Boolean));
out.modelEditPlaceholders = combos.slice(0,25);

// 成本优化提示词缓存开关 toast（切换两次恢复）
await page.goto(`${BASE}/ui/cost-optimization`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
const tabs = await page.locator('[role="tab"]:visible').allInnerTexts().catch(()=>[]);
out.costTabs = tabs;
const promptsTab = page.getByRole("tab", { name:/提示词缓存|Prompt/ }).first();
if (await promptsTab.count()) { await promptsTab.click(); await page.waitForTimeout(2500); }
const toggles = page.getByRole("switch");
out.switchCount = await toggles.count();
if (await toggles.count()) {
  await toggles.first().click(); await page.waitForTimeout(1500);
  out.toastAfter = (await page.evaluate(()=>document.body.innerText)).split("\n").filter(l=>/成功|更新|Successfully|updated/.test(l)).slice(0,5);
  await toggles.first().click(); await page.waitForTimeout(1200);
}
fs.writeFileSync("/tmp/verify_zh54b.json", JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1).slice(0,7000));
await browser.close();
