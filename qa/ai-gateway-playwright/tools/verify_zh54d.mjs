import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const BASE = env.AIG_BASE_URL;
const MODEL_ID = "9bc396c4-fa3f-4514-9741-afd8d4e8cbf1";
const out = {};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport:{width:1720,height:1400}, ignoreHTTPSErrors:true });
await page.addInitScript(() => localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil:"domcontentloaded" });
await page.locator('input[name="username"]').fill(env.AIG_USER);
await page.locator('input[name="password"]').fill(env.AIG_PASS);
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(4500);
// 日志详情
await page.goto(`${BASE}/ui/logs`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(4000);
const failRow = page.locator("tbody tr").filter({ hasText:/失败/ }).first();
await failRow.click();
await page.waitForTimeout(3000);
const full = await page.evaluate(()=>document.body.innerText);
out.drawerOpen = /请求详情|请求失败|消息：/.test(full);
out.env = /环境：/.test(full);
out.failure = /请求失败/.test(full);
out.messageLabel = /消息：/.test(full);
out.localizedError = /未传入 API 密钥|模型不存在|无法找到模型|不存在的模型|请求失败/.test(full);
out.englishLeft = (full.split("\n").filter(l=>/\b(Failure|Success|Env:|Message:|Error Code:|hours? ago|minutes? ago|No api key passed in)\b/.test(l))).slice(0,10);
out.tail = full.slice(-1500);
await page.screenshot({ path:"/tmp/zh54_log_drawer.png", fullPage:true });
// 模型访问组空态
await page.goto(`${BASE}/ui/models-and-endpoints?model=${MODEL_ID}`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2500);
await page.getByRole("button", { name:/编辑设置/ }).first().click().catch(()=>{});
await page.waitForTimeout(2000);
const groupInput = page.getByPlaceholder("选择现有访问组或输入新组名").first();
if (await groupInput.count()) {
  await groupInput.fill("zzz-no-match"); await page.waitForTimeout(1200);
  out.accessEmpty = await page.evaluate(()=>document.body.innerText.split("\n").filter(l=>/匹配|No matching/.test(l)).slice(0,3));
}
fs.writeFileSync("/tmp/verify_zh54d.json", JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1).slice(0,5000));
await browser.close();
