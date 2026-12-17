import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const B=env.AIG_BASE_URL; const out={};
const browser=await chromium.launch({channel:"chrome",headless:true});
const page=await browser.newPage({viewport:{width:1720,height:1600},ignoreHTTPSErrors:true});
await page.addInitScript(()=>localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${B}/ui/login`,{waitUntil:"domcontentloaded"});
await page.locator('input[name="username"]').fill(env.AIG_USER);
await page.locator('input[name="password"]').fill(env.AIG_PASS);
await page.locator('button[type="submit"]').first().click(); await page.waitForTimeout(4500);

// 日志标签
await page.goto(`${B}/ui/logs`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3500);
const row=page.locator("tbody tr").filter({hasText:/演示/}).first(); if(await row.count()){await row.click(); await page.waitForTimeout(2500);}
const body=await page.evaluate(()=>document.body.innerText);
const ti=body.lastIndexOf("标签");
out.logTags=ti>=0?body.slice(ti,ti+220):"NO_SECTION";

// MCP 护栏详情
await page.goto(`${B}/ui/guardrails?guardrail=8becaba1-9491-45db-9528-3b9e14f9c12d`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
const gb=await page.evaluate(()=>document.body.innerText);
out.guardrailMCP={title:gb.includes("请求方式"), value:gb.includes("MCP 工具调用前: 流式与非流式"), en:gb.includes("Request shape"), sample:gb.split("\n").filter(l=>/请求方式|流式|MCP 工具调用前|模式/.test(l)).slice(0,8)};

// 创建密钥高级设置：用按钮触发折叠
await page.goto(`${B}/ui/api-keys`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
await page.getByRole("button",{name:/新建密钥/}).first().click(); await page.waitForTimeout(2500);
const optionalTrigger=page.getByRole("button",{name:/可选设置/}).first();
if(await optionalTrigger.count()){await optionalTrigger.click(); await page.waitForTimeout(1200);}
const advTrigger=page.getByRole("button",{name:/高级设置/}).first();
if(await advTrigger.count()){await advTrigger.click(); await page.waitForTimeout(1500);}
const ck=await page.evaluate(()=>document.body.innerText);
out.createKeyAdvanced={soft:ck.includes("软预算"), maxPar:ck.includes("最大并发请求数"), objectPerm:ck.includes("对象权限"), english:/Soft Budget|Max Parallel Requests|Object Permission/.test(ck), sample:ck.split("\n").filter(l=>/软预算|最大并发|对象权限|Soft Budget/.test(l)).slice(0,6)};
await page.screenshot({path:"/tmp/zh58_create_key.png",fullPage:true});

// 密钥详情编辑：护栏/策略 placeholder
await page.goto(`${B}/ui/api-keys`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(2500);
await page.getByText("演示密钥-今日流量").first().click(); await page.waitForTimeout(2500);
const btns=await page.getByRole("button").allInnerTexts();
out.keyDetailButtons=btns.filter(t=>t.trim()).slice(0,25);
const editBtn=page.getByRole("button",{name:/^编辑$|编辑密钥|编辑设置/}).first();
if(await editBtn.count()){await editBtn.click(); await page.waitForTimeout(1800);}
out.keyPlaceholders=await page.locator("input[placeholder]").evaluateAll(els=>els.map(e=>e.getAttribute("placeholder")).filter(p=>/护栏|策略|guardrail|polic/i.test(p)));
fs.writeFileSync("/tmp/verify_zh58.json",JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1).slice(0,6000));
await browser.close();
