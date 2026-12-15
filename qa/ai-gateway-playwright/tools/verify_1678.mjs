import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const BASE = env.AIG_BASE_URL;
const KEY = "10784a0d95f2fd05ec65eb7c4b82ef75a8cf46dc561eb454b2f2d355c978d788";
const out = {};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport:{width:1720,height:1400}, ignoreHTTPSErrors:true });
const text = () => page.evaluate(()=>document.body.innerText);
const shot = async (n) => page.screenshot({ path: `/tmp/zh45_${n}.png`, fullPage: true });
await page.addInitScript(() => localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${BASE}/ui/login`, { waitUntil:"domcontentloaded" });
await page.locator('input[name="username"]').fill("admin@sinocipher.local");
await page.locator('input[name="password"]').fill("Sinocipher@2026");
await page.locator('button[type="submit"]').first().click();
await page.waitForURL((u)=>!u.toString().includes("/login"), { timeout:40000 });
await page.waitForTimeout(2500);
await page.goto(`${BASE}/ui/api-keys?key=${KEY}`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3500);
const setTab = page.getByRole("tab", { name:"设置", exact:true }).first();
if (await setTab.count()) { await setTab.click(); await page.waitForTimeout(2500); }
const editBtn = page.getByRole("button", { name:/编辑设置/ }).first();
if (await editBtn.count()) { await editBtn.click(); await page.waitForTimeout(2000); }

// TPM/RPM 速率限制类型
const combos = page.getByRole("combobox");
const comboCount = await combos.count();
out.comboCount = comboCount;
const labels = await page.getByRole("combobox").evaluateAll(els => els.map(e => (e.getAttribute("aria-label") || e.getAttribute("id") || "").slice(0,60)));
out.comboLabels = labels.slice(0,12);
// 依次点开含"速率限制类型"的 combobox
let setTypes = 0;
for (let i = 0; i < comboCount; i++) {
  const c = combos.nth(i);
  const nearby = await c.evaluate((el) => {
    let n = el;
    for (let d = 0; d < 4 && n; d++) { n = n.parentElement; if (n && /速率限制类型/.test(n.innerText || "")) return n.innerText.slice(0,80); }
    return "";
  });
  if (/速率限制类型/.test(nearby)) {
    await c.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(700);
    const opts = page.getByRole("option");
    const names = await opts.allInnerTexts().catch(()=>[]);
    out[`typeOptions${setTypes}`] = names.slice(0, 6);
    const target = opts.filter({ hasText: /尽力而为|保证吞吐|尽力/ }).first();
    if (await target.count()) { await target.click().catch(()=>{}); setTypes++; }
    await page.waitForTimeout(400);
  }
}
out.setTypeCount = setTypes;

// 模型 TPM / RPM 限制 JSON 输入
const setJson = async (labelRe, json) => {
  const field = page.getByLabel(labelRe).first();
  if (await field.count()) { await field.fill(json); return true; }
  const ta = page.locator('textarea').filter({ has: page.locator('xpath=..') });
  return false;
};
out.modelTpmInput = await setJson(/模型 TPM 限制/, '{"gpt-4": 123}');
out.modelRpmInput = await setJson(/模型 RPM 限制/, '{"gpt-4": 45}');
await shot("key_settings_edit");

const saveBtn = page.getByRole("button", { name:/保存更改|保存/ }).last();
if (await saveBtn.count()) { await saveBtn.click({ timeout: 8000 }).catch(()=>{}); await page.waitForTimeout(3500); }
const afterSave = await text();
out.saveSuccess = /更新成功|保存成功|已更新/.test(afterSave);
out.saveErrors = (afterSave.match(/[^\n]*(失败|错误)[^\n]*/g) || []).slice(0, 3);
await shot("key_settings_saved");

// 重新进入设置，检查回显
await page.reload({ waitUntil: "networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
const setTab2 = page.getByRole("tab", { name:"设置", exact:true }).first();
if (await setTab2.count()) { await setTab2.click(); await page.waitForTimeout(2000); }
const editBtn2 = page.getByRole("button", { name:/编辑设置/ }).first();
if (await editBtn2.count()) { await editBtn2.click(); await page.waitForTimeout(2500); }
const t2 = await text();
const tpmArea2 = page.getByLabel(/模型 TPM 限制/).first();
const rpmArea2 = page.getByLabel(/模型 RPM 限制/).first();
const tpmValue = (await tpmArea2.count()) ? await tpmArea2.inputValue() : "";
const rpmValue = (await rpmArea2.count()) ? await rpmArea2.inputValue() : "";
out.echoModelTpm = tpmValue.replace(/\s/g, "") === '{"gpt-4":123}';
out.echoModelRpm = rpmValue.replace(/\s/g, "") === '{"gpt-4":45}';
out.echoModelTpmValue = tpmValue;
out.echoModelRpmValue = rpmValue;
const typeComboTexts = await page.getByRole("combobox").evaluateAll(els => els.map(e => (e.innerText || "").trim()).filter(Boolean));
out.echoTypeComboTexts = typeComboTexts.slice(0, 10);
out.echoTypeSet = typeComboTexts.some(t => /尽力而为|保证吞吐|尽力|吞吐/.test(t));
await shot("key_settings_reopen");
fs.writeFileSync("/tmp/verify_1678.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
