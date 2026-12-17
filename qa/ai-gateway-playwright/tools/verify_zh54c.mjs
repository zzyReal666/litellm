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

// 日志：成功/失败行 + 详情
await page.goto(`${BASE}/ui/logs`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(4000);
const rows = page.locator("tbody tr");
out.rowCount = await rows.count();
const body = await page.evaluate(()=>document.body.innerText);
out.tableHasChineseHeaders = /状态/.test(body) && /费用/.test(body);
const failRow = page.locator("tbody tr").filter({ hasText: /失败/ }).first();
out.failRow = await failRow.count();
if (await failRow.count()) {
  await failRow.click(); await page.waitForTimeout(2500);
  const d = await page.evaluate(()=>document.body.innerText);
  out.detail = d.slice(0,900);
  out.detailStatusChinese = /失败/.test(d);
  out.detailEnvChinese = /环境：\s*默认|环境：/.test(d);
  out.detailTimeChinese = /2026年\d+月\d+日/.test(d);
  out.detailRelativeChinese = /(分钟前|小时前|刚刚|天前)/.test(d);
  out.detailErrorChinese = /未传入 API 密钥|模型不存在|请求失败|消息：/.test(d);
  await page.screenshot({ path:"/tmp/zh54_log_detail.png", fullPage:true });
}
// 模型编辑：模型访问组空态
await page.goto(`${BASE}/ui/models-and-endpoints?model=${MODEL_ID}`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
await page.getByRole("button", { name:/编辑设置/ }).first().click().catch(()=>{});
await page.waitForTimeout(2000);
const combos = await page.locator('input[placeholder]').evaluateAll(els=>els.map(e=>e.getAttribute("placeholder")).filter(Boolean));
out.modelEditPlaceholders = combos.slice(0,30);
const tag = page.getByPlaceholder(/模型访问组/).first();
if (await tag.count()) { await tag.fill("zzz-no-match"); await page.waitForTimeout(1200); out.accessGroupEmptyText = (await page.evaluate(()=>document.body.innerText)).split("\n").filter(l=>/匹配|No matching/.test(l)).slice(0,3); }
fs.writeFileSync("/tmp/verify_zh54c.json", JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1).slice(0,7000));
await browser.close();
