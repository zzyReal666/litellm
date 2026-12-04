import { chromium } from "playwright-core";
import fs from "node:fs";

const env = Object.fromEntries(
  fs.readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]),
);
const BASE = env.AIG_BASE_URL;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1200 }, ignoreHTTPSErrors: true, acceptDownloads: true });
const out = {};
const text = () => page.evaluate(() => document.body.innerText);

await page.addInitScript(() => localStorage.setItem("litellm_ui_language", "zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil: "domcontentloaded" });
await page.locator('input[name="username"]').fill("admin@sinocipher.local");
await page.locator('input[name="password"]').fill("Sinocipher@2026");
await page.locator('button[type="submit"]').first().click();
await page.waitForURL((u) => !u.toString().includes("/login"), { timeout: 40000 });
await page.waitForTimeout(2500);

// 1. 团队详情-成员：成员数/角色中文
await page.goto(`${BASE}/ui/teams`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(2500);
const teamRow = page.locator("tbody tr").filter({ hasText: "QA验证团队" }).first();
await teamRow.click().catch(() => {});
await page.waitForTimeout(1200);
const teamLink = page.locator('a[href*="team="]').first();
if (await teamLink.count()) { await teamLink.click(); }
else { await page.goto(`${BASE}/ui/teams?team=e3c3c10d-3217-414a-a429-65b94c738b01`, { waitUntil: "networkidle" }); }
await page.waitForTimeout(2800);
const memberTab = page.getByRole("tab", { name: /成员/ }).first();
if (await memberTab.count()) { await memberTab.click(); await page.waitForTimeout(1800); }
const teamText = await text();
out.teamMembersChinese = /位成员|成员（\d+）|成员\(\d+\)/.test(teamText);
out.teamRoleChinese = /管理员|成员/.test(teamText) && !/\bAdmin\b/.test(teamText.split("成员")[1]?.slice(0, 400) ?? "");

// 2/3/6/7. 用户列表 -> 编辑用户
await page.goto(`${BASE}/ui/users`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3000);
out.bulkEditTitle = null;
const row = page.locator("tbody tr").filter({ hasText: "qa-auto@sinocipher.local" }).first();
if (await row.count()) {
  await row.getByRole("button", { name: /打开用户操作菜单/ }).click();
  await page.waitForTimeout(600);
  await page.getByRole("menuitem", { name: "编辑用户", exact: true }).click();
  await page.waitForTimeout(2000);
  const alias = page.getByRole("textbox", { name: /用户别名/ }).first();
  await alias.fill("qa-zh41-alias-" + Date.now());
  const tpm = page.getByRole("spinbutton", { name: /TPM/ }).first();
  await tpm.fill("111111111111");
  await page.waitForTimeout(1200);
  out.aliasMaxLength = await alias.getAttribute("maxlength");
  out.tpmCapped = (await tpm.inputValue()).length;
  out.tpmErrorShown = /请输入 0 到 1000000000 之间的整数/.test(await text());
  const resetBudget = page.getByText("不重置", { exact: true }).first();
  out.resetBudgetOption = await resetBudget.count();
  const saveBtn = page.getByRole("button", { name: /保存更改/ }).first();
  if (await saveBtn.count()) {
    const newAlias = await alias.inputValue();
    await tpm.fill("");
    await page.waitForTimeout(500);
    await saveBtn.click();
    await page.waitForTimeout(3500);
    const detailText = await text();
    out.savedAliasVisibleWithoutReload = detailText.includes(newAlias);
    out.editReturnedToDetail = /用户设置/.test(detailText);
  }
}

// 5. 批量编辑标题
await page.goto(`${BASE}/ui/users`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(2500);
const selectUsers = page.getByRole("button", { name: /选择用户/ }).first();
if (await selectUsers.count()) { await selectUsers.click(); await page.waitForTimeout(1200); }
const checkboxes = page.locator('tbody tr [role="checkbox"]');
if (await checkboxes.count()) { await checkboxes.first().click({ force: true }).catch(() => {}); await page.waitForTimeout(1200); }
const bulkBtn = page.getByRole("button", { name: /批量编辑/ }).first();
if (await bulkBtn.count()) {
  await bulkBtn.click();
  await page.waitForTimeout(1500);
  const t = await text();
  out.bulkEditChinese = /批量编辑 \d+ 个用户/.test(t);
  out.bulkEditHasEnglish = /Bulk Edit \d+ User/.test(t);
  await page.keyboard.press("Escape").catch(() => {});
}

// 4/8/9. 默认用户设置 + 概览展示
await page.goto(`${BASE}/ui/users`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(2500);
const defaultsTab = page.getByRole("tab", { name: /默认用户设置/ }).first();
if (await defaultsTab.count()) { await defaultsTab.click(); await page.waitForTimeout(2000); }
const defaultsText = await text();
out.defaultSettingsHasEnglishModel = /All Proxy Models|No Default Models/.test(defaultsText);
const modelsBtn = page.getByRole("button", { name: /默认模型|Default Model/ }).first();
if (await modelsBtn.count()) {
  await modelsBtn.click();
  await page.waitForTimeout(1200);
  const optionsText = await text();
  out.modelDropdownChinese = /所有代理模型|无默认模型/.test(optionsText);
  await page.keyboard.press("Escape").catch(() => {});
}

// 10. 用量导出文件名
await page.goto(`${BASE}/ui/usage`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3000);
const exportBtn = page.getByRole("button", { name: /导出数据/ }).first();
out.usageExportButton = await exportBtn.count();
if (await exportBtn.count()) {
  await exportBtn.click();
  await page.waitForTimeout(1500);
  const dialogText = await text();
  out.usageExportDialog = dialogText.slice(dialogText.indexOf("导出"), dialogText.indexOf("导出") + 400);
  const dl = page.waitForEvent("download", { timeout: 15000 }).catch(() => null);
  const confirm = page.getByRole("button", { name: /导出|下载/ }).last();
  if (await confirm.count()) await confirm.click();
  const download = await dl;
  out.usageExportFilename = download ? download.suggestedFilename() : null;
  await page.keyboard.press("Escape").catch(() => {});
}

// 11. 成本优化 按天副标题
await page.goto(`${BASE}/ui/cost-optimization`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(3000);
const perDay = page.getByRole("tab", { name: /^按天$/ }).first();
if (await perDay.count()) { await perDay.click(); await page.waitForTimeout(1500); }
const costText = await text();
out.savedByDayChinese = /按天节省/.test(costText);
out.savedEnglish = /Saved /.test(costText);

// 12. 团队设置数值校验
await page.goto(`${BASE}/ui/teams`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(2500);
await page.locator("tbody tr").first().click().catch(() => {});
await page.waitForTimeout(2500);
const settingsTab = page.getByRole("tab", { name: /设置/ }).first();
if (await settingsTab.count()) { await settingsTab.click(); await page.waitForTimeout(1800); }
const teamTpm = page.getByRole("spinbutton", { name: /TPM/ }).first();
if (await teamTpm.count()) {
  await teamTpm.fill("111111111111");
  await page.waitForTimeout(1200);
  out.teamTpmCapped = (await teamTpm.inputValue()).length;
  out.teamTpmErrorShown = /请输入 0 到 1000000000/.test(await text());
}

// 用户概览个人模型/全局角色中文
await page.goto(`${BASE}/ui/users`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(2500);
const qaRow = page.locator("tbody tr").filter({ hasText: "qa-auto@sinocipher.local" }).first();
if (await qaRow.count()) {
  await qaRow.click().catch(() => {});
  await page.waitForTimeout(2500);
  const detailText = await text();
  out.roleChineseInDetail = /代理管理员|内部用户/.test(detailText);
  out.personalModelsChinese = !/all-proxy-models|no-default-models/.test(detailText);
}

fs.writeFileSync("/tmp/verify_zh41.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
