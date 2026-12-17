import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const B=env.AIG_BASE_URL; const out={};
const browser=await chromium.launch({channel:"chrome",headless:true});
const page=await browser.newPage({viewport:{width:1720,height:1500},ignoreHTTPSErrors:true});
await page.addInitScript(()=>localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${B}/ui/login`,{waitUntil:"domcontentloaded"});
await page.locator('input[name="username"]').fill(env.AIG_USER);
await page.locator('input[name="password"]').fill(env.AIG_PASS);
await page.locator('button[type="submit"]').first().click(); await page.waitForTimeout(4500);
// 日志 drawer 区域
await page.goto(`${B}/ui/logs`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3500);
const row=page.locator("tbody tr").filter({hasText:/演示/}).first(); if(await row.count()){await row.click(); await page.waitForTimeout(2500);}
const body=await page.evaluate(()=>document.body.innerText);
const idx=body.lastIndexOf("标签"); out.logDrawerTags=idx>=0?body.slice(idx,idx+260):"NO_TAG_SECTION";
// 用户列表
await page.goto(`${B}/ui/users`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
out.usersText=(await page.evaluate(()=>document.body.innerText)).slice(0,900);
out.userRows=await page.locator("tbody tr").allInnerTexts();
// 创建密钥按钮
await page.goto(`${B}/ui/api-keys`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
out.apiKeyButtons=(await page.getByRole("button").allInnerTexts()).filter(t=>t.trim()).slice(0,30);
// 护栏页
await page.goto(`${B}/ui/guardrails`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3500);
out.guardrailsText=(await page.evaluate(()=>document.body.innerText)).slice(0,1400);
out.guardrailRows=(await page.locator("tbody tr").allInnerTexts()).slice(0,5);
fs.writeFileSync("/tmp/probe57b.json",JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1).slice(0,7000));
await browser.close();
