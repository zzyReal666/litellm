import { chromium } from "playwright-core";
import fs from "node:fs";
const BASE = "http://192.168.6.253:8081/zentao";
const IDS = ["1676","1675","1674","1673","1672","1671","1669","1667","1666","1665","1656","1653","1623","1621","1614"];
const browser = await chromium.launch({ channel: "chrome", headless: true, proxy: { server: "socks5://127.0.0.1:1087" } });
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
await page.goto(`${BASE}/user-login.html`, { waitUntil: "domcontentloaded" });
await page.fill("#account", "zhongyuanzhang");
await page.fill("#password", "zzy@7856325A");
await page.click("#submit");
await page.waitForURL(/my\.html/);
await page.goto(`${BASE}/qa.html`, { waitUntil: "networkidle" });
await page.waitForTimeout(2000);
const qa = page.frames()[page.frames().length - 1];
const out = {};
for (const id of IDS) {
  try {
    await qa.goto(`${BASE}/bug-view-${id}.html`, { waitUntil: "networkidle", timeout: 20000 });
    await qa.waitForTimeout(500);
    out[id] = await qa.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll("img")).map((i) => i.getAttribute("src")).filter((s) => s && !s.startsWith("data:")).slice(0, 10);
      const links = Array.from(document.querySelectorAll("a")).map((a) => a.getAttribute("href") || "").filter((h) => /file-|download|\.png|\.jpg|\.jpeg/i.test(h)).slice(0, 10);
      const steps = Array.from(document.querySelectorAll(".detail-content, .article-content, .bug-steps, [class*=steps]")).map((e) => e.innerText.trim()).filter(Boolean).slice(0, 3);
      return { imgs, links, steps, url: location.href };
    });
  } catch (e) { out[id] = { error: String(e).slice(0, 80) }; }
}
fs.writeFileSync("/tmp/bug_shots.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 3000));
await browser.close();
