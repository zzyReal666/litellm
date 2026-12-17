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

// 用户详情直达
await page.goto(`${B}/ui/users?user=37750ad2-ff06-4a9b-92da-8f218b10e454`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
out.userTabs=await page.getByRole("tab").allInnerTexts();
const sav=page.getByRole("tab",{name:/节省/}).first();
if(await sav.count()){await sav.click(); await page.waitForTimeout(2200);}
const ub=await page.evaluate(()=>document.body.innerText);
out.userSavings={chinese:/该用户通过 API/.test(ub), english:/Savings for this user across API/.test(ub), sample:ub.split("\n").filter(l=>/节省|Savings|该用户/.test(l)).slice(0,5)};

// 护栏详情直达
await page.goto(`${B}/ui/guardrails?guardrail=921f2c11-9126-4a7e-8410-7d773c1d8b72`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3200);
const gb=await page.evaluate(()=>document.body.innerText);
out.guardrailShape={title:gb.includes("请求方式"), value:/MCP 工具调用前: 流式与非流式/.test(gb), en:gb.includes("Request shape"), sample:gb.split("\n").filter(l=>/请求方式|流式|MCP|模式/.test(l)).slice(0,8)};

// 创建密钥模态
await page.goto(`${B}/ui/api-keys`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
await page.getByRole("button",{name:/新建密钥/}).first().click(); await page.waitForTimeout(2600);
const mb=await page.evaluate(()=>document.body.innerText);
out.createKeyModal={opened:/创建密钥|新建密钥/.test(mb), optional:/可选设置/.test(mb), advanced:/高级设置/.test(mb), sample:mb.split("\n").filter(l=>/可选设置|高级设置|密钥名称/.test(l)).slice(0,6)};
if(out.createKeyModal.optional){await page.getByText("可选设置").first().click(); await page.waitForTimeout(1000);}
if(out.createKeyModal.advanced){const a=page.getByText("高级设置").first(); if(await a.count()){await a.click(); await page.waitForTimeout(1500);}}
const ck=await page.evaluate(()=>document.body.innerText);
out.createKeyAdvanced={soft:ck.includes("软预算"), englishSoft:ck.includes("Soft Budget"), maxPar:ck.includes("最大并发请求数"), englishMax:/Max Parallel Requests/.test(ck), sample:ck.split("\n").filter(l=>/软预算|最大并发|Soft Budget/.test(l)).slice(0,6)};
await page.screenshot({path:"/tmp/zh57_create_key_modal.png",fullPage:true});

// 密钥详情/编辑：点击密钥名称
await page.goto(`${B}/ui/api-keys`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(2500);
await page.getByText("演示密钥-今日流量").first().click(); await page.waitForTimeout(2600);
const kb=await page.evaluate(()=>document.body.innerText);
out.keyDetail={opened:/密钥详情|密钥信息|编辑/.test(kb), sample:kb.split("\n").filter(l=>/密钥|编辑/.test(l)).slice(0,8)};
out.keyPlaceholders=await page.locator("input[placeholder]").evaluateAll(els=>els.map(e=>e.getAttribute("placeholder")).filter(Boolean));
// 点击编辑
const ebtn=page.getByRole("button",{name:/^编辑$/}).first();
if(await ebtn.count()){await ebtn.click(); await page.waitForTimeout(1500);}
out.keyPlaceholdersAfterEdit=await page.locator("input[placeholder]").evaluateAll(els=>els.map(e=>e.getAttribute("placeholder")).filter(p=>/护栏|策略|guardrail|polic/i.test(p)));
fs.writeFileSync("/tmp/probe57d.json",JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1).slice(0,6500));
await browser.close();
