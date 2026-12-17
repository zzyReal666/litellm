import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const B=env.AIG_BASE_URL; const out={};
const browser=await chromium.launch({channel:"chrome",headless:true});
const page=await browser.newPage({viewport:{width:1720,height:1400},ignoreHTTPSErrors:true});
await page.addInitScript(()=>localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${B}/ui/login`,{waitUntil:"domcontentloaded"});
await page.locator('input[name="username"]').fill(env.AIG_USER);
await page.locator('input[name="password"]').fill(env.AIG_PASS);
await page.locator('button[type="submit"]').first().click(); await page.waitForTimeout(4500);

// 1 日志标签
await page.goto(`${B}/ui/logs`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3500);
const row=page.locator("tbody tr").filter({hasText:/演示密钥-今日流量/}).first();
if(await row.count()){await row.click(); await page.waitForTimeout(2200);}
const logBody=await page.evaluate(()=>document.body.innerText);
out.logTags={hasChineseLabel:logBody.includes("标签"), hasEnglishLabel:/(^|\n)Tags(\n|$)/.test(logBody), hasDemoTag:logBody.includes("演示"), hasNumericIndex:/0:\s*演示/.test(logBody)};
await page.screenshot({path:"/tmp/zh57_log_tags.png",fullPage:true});

// 2 用量端点活动 tooltip
await page.goto(`${B}/ui/usage`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
await page.getByRole("tab",{name:/端点活动/}).first().click(); await page.waitForTimeout(2500);
const bars=page.locator("svg .recharts-rectangle, svg path.recharts-rectangle");
if(await bars.count()){await bars.last().hover({force:true}); await page.waitForTimeout(1200);}
const tip=await page.evaluate(()=>Array.from(document.querySelectorAll('[role="tooltip"], .recharts-tooltip-wrapper')).map(e=>e.innerText).join(" | "));
out.endpointTooltip={text:tip.slice(0,200), chinese:/成功/.test(tip)&&/失败/.test(tip), english:/Successful|Failed/.test(tip)};

// 3 内部用户节省说明
await page.goto(`${B}/ui/users`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
const userRow=page.locator("tbody tr").filter({hasText:/demo-a@sinocipher.local/}).first();
if(await userRow.count()){await userRow.click(); await page.waitForTimeout(2500);
  const savTab=page.getByRole("tab",{name:"节省"}).first();
  if(await savTab.count()){await savTab.click(); await page.waitForTimeout(2200);}
  const ub=await page.evaluate(()=>document.body.innerText);
  out.userSavings={chinese:/该用户通过 API 密钥和 JWT 认证请求产生的节省/.test(ub), english:/Savings for this user across API keys/.test(ub)};
}

// 4 删除团队警告
await page.goto(`${B}/ui/teams`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3500);
const teamRow=page.locator("tbody tr").filter({hasText:/演示团队-DeepSeek/}).first();
if(await teamRow.count()){
  const delBtn=teamRow.getByRole("button").last();
  await delBtn.click({force:true}).catch(()=>{}); await page.waitForTimeout(1200);
  const menu=page.getByRole("menuitem",{name:/删除/}).first();
  if(await menu.count()){await menu.click();} else { await page.getByText(/^删除$/).last().click().catch(()=>{}); }
  await page.waitForTimeout(1800);
  const tb=await page.evaluate(()=>document.body.innerText);
  out.deleteTeamWarning={chinese:/警告：此团队有 \d+ 个关联密钥/.test(tb), english:/Warning: This team has/.test(tb), sample:tb.split("\n").filter(l=>/警告|Warning|删除团队/.test(l)).slice(0,4)};
  await page.keyboard.press("Escape").catch(()=>{});
}

// 5 创建密钥高级设置
await page.goto(`${B}/ui/api-keys`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
await page.getByRole("button",{name:/创建密钥|创建新密钥/}).first().click().catch(()=>{}); await page.waitForTimeout(2500);
await page.getByText(/可选设置/).first().click().catch(()=>{}); await page.waitForTimeout(1200);
await page.getByText(/高级设置/).first().click().catch(()=>{}); await page.waitForTimeout(1500);
const ck=await page.evaluate(()=>document.body.innerText);
out.createKeyAdvanced={chineseSoftBudget:ck.includes("软预算"), englishSoftBudget:ck.includes("Soft Budget"), chineseMaxParallel:ck.includes("最大并发请求数"), englishAdvancedFields:/Max Parallel Requests|Allowed Cache Controls|Object Permission/.test(ck)};
await page.screenshot({path:"/tmp/zh57_create_key_advanced.png",fullPage:true});

// 6 护栏详情请求方式
await page.goto(`${B}/ui/guardrails`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3500);
const gCard=page.locator("tbody tr").filter({hasText:/演示-自定义代码护栏/}).first();
if(await gCard.count()){await gCard.click(); await page.waitForTimeout(2500);}
const gb=await page.evaluate(()=>document.body.innerText);
out.guardrailShape={hasRequestShape:gb.includes("请求方式"), hasValue:/MCP 工具调用前: 流式与非流式/.test(gb), hasEnglishRequestShape:gb.includes("Request shape")};
await page.screenshot({path:"/tmp/zh57_guardrail_shape.png",fullPage:true});

// 7 团队默认设置预算周期
await page.goto(`${B}/ui/teams`,{waitUntil:"networkidle"}).catch(()=>{}); await page.waitForTimeout(3000);
const tab=page.getByRole("tab",{name:/默认团队设置/}).first();
if(await tab.count()){await tab.click(); await page.waitForTimeout(2500);}
const editBtn=page.getByRole("button",{name:/编辑/}).last();
if(await editBtn.count()){await editBtn.click(); await page.waitForTimeout(1800);}
const tds=await page.evaluate(()=>document.body.innerText);
out.teamDefaultBudget={hasNeverResets:tds.includes("不重置"), hasNa:/\bn\/a\b/i.test(tds), sample:tds.split("\n").filter(l=>/预算|重置|n\/a/.test(l)).slice(0,8)};
fs.writeFileSync("/tmp/verify_zh57a.json",JSON.stringify(out,null,1));
console.log(JSON.stringify(out,null,1));
await browser.close();
