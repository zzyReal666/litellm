import { chromium } from "playwright-core";
import fs from "node:fs";

const env = Object.fromEntries(
  fs.readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]),
);
const BASE = env.AIG_BASE_URL;
const MODEL_ID = "9d079edb-9ba4-4c6a-873b-ac9e081b6cff";
const USER_ID = "1f1532fe-8cfe-4133-88f5-7a3670e80769";
const TEAM_ID = "e3c3c10d-3217-414a-a429-65b94c738b01";
const KEY_TOKEN = "10784a0d95f2fd05ec65eb7c4b82ef75a8cf46dc561eb454b2f2d355c978d788";
const LONG_GUARDRAIL = "qa-长名称-这是一段非常非常长的护栏名称用于验证截断与完整提示-20261207";
const out = {};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1680, height: 1200 }, ignoreHTTPSErrors: true, acceptDownloads: true });
const text = () => page.evaluate(() => document.body.innerText);
const shot = async (name) => { await page.screenshot({ path: `/tmp/zh43_${name}.png` }); };

await page.addInitScript(() => localStorage.setItem("litellm_ui_language", "zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil: "domcontentloaded" });
await page.locator('input[name="username"]').fill("admin@sinocipher.local");
await page.locator('input[name="password"]').fill("Sinocipher@2026");
await page.locator('button[type="submit"]').first().click();
await page.waitForURL((u) => !u.toString().includes("/login"), { timeout: 40000 });
await page.waitForTimeout(2500);

// 1676 定价中文 + 1674 创建人账号 + 1675 更新密钥弹窗
await page.goto(`${BASE}/ui/models-and-endpoints?model=${MODEL_ID}`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3500);
const mt = await text();
out.pricingChinese = /输入：¥/.test(mt) && /输出：¥/.test(mt);
out.pricingEnglishLeak = /\bInput: ¥|\bOutput: ¥/.test(mt);
out.creatorShowsEmail = /admin@sinocipher\.local/.test(mt);
out.creatorNoUuid = !new RegExp(`创建人\\s*${USER_ID}`).test(mt);
await shot("model_detail");
const upd = page.getByRole("button", { name: /更新 API 密钥/ }).first();
if (await upd.count()) {
  await upd.click();
  await page.waitForTimeout(1500);
  const dialog = page.locator('[role="dialog"]');
  out.apiKeyCancelChinese = await dialog.getByRole("button", { name: "取消", exact: true }).count() > 0;
  out.apiKeyCancelEnglish = await dialog.getByRole("button", { name: "Cancel", exact: true }).count() > 0;
  const keyInput = dialog.locator('input[type="password"], input[placeholder]').first();
  const placeholder = (await keyInput.count()) ? await keyInput.getAttribute("placeholder") : null;
  out.apiKeyPlaceholder = placeholder;
  out.apiKeyPlaceholderChinese = placeholder === "请输入新的 API 密钥";
  out.apiKeyHasEnglishPrompt = placeholder === "Enter a new API key";
  await shot("api_key_modal");
  await page.keyboard.press("Escape").catch(() => {});
}

// 1669 密钥设置模型下拉中文
await page.goto(`${BASE}/ui/api-keys?key=${KEY_TOKEN}`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3500);
{
  const editBtn = page.getByRole("button", { name: /编辑设置/ }).first();
  if (await editBtn.count()) { await editBtn.click(); await page.waitForTimeout(2000); }
  const kt = await text();
  out.keySentinelChinesePage = /所有代理模型/.test(kt);
  const combo = page.getByRole("combobox").first();
  if (await combo.count()) {
    await combo.click();
    await page.waitForTimeout(1200);
    const pop = await text();
    out.keyModelOptionChinese = /所有代理模型|所有团队模型|无默认模型/.test(pop);
    out.keyModelOptionEnglishLeak = /All Proxy Models|All Team Models|No Default Models/.test(pop);
    await shot("key_models");
    await page.keyboard.press("Escape").catch(() => {});
  }
  await page.keyboard.press("Escape").catch(() => {});
}

// 1671 状态筛选 + 1673 团队名
await page.goto(`${BASE}/ui/guardrails`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3000);
const submittedTab = page.getByRole("tab", { name: /已提交的护栏/ }).first();
if (await submittedTab.count()) { await submittedTab.click(); await page.waitForTimeout(2500); }
const statusFilter = page.getByRole("combobox", { name: /按状态筛选/ }).first();
out.statusFilterVisible = await statusFilter.count() > 0;
if (await statusFilter.count()) {
  const box = await statusFilter.boundingBox();
  out.statusFilterText = (await statusFilter.innerText()).trim();
  out.statusFilterWidth = box ? Math.round(box.width) : 0;
  await statusFilter.click();
  await page.waitForTimeout(800);
  const opts = await page.getByRole("option").allInnerTexts();
  out.statusOptions = opts;
  out.statusOptionsChinese = opts.includes("所有状态") && opts.includes("待审核");
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(500);
}
const gt = await text();
out.teamNameShown = gt.includes("QA验证团队");
out.teamIdLeak = /团队[:：]\s*e3c3c10d/.test(gt);
out.longGuardrailVisible = gt.includes("qa-长名称");
await shot("guardrails_submitted");

// 1665 团队概览长护栏名 title
await page.goto(`${BASE}/ui/teams?team=${TEAM_ID}`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3500);
out.teamOverviewGuardrailTitle = await page.locator(`[title="${LONG_GUARDRAIL}"]`).count();
await shot("team_overview");

// 1667 删除成员文案一致
const memberTab = page.getByRole("tab", { name: "成员", exact: true }).first();
if (await memberTab.count()) { await memberTab.click(); await page.waitForTimeout(4000); }
const deleteBtn = page.locator('[data-testid="delete-member"]').first();
if (await deleteBtn.count()) {
  await deleteBtn.click();
  await page.waitForTimeout(1500);
  const dialog = page.locator('[role="dialog"]');
  const dt = (await dialog.count()) ? await dialog.innerText() : await text();
  out.deleteDialogHasBothWording = /移除团队成员/.test(dt) && /删除团队成员/.test(dt);
  out.deleteDialogAllDelete = /删除团队成员/.test(dt) && !/移除团队成员/.test(dt);
  out.deleteDialogConfirmDelete = /确定|删除/.test(dt);
  await shot("member_delete");
  await page.keyboard.press("Escape").catch(() => {});
}

// 1656 用户页 + 用户详情 + 用量
await page.goto(`${BASE}/ui/users`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3000);
const ut = await text();
out.userListRoleChinese = /代理管理员|内部查看者|内部用户|组织管理员/.test(ut);
out.userListRawRoleLeak = /proxy_admin_viewer|internal_user_viewer|proxy_admin\b/.test(ut);
await page.goto(`${BASE}/ui/users?user=${USER_ID}`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3000);
const dt2 = await text();
out.userDetailPersonalModelsChinese = /所有代理模型|无默认模型/.test(dt2);
out.userDetailSentinelLeak = /all-proxy-models|no-default-models/.test(dt2);
out.userDetailRoleChinese = /代理管理员|内部用户|内部查看者/.test(dt2) && !/proxy_admin_viewer|internal_user_viewer/.test(dt2);
await shot("user_detail");
await page.goto(`${BASE}/ui/usage`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3000);
const usageText = await text();
out.usageNoRawSentinel = !/all-proxy-models|no-default-models/.test(usageText);

fs.writeFileSync("/tmp/verify_zh43.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
