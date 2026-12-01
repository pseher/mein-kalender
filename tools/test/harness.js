// Gemeinsames Test-Setup für PlanFlink (Playwright, alles gemockt: Supabase, Google, Worker/KI, Ortssuche)
// Aufruf eines Testskripts: node <skript.js> <repo> <ausgabeordner>   – Repo vorher bauen: bash src/build-app.sh <repo>
const { chromium, devices } = require("playwright"); const fs = require("fs"), path = require("path");
const ROOT = process.argv[2], OUT = (process.argv[3] || "/tmp/planflink-test").replace(/\/?$/, "/"); fs.mkdirSync(OUT, { recursive: true });
const H = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*", "Content-Type": "application/json" };
async function setup(o = {}) {
  let fake = fs.readFileSync(path.join(__dirname, "fake-supabase.js"), "utf8"); if (o.fresh) fake = fake.replace(/window\.__sbdb = \{ docs: \[.*?\], outbox: \[\] \};/, "window.__sbdb = { docs: [], outbox: [] };");
  if (o.seed) fake += o.seed;
  const b = await chromium.launch(); const ctx = await b.newContext(o.desk ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: "block" } : { ...devices["Pixel 7"], locale: "de-DE", timezoneId: "Europe/Berlin", deviceScaleFactor: 1, serviceWorkers: "block" });
  await ctx.route(/^https:\/\/app\.test\/(.*)$/, r => { let f = new URL(r.request().url()).pathname; if (f.endsWith("/")) f += "index.html"; if (f === "/app/supabase.js") return r.fulfill({ contentType: "application/javascript", body: fake }); const fp = path.join(ROOT, f); if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: "" }); r.fulfill({ contentType: f.endsWith(".html") ? "text/html" : f.endsWith(".js") ? "application/javascript" : f.endsWith(".svg") ? "image/svg+xml" : f.endsWith(".png") ? "image/png" : f.endsWith(".jpg") ? "image/jpeg" : f.endsWith(".woff2") ? "font/woff2" : f.endsWith(".css") ? "text/css" : "application/octet-stream", body: fs.readFileSync(fp) }); });
  await ctx.route(/photon\.komoot\.io/, r => r.fulfill({ headers: H, body: JSON.stringify({ features: [] }) }));
  await ctx.route(/googleapis\.com\/calendar\/v3\/(.*)/, r => { const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname.endsWith("/calendarList")) return r.fulfill({ headers: H, body: JSON.stringify({ items: [{ id: "me@gmail.com", summary: "me@gmail.com", primary: true, accessRole: "owner" }] }) });
    if (m !== "GET") { (o.glog||[]).push(m + " " + u.pathname + " " + (r.request().postData()||"").slice(0,200)); } if (m !== "GET") { const id = "gnew" + Date.now(); if (o.gitems && o.gstate) { const b = JSON.parse(r.request().postData() || "{}"); const pid = u.pathname.split("/events/")[1];
      if (m === "POST") o.gitems.push({ id, status: "confirmed", ...b }); else if (pid && m === "DELETE") { const i = o.gitems.findIndex(x => x.id === decodeURIComponent(pid)); if (i >= 0) o.gitems.splice(i, 1); } else if (pid) { const x = o.gitems.find(x => x.id === decodeURIComponent(pid)); if (x) Object.assign(x, b); return r.fulfill({ headers: H, body: JSON.stringify(x || { id: pid }) }); } }
      return r.fulfill({ headers: H, body: JSON.stringify({ id, ...JSON.parse(r.request().postData() || "{}") }) }); }
    if (o.gitems) { const et = u.searchParams.getAll("eventTypes").map(x => x.toLowerCase()); (o.gget||[]).push(u.search); const its = et.length ? o.gitems.filter(x => et.includes((x.eventType||"default").toLowerCase())) : o.gitems.filter(x => !x.eventType || x.eventType === "default"); return r.fulfill({ headers: H, body: JSON.stringify({ summary: "me@gmail.com", items: its }) }); } r.fulfill({ headers: H, body: JSON.stringify({ summary: "me@gmail.com", items: [{ id: "gz", status: "confirmed", summary: "Zahnarzt", start: { dateTime: "2026-11-17T09:00:00+01:00" }, end: { dateTime: "2026-11-17T10:00:00+01:00" } }] }) }); });
  const S = { ai: null, aiLog: [], bill: null, files: new Map(), page: null, filesMode: "on" };
  await ctx.route(/workers\.dev\//, async r => { const req = r.request(), u = new URL(req.url()), m = req.method(); if (m === "OPTIONS") return r.fulfill({ headers: H, body: "" });
    const p = u.pathname;
    if (p.startsWith("/ai")) { const body = JSON.parse(req.postData() || "{}"); S.aiLog.push(body); const res = S.ai ? await S.ai(body) : { value: { reply: "", actions: [] }, text: "" };
      if (res && res.__status) return r.fulfill({ status: res.__status, headers: H, body: typeof res.body === "string" ? res.body : JSON.stringify(res.body || {}) });
      if (res && res.__delay) await new Promise(x => setTimeout(x, res.__delay));
      return r.fulfill({ headers: H, body: JSON.stringify(res.__delay ? res.res : res) }); }
    if (p.startsWith("/files")) { const id = p.split("/")[2];
      if (S.filesMode === "off") return r.fulfill({ status: 501, headers: H, body: JSON.stringify({ code: "no_storage" }) });
      if (!id) return r.fulfill({ headers: H, body: JSON.stringify({ used: [...S.files.values()].reduce((s, v) => s + v.b.length, 0), n: S.files.size, limit: 1e8 }) });
      if (m === "PUT") { S.files.set(id, { b: req.postDataBuffer(), t: req.headers()["content-type"] }); return r.fulfill({ headers: H, body: JSON.stringify({ ok: true }) }); }
      if (m === "GET") { const v = S.files.get(id); return v ? r.fulfill({ headers: { ...H, "Content-Type": v.t }, body: v.b }) : r.fulfill({ status: 404, headers: H, body: "{}" }); }
      if (m === "DELETE") { S.files.delete(id); return r.fulfill({ headers: H, body: '{"ok":true}' }); } }
    if (p.startsWith("/billing")) { const op = p.slice(9); const res = S.bill ? await S.bill(op, JSON.parse(req.postData() || "{}")) : { __status: 500 };
      if (res && res.__status) return r.fulfill({ status: res.__status, headers: H, body: res.body ? JSON.stringify(res.body) : "Internal Error" });
      return r.fulfill({ headers: H, body: JSON.stringify(res) }); }
    if (p.startsWith("/page")) { const res = S.page ? await S.page(JSON.parse(req.postData() || "{}")) : { ok: false }; return r.fulfill({ headers: H, body: JSON.stringify(res) }); }
    return r.fulfill({ status: 404, headers: H, body: "{}" }); });
  if (o.sr) await ctx.addInitScript(o.sr);
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("dialog", d => d.accept());
  await p.goto("https://app.test/app/"); await p.evaluate((FRESH) => { sessionStorage.setItem("fake-session", JSON.stringify({ access_token: "tok", provider_token: "at", provider_refresh_token: "rt", user: { id: "9999", email: "me@gmail.com", user_metadata: { full_name: "Max" } } })); if (!FRESH) { localStorage.setItem("ft-gcal-asked", "1"); localStorage.setItem("ft-gcal-sel", JSON.stringify(["primary"])); localStorage.setItem("ft-gshow", "1"); } }, !!o.fresh);
  await p.reload(); await p.waitForTimeout(o.wait || 3000);
  const shot = async n => { await p.screenshot({ path: OUT + n + ".png" }); return OUT + n + ".png"; };
  const txt = async sel => p.evaluate(s => (document.querySelector(s)?.innerText || "").replace(/\s+/g, " ").trim(), sel);
  const ovf = async () => p.evaluate(() => { const w = document.documentElement.clientWidth; const bad = [...document.querySelectorAll("#sheet *")].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > w + 1 && getComputedStyle(e).position !== "fixed"; }).slice(0, 5).map(e => e.tagName + "." + e.className + ":" + Math.round(e.getBoundingClientRect().right)); return { sw: document.documentElement.scrollWidth, w, bad }; });
  return { b, ctx, p, errs, S, shot, txt, ovf, OUT };
}
const png1 = () => ({ name: "bahn.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
const okAdd = (title, from, extra = {}) => ({ op: "add", event: { type: "termin", title, from, to: from, time: "", calendar: "", ...extra } });
module.exports = { setup, png1, okAdd, OUT };
