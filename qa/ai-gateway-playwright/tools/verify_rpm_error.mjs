import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const B=env.AIG_BASE_URL; const out={};
const browser=await chromium.launch({channel:"chrome",headless:true});
const page=await browser.newPage({viewport:{width:1700,height:1500},ignoreHTTPSErrors:true});
await page.addInitScript(()=>localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${B}/ui/login`,{waitUntil:"domcontentloaded"});
await page.locator('input[name="username"]').fill(env.AIG_USER);
await page.locator('input[name="password"]').fill(env.AIG_PASS);
await page.locator('button[type="submit"]').first().click(); await page.waitForTimeout(4500);
await page.goto(`${B}/ui/api-keys`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3500);
const row=page.locator("tbody tr").filter({hasText:/演示密钥-RPM-B/}).first();
out.row=await row.count();
if(await row.count()){
  await row.hover(); await page.waitForTimeout(600);
  const btns=await row.getByRole("button").allInnerTexts(); out.rowButtons=btns;
  // 打开行操作菜单（最后一个按钮）
  await row.getByRole("button").last().click().catch(()=>{}); await page.waitForTimeout(1000);
  const menu=await page.getByRole("menuitem").allInnerTexts().catch(()=>[]); out.menu=menu;
  const edit=page.getByRole("menuitem",{name:/编辑/}).first();
  if(await edit.count()){await edit.click(); await page.waitForTimeout(2500);}
  else { await page.getByText(/编辑密钥|编辑/).last().click().catch(()=>{}); await page.waitForTimeout(2500); }
  const inputs=await page.locator("input").evaluateAll(els=>els.map(e=>({name:e.name,ph:e.placeholder,val:e.value})).slice(0,40));
  out.inputs=inputs;
  const rpm=page.locator('input[name="rpm_limit"], input[name="rpm"]').first();
  if(await rpm.count()){await rpm.fill("1000");}
  else {
    const byLabel=page.locator('label:has-text("RPM")').locator("..").locator("input").first();
    if(await byLabel.count()){await byLabel.fill("1000");}
  }
  const save=page.getByRole("button",{name:/保存|更新/}).last();
  out.save=await save.innerText().catch(()=>"");
  await save.click(); await page.waitForTimeout(3500);
  const body=await page.evaluate(()=>document.body.innerText);
  out.toasts=body.split("\n").filter(l=>/超出|上限|已分配|Allocated|greater than|保存/.test(l)).slice(0,10);
  out.hasChineseLimit=/密钥 (RPM|TPM) 上限超出团队限制/.test(body);
  out.hasEnglishLimit=/Allocated (RPM|TPM) limit/.test(body);
  await page.screenshot({path:"/tmp/rpm_error_zh.png",fullPage:true});
}
fs.writeFileSync("/tmp/verify_rpm_error.json",JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1).slice(0,5000));
await browser.close();
