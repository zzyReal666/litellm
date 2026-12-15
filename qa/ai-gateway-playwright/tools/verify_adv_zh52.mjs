import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const BASE = env.AIG_BASE_URL;
const MODEL = "qa-adv-verify-model-20261215";
const out = {};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport:{width:1720,height:1400}, ignoreHTTPSErrors:true });
const text = () => page.evaluate(()=>document.body.innerText);
await page.addInitScript(() => localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil:"domcontentloaded" });
await page.locator('input[name="username"]').fill(env.AIG_USER);
await page.locator('input[name="password"]').fill(env.AIG_PASS);
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(4500);

// 1682 团队卡片中文标题
await page.goto(`${BASE}/ui/models-and-endpoints?model=${MODEL}`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
const modelText = await text();
out.teamCardChinese = /团队/.test(modelText);
out.teamCardEnglish = /\bTeam\b/.test(modelText);
out.teamAliasShown = /QA验证团队/.test(modelText);
await page.screenshot({ path: "/tmp/adv52_1682.png", fullPage: true });

// 1683 价格与超时可见错误（模型编辑）
await page.getByRole("button", { name:/编辑设置/ }).first().click().catch(()=>{});
await page.waitForTimeout(2500);
const inputCost = page.getByLabel(/输入费用/).first();
if (await inputCost.count()) {
  await inputCost.fill("1001");
  await page.waitForTimeout(1000);
  out.priceError = /0 到 1000/.test(await text());
}
const timeout = page.getByLabel(/^超时/).first();
if (await timeout.count()) {
  await timeout.fill("1001");
  await page.waitForTimeout(1000);
  out.timeoutError = /0 到 1000/.test(await text());
}

// 1698 提供商护栏保留 post_mcp_call，自定义代码护栏隐藏
await page.goto(`${BASE}/ui/guardrails`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2500);
await page.locator('button:has-text("添加新护栏")').first().click();
await page.waitForTimeout(1000);
await page.getByRole("menuitem", { name:/添加提供商护栏/ }).first().click();
await page.waitForTimeout(2200);
const modeLabel = page.locator('label', { hasText: "模式" }).first();
const forId = await modeLabel.getAttribute("for").catch(()=>null);
if (forId) { await page.locator(`#${forId}`).click({ force: true }).catch(()=>{}); await page.waitForTimeout(1200); }
out.providerHasPostMcp = /MCP 工具调用后/.test(await text());
await page.keyboard.press("Escape");
await page.screenshot({ path: "/tmp/adv52_1698_provider.png", fullPage: true });
// 自定义代码护栏
await page.goto(`${BASE}/ui/guardrails`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2000);
await page.locator('button:has-text("添加新护栏")').first().click();
await page.waitForTimeout(900);
await page.getByRole("menuitem", { name:/创建自定义代码护栏/ }).first().click();
await page.waitForTimeout(2500);
out.customHasPostMcp = /post_mcp_call|MCP 工具调用后/.test(await text());
await page.screenshot({ path: "/tmp/adv52_1698_custom.png", fullPage: true });

// 1695/1696 回归
await page.goto(`${BASE}/ui/guardrails`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2000);
const tab = page.locator('button:has-text("测试 Playground")').first();
if (await tab.count()) { await tab.click(); await page.waitForTimeout(2500); out.playgroundChinese = /已选 \d+ \/ \d+/.test(await text()); }
await page.goto(`${BASE}/ui/guardrails`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2000);
await page.locator('button:has-text("添加新护栏")').first().click();
await page.waitForTimeout(900);
await page.getByRole("menuitem", { name:/添加提供商护栏/ }).first().click();
await page.waitForTimeout(2200);
const next = page.locator('button:has-text("下一步")').first();
if (await next.count()) { await next.click(); await page.waitForTimeout(1000); }
const name = page.getByLabel(/护栏名称/).first();
if (await name.count()) {
  await name.fill("qa-adv52");
  await page.waitForTimeout(1000);
  out.guardrailErrorCleared = !/请输入护栏名称/.test(await text());
}

// 模型重试设置 101 报错
await page.goto(`${BASE}/ui/models-and-endpoints`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(2000);
const retryTab = page.locator('button:has-text("模型重试设置")').first();
if (await retryTab.count()) {
  await retryTab.click();
  await page.waitForTimeout(2000);
  const spin = page.getByRole("spinbutton").first();
  if (await spin.count()) {
    await spin.fill("101");
    await page.waitForTimeout(800);
    out.retryErrorShown = /0 到 100/.test(await text());
  }
}
fs.writeFileSync("/tmp/adv52_results.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
