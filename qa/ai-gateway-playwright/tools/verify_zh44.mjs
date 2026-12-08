import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const BASE = env.AIG_BASE_URL;
const MODEL_ID = "9d079edb-9ba4-4c6a-873b-ac9e081b6cff";
const KEY = "10784a0d95f2fd05ec65eb7c4b82ef75a8cf46dc561eb454b2f2d355c978d788";
const LONG_GUARDRAIL = "qa-长名称-这是一段非常非常长的护栏名称用于验证截断与完整提示-20261208";
const out = {};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport:{width:1720,height:1300}, ignoreHTTPSErrors:true });
const text = () => page.evaluate(()=>document.body.innerText);
const shot = async (n) => page.screenshot({ path: `/tmp/zh44_${n}.png` });
await page.addInitScript(() => localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil:"domcontentloaded" });
await page.locator('input[name="username"]').fill("admin@sinocipher.local");
await page.locator('input[name="password"]').fill("Sinocipher@2026");
await page.locator('button[type="submit"]').first().click();
await page.waitForURL((u)=>!u.toString().includes("/login"), { timeout:40000 });
await page.waitForTimeout(2500);

// 1686 模型编辑中文化
await page.goto(`${BASE}/ui/models-and-endpoints?model=${MODEL_ID}`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
const editBtn = page.getByRole("button", { name:/编辑设置/ }).first();
if (await editBtn.count()) { await editBtn.click(); await page.waitForTimeout(2500); }
const mt = await text();
out.cacheControlChinese = mt.includes("缓存控制注入点");
out.cacheControlEnglishLeak = mt.includes("Cache Control Injection Points");
await shot("model_edit");

// 1681 密钥设置：预估输出 Token 提示中文
await page.goto(`${BASE}/ui/api-keys?key=${KEY}`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
const setTab = page.getByRole("tab", { name:"设置", exact:true }).first();
if (await setTab.count()) { await setTab.click(); await page.waitForTimeout(2500); }
const kt = await text();
out.estimatedTokensChinese = /预估输出\s*Token/.test(kt);
out.estimatedEnglishLeak = /Takes precedence over|Per-model expected output tokens/.test(kt);
const estLabel = page.getByText(/预估输出\s*Token/).first();
if (await estLabel.count()) {
  const helpBtn = page.locator('button[aria-label*="帮助"]').first();
  if (await helpBtn.count()) { await helpBtn.hover(); await page.waitForTimeout(800); const tip = await text(); out.estimatedTooltipChinese = /优先于|限流器为输出/.test(tip); out.estimatedTooltipEnglishLeak = /Takes precedence|reserved for TPM/.test(tip); }
}
await shot("key_settings");

// 1700 虚拟密钥列表预算重置
await page.goto(`${BASE}/ui/api-keys`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
const lt = await text();
out.budgetResetNoReset = lt.includes("不重置");
out.budgetResetUnknownLeak = /预算重置[\s\S]{0,40}未知/.test(lt);

// 1692 护栏列表长名称截断+title；1691 详情请求形态
await page.goto(`${BASE}/ui/guardrails`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
const guardrailTab = page.getByRole("tab", { name:"护栏", exact:true }).first();
if (await guardrailTab.count()) { await guardrailTab.click(); await page.waitForTimeout(2000); }
const gtext = await text();
out.guardrailLongNameListed = gtext.includes("qa-长名称");
const nameEl = page.locator(`[title="${LONG_GUARDRAIL}"]`).first();
out.guardrailNameTitle = await nameEl.count();
if (await nameEl.count()) {
  out.guardrailNameTruncated = await nameEl.evaluate(el => el.scrollWidth > el.clientWidth + 1);
}
// 打开有请求形态的护栏详情（已提交的护栏）
try {
  await page.goto(`${BASE}/ui/guardrails?guardrail=505b33b7-d820-4da4-8774-26f434e02884`, { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(3000);
  const dt = await text();
  out.overviewShowsBothShapes = /调用前[:：]/.test(dt) && /调用后[:：]/.test(dt);
  out.overviewEnglishLeak = /Streaming and non-streaming|Non-streaming only/.test(dt);
  await shot("guardrail_detail");
} catch (e) {
  out.overviewDetailError = String(e).slice(0, 120);
}

// 1694/1695 创建护栏默认启用 + 输入即清错误
await page.goto(`${BASE}/ui/guardrails`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2500);
const gTab = page.getByRole("tab", { name:"护栏", exact:true }).first();
if (await gTab.count()) { await gTab.click(); await page.waitForTimeout(1500); }
const addNew = page.getByRole("button", { name:/添加新护栏/ }).first();
if (await addNew.count()) {
  await addNew.click(); await page.waitForTimeout(800);
  const item = page.getByRole("menuitem", { name:/添加提供商护栏|创建自定义代码护栏/ }).first();
  if (await item.count()) { await item.click(); await page.waitForTimeout(2500); }
}
const formText = await text();
out.createDialogOpen = /创建护栏|更新护栏/.test(formText);
const alwaysOn = page.getByLabel(/始终启用/).first();
if (await alwaysOn.count()) { out.alwaysOnDefault = (await alwaysOn.innerText()).trim(); }
// 空提交产生错误，再输入名称后错误应消失
const submit = page.getByRole("button", { name:/下一步|创建|保存/ }).last();
if (await submit.count()) { await submit.click(); await page.waitForTimeout(1200); }
const nameInput = page.locator('input[placeholder="请输入护栏名称"]').first();
if (await nameInput.count()) {
  const before = await text();
  out.errorBeforeTyping = /请输入护栏名称|护栏名称.*必填/.test(before) || /必填/.test(before);
  await nameInput.fill("qa-1695-test");
  await page.waitForTimeout(1500);
  out.errorClearedAfterTyping = !(await nameInput.evaluate((el) => {
    const describedBy = el.getAttribute("aria-describedby");
    if (!describedBy) return false;
    return describedBy.split(" ").some((id) => {
      const node = document.getElementById(id);
      return node && /请输入护栏名称|必填/.test(node.textContent || "");
    });
  }));
}
await shot("create_guardrail");

// 1699 成本优化提示词缓存中文
await page.goto(`${BASE}/ui/cost-optimization`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
const pcTab = page.getByRole("tab", { name:/提示词缓存/ }).first();
if (await pcTab.count()) { await pcTab.click(); await page.waitForTimeout(2000); }
const cot = await text();
out.promptCachingEnglishLeak = /Prompt Caching Metrics|Usage 页面|Logs 页面/.test(cot);
out.promptCachingChinese = /提示词缓存/.test(cot);
await shot("cost_optimization");

fs.writeFileSync("/tmp/verify_zh44.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
