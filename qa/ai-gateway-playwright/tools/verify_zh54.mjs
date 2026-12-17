import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const BASE = env.AIG_BASE_URL;
const pages = [
  ["虚拟密钥","/ui/api-keys"],
  ["试验场","/ui/playground"],
  ["模型与端点","/ui/models-and-endpoints"],
  ["安全护栏","/ui/guardrails"],
  ["用量","/ui/usage"],
  ["模型排行榜","/ui/model-hub"],
  ["成本优化","/ui/cost-optimization"],
  ["日志","/ui/logs"],
  ["护栏监控","/ui/guardrails-monitor"],
  ["团队","/ui/teams"],
  ["内部用户","/ui/users"],
  ["访问组","/ui/access-groups"],
  ["预算","/ui/budgets"],
  ["设置","/ui/router-settings"],
];
const english = /\b(Select|Search|Add|Save|Cancel|Delete|Loading|Loading\.\.\.|No results|No data|Failed|Failure|Success|Never|Unknown|Model|Team|Budget|Usage|Create|Edit|View|Total|Request|Logs|Provider|Guardrail|Virtual|Key|Settings|Enable|Disable|Active|Expired|Status|Actions|Details|Close|Copy|Download|Upload|Refresh|Reset|Submit|Confirm|Back|Next|Previous|Yes|No|Environment|Env:|Message|Error Code|Tokens|Cost|Spend|Limit|Duration|Expires|Created|Updated)\b/;
const out = { pages: {}, checks: {} };
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport:{width:1720,height:1400}, ignoreHTTPSErrors:true });
await page.addInitScript(() => localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil:"domcontentloaded" });
await page.locator('input[name="username"]').fill(env.AIG_USER);
await page.locator('input[name="password"]').fill(env.AIG_PASS);
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(4500);
for (const [name, path] of pages) {
  await page.goto(`${BASE}${path}`, { waitUntil:"networkidle" }).catch(()=>{});
  await page.waitForTimeout(2500);
  const body = await page.evaluate(()=>document.body.innerText);
  const lines = body.split("\n").map(s=>s.trim()).filter(Boolean);
  const suspicious = lines.filter((l) => english.test(l) && !/^\/(ui|v1)\//.test(l)).slice(0, 12);
  out.pages[name] = { suspicious, sample: lines.slice(0, 6) };
  await page.screenshot({ path: `/tmp/zh54_${name}.png`, fullPage: true }).catch(()=>{});
}
// 日志详情中文检查
await page.goto(`${BASE}/ui/logs`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2500);
const logText = await page.evaluate(()=>document.body.innerText);
out.checks.logTabs = logText.includes("已删除密钥") || logText.includes("已删除团队");
out.checks.logHasFailureEnglish = /Failure|Success/.test(logText);
const row = page.locator("tr").filter({ hasText: /失败|Failure/ }).first();
if (await row.count()) { await row.click().catch(()=>{}); await page.waitForTimeout(2000); const detail = await page.evaluate(()=>document.body.innerText); out.checks.detailSample = detail.slice(0,500); out.checks.detailStatusChinese = /失败/.test(detail) && !/Failure/.test(detail); out.checks.detailEnv = /环境|Env:/.test(detail); out.checks.detailErrorChinese = /未传入 API 密钥|请求失败|消息/.test(detail); }
// 最后活跃列
await page.goto(`${BASE}/ui/api-keys`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2500);
out.checks.lastActiveNever = /从不/.test(await page.evaluate(()=>document.body.innerText));
// 模型访问组空态
await page.goto(`${BASE}/ui/models-and-endpoints?model=deepseek-v4-flash`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2500);
await page.getByRole("button", { name:/编辑设置/ }).first().click().catch(()=>{});
await page.waitForTimeout(1500);
const tagCombo = page.getByPlaceholder(/选择模型访问组|Select model access groups/).first();
if (await tagCombo.count()) { await tagCombo.fill("zzz-no-match"); await page.waitForTimeout(1200); out.checks.accessGroupEmpty = await page.evaluate(()=>document.body.innerText); }
fs.writeFileSync("/tmp/verify_zh54.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out,null,1).slice(0,6000));
await browser.close();
