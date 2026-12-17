import { chromium } from "playwright-core";
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.split("=")[0].trim(), l.split("=").slice(1).join("=").trim()]));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport:{width:1700,height:1600}, ignoreHTTPSErrors:true });
const reqs=[]; page.on("request",r=>{ if(/\/model\/info|\/model\/update|\/model\//.test(r.url()) && ["PATCH","POST","PUT"].includes(r.method())) reqs.push({m:r.method(),u:r.url(),d:r.postData()}); });
const resps=[]; page.on("response",r=>{ if(/\/model\//.test(r.url()) && ["PATCH","POST","PUT"].includes(r.request().method())) resps.push({s:r.status(),u:r.url()}); });
await page.addInitScript(() => localStorage.setItem("litellm_ui_language","zh-CN"));
await page.goto(`${env.AIG_BASE_URL}/ui/login`, { waitUntil:"domcontentloaded" });
await page.locator('input[name="username"]').fill(env.AIG_USER);
await page.locator('input[name="password"]').fill(env.AIG_PASS);
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(4500);
await page.goto(`${env.AIG_BASE_URL}/ui/models-and-endpoints?model=9bc396c4-fa3f-4514-9741-afd8d4e8cbf1`, { waitUntil:"networkidle" }).catch(()=>{});
await page.waitForTimeout(3000);
await page.getByRole("button",{name:/编辑设置/}).first().click();
await page.waitForTimeout(2000);
const inputs=await page.locator("input").evaluateAll(els=>els.map(e=>({ph:e.placeholder,aria:e.getAttribute("aria-label"),name:e.name,val:e.value})).slice(0,40));
console.log("INPUTS",JSON.stringify(inputs));
// find TPM input by label proximity
const tpmLabel=await page.getByText(/TPM（每分钟 Token 数）/).count();
const tpmInput = page.locator('input').filter({has:undefined});
// use label for attribute? inspect labels
const labels=await page.locator("label").evaluateAll(els=>els.map(e=>({t:e.innerText,for:e.htmlFor})).filter(x=>/TPM|RPM/.test(x.t)));
console.log("LABELS",JSON.stringify(labels));
fs.writeFileSync("/tmp/tpm_inputs.json",JSON.stringify({inputs,labels},null,1));
await browser.close();
