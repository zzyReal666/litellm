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

// 用户节省
await page.goto(`${B}/ui/users`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
await page.getByText("demo-a@sinocipher.local").first().click().catch(()=>{});
await page.waitForTimeout(2500);
const tabs=await page.getByRole("tab").allInnerTexts();
out.userTabs=tabs;
const sav=page.getByRole("tab",{name:"节省"}).first();
if(await sav.count()){await sav.click(); await page.waitForTimeout(2200);}
const ub=await page.evaluate(()=>document.body.innerText);
out.userSavings={chinese:/该用户通过 API 密钥和 JWT/.test(ub), english:/Savings for this user across API keys/.test(ub), sample:ub.split("\n").filter(l=>/节省|Savings/.test(l)).slice(0,5)};

// 创建密钥高级设置
await page.goto(`${B}/ui/api-keys`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
await page.getByRole("button",{name:/新建密钥/}).first().click(); await page.waitForTimeout(2500);
const opt=page.getByText("可选设置").first(); if(await opt.count()){await opt.click(); await page.waitForTimeout(1200);}
const adv=page.getByText("高级设置").first(); if(await adv.count()){await adv.click(); await page.waitForTimeout(1800);}
const ck=await page.evaluate(()=>document.body.innerText);
out.createKeyAdvanced={soft:ck.includes("软预算"), maxPar:ck.includes("最大并发请求数"), objectPerm:ck.includes("对象权限"), english:/Soft Budget|Max Parallel Requests|Object Permission/.test(ck), sample:ck.split("\n").filter(l=>/软预算|最大并发|对象权限|Soft Budget/.test(l)).slice(0,6)};

// 护栏详情
await page.goto(`${B}/ui/guardrails`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3500);
await page.getByText("演示-自定义代码护栏").first().click(); await page.waitForTimeout(2800);
const gb=await page.evaluate(()=>document.body.innerText);
out.guardrailShape={title:gb.includes("请求方式"), value:/MCP 工具调用前: 流式与非流式/.test(gb), en:gb.includes("Request shape"), sample:gb.split("\n").filter(l=>/请求方式|流式|MCP|Request shape/.test(l)).slice(0,8)};

// 模型详情价格覆盖 + TPM 保存
await page.goto(`${B}/ui/models-and-endpoints?model=9bc396c4-fa3f-4514-9741-afd8d4e8cbf1`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
const db=await page.evaluate(()=>document.body.innerText);
out.modelPricingOverride={chinese:/覆盖以下模型的价格表：输入 Token 价格/.test(db), english:/input_cost_per_token/.test(db)};
await page.getByRole("button",{name:/编辑设置/}).first().click(); await page.waitForTimeout(1800);
await page.locator('input[name="tpm"]').fill("4321"); await page.locator('input[name="rpm"]').fill("99");
await page.getByRole("button",{name:/保存更改/}).click(); await page.waitForTimeout(3500);
const toast=await page.evaluate(()=>document.body.innerText);
out.modelSave={success:/更新成功|保存成功|设置更新成功/.test(toast), alerts:(await page.locator('[role="alert"]').allInnerTexts()).slice(0,4)};
await page.reload({waitUntil:"networkidle"}); await page.waitForTimeout(3000);
const rb=await page.evaluate(()=>document.body.innerText);
const ti=rb.indexOf("TPM（每分钟 Token 数）");
out.modelAfter={tpm:ti>=0?rb.slice(ti,ti+80):"", has4321:rb.includes("4,321")||rb.includes("4321"), has99:/\b99\b/.test(rb.slice(ti,ti+90))};

// 密钥设置护栏/策略 placeholder
await page.goto(`${B}/ui/api-keys`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(2500);
await page.getByText("演示密钥-今日流量").first().click().catch(()=>{}); await page.waitForTimeout(2800);
const editBtn=page.getByRole("button",{name:/编辑/}).first(); if(await editBtn.count()){await editBtn.click(); await page.waitForTimeout(1800);}
out.keyPlaceholders=await page.locator("input[placeholder]").evaluateAll(els=>els.map(e=>e.getAttribute("placeholder")).filter(p=>/护栏|策略|guardrail|polic/i.test(p)));
fs.writeFileSync("/tmp/probe57c.json",JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1).slice(0,6500));
await browser.close();
