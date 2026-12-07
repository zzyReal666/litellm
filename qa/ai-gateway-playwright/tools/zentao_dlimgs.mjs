import { chromium } from "playwright-core";
import fs from "node:fs";
const BASE = "http://192.168.6.253:8081/zentao";
const shots = JSON.parse(fs.readFileSync("/tmp/bug_shots.json", "utf8"));
fs.mkdirSync("/tmp/bugshots41", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, proxy: { server: "socks5://127.0.0.1:1087" } });
const page = await browser.newPage();
await page.goto(`${BASE}/user-login.html`, { waitUntil: "domcontentloaded" });
await page.fill("#account", "zhongyuanzhang");
await page.fill("#password", "zzy@7856325A");
await page.click("#submit");
await page.waitForURL(/my\.html/);
const saved = [];
for (const [id, info] of Object.entries(shots)) {
  for (const [idx, src] of (info.imgs || []).entries()) {
    const url = src.startsWith("http") ? src : `http://192.168.6.253:8081${src}`;
    try {
      const resp = await page.request.get(url);
      if (!resp.ok()) continue;
      const body = await resp.body();
      const ext = url.split(".").pop()?.slice(0, 4) || "png";
      const file = `/tmp/bugshots41/${id}_${idx}.${ext}`;
      fs.writeFileSync(file, body);
      saved.push(file);
    } catch (e) { /* skip */ }
  }
}
console.log(saved.join("\n"));
await browser.close();
