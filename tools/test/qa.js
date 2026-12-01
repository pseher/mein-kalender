// Kurzer Rundum-Test (Regression): node tools/test/qa.js <repo> <ausgabeordner> – Ende „Fehler: []“ = gut
const { chromium, devices } = require("playwright"); const fs=require("fs"), path=require("path");
const ROOT=process.argv[2], DIR=(process.argv[3]||"/tmp/planflink-test"); fs.mkdirSync(DIR,{recursive:true}); const fake=fs.readFileSync(path.join(__dirname,"fake-supabase.js"),"utf8").replace("window.__sbdb = { docs: [], outbox: [] };", "window.__sbdb = { docs: [{ user_id: \"9999\", coll: \"prefs\", id: \"profile\", data: { setupDone: true, state: \\\"BE\\\", gcalAsked: true, gcalSel: [\\\"primary\\\"] } }], outbox: [] };"); const glog=[], qs=[];
(async()=>{ const b=await chromium.launch(); const ctx=await b.newContext({...devices["Pixel 7"], serviceWorkers:"block"});
await ctx.route(/^https:\/\/app\.test\/(.*)$/, r=>{ let f=new URL(r.request().url()).pathname; if(f.endsWith("/")) f+="index.html"; if (f==="/app/supabase.js") return r.fulfill({contentType:"application/javascript",body:fake}); const fp=path.join(ROOT,f); if(!fs.existsSync(fp)) return r.fulfill({status:404,body:""}); r.fulfill({contentType:f.endsWith(".html")?"text/html":"application/octet-stream",body:fs.readFileSync(fp)}); });
await ctx.route(/photon\.komoot\.io/, r=>{ const q=new URL(r.request().url()).searchParams.get("q"); qs.push(q); const F=(n,st,pc)=>({properties:{name:n,street:st,housenumber:"1",postcode:pc,city:"Berlin"}}); if (/sp(ä|a)t/i.test(q)) return r.fulfill({headers:{"Access-Control-Allow-Origin":"*","Content-Type":"application/json"}, body: JSON.stringify({features:[F("Späti","Jägerstraße","10117"),F("Späti","Hufelandstraße","10407"),F("Späti","Hobrechtstraße","12047")]})}); r.fulfill({headers:{"Access-Control-Allow-Origin":"*","Content-Type":"application/json"}, body: JSON.stringify({ features: /looms/i.test(q) ? [{properties:{name:"Looms",street:"Berkaer Straße",housenumber:"40",postcode:"14199",city:"Berlin"}}] : [] })}); });
await ctx.route(/googleapis\.com\/calendar\/v3\/(.*)/, r=>{ const u=new URL(r.request().url()), m=r.request().method(); const H={"Access-Control-Allow-Origin":"*","Content-Type":"application/json"}; glog.push(m+" "+u.pathname.split("/").slice(-2).join("/")+(m==="PATCH"?" "+r.request().postData():""));
  if (u.pathname.endsWith("/calendarList")) return r.fulfill({headers:H,body:JSON.stringify({items:[{id:"me@gmail.com",summary:"me@gmail.com",primary:true,accessRole:"owner"}]})});
  if (m==="PATCH") return r.fulfill({headers:H,body:JSON.stringify({id:"gl1"})});
  r.fulfill({headers:H,body:JSON.stringify({summary:"me@gmail.com",items:[{id:"gl1",status:"confirmed",summary:"Looms Berlin",start:{date:"2026-11-19"},end:{date:"2026-11-20"}},{id:"gz",status:"confirmed",summary:"Zahnarzt",start:{dateTime:"2026-11-17T09:00:00+01:00"},end:{dateTime:"2026-11-17T10:00:00+01:00"}}]})}); });
const p=await ctx.newPage(); const errs=[]; p.on("pageerror",e=>errs.push(e.message));
await p.goto("https://app.test/app/"); await p.evaluate(()=>{ sessionStorage.setItem("fake-session", JSON.stringify({ access_token: "tok", provider_token: "at", provider_refresh_token: "rt", user: { id: "9999", email: "me@gmail.com", user_metadata: { full_name: "Max" } } })); localStorage.setItem("ft-gcal-asked","1"); localStorage.setItem("ft-gcal-sel", JSON.stringify(["primary"])); localStorage.setItem("ft-gshow","1"); });
await p.evaluate(()=>{ window.__sbdb.docs.push({ user_id: "9999", coll: "prefs", id: "profile", data: { setupDone: true, state: "BE", gcalAsked: true, gcalSel: ["primary"] } }); });
let mode = "two";
await ctx.route(/workers\.dev\/ai/, async r => { const H={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Content-Type":"application/json"}; if (r.request().method()==="OPTIONS") return r.fulfill({headers:H,body:""});
  const v = mode==="two" ? { reply:"", actions:[{op:"add",event:{type:"termin",title:"Zahnarzt",from:"2026-11-20",to:"2026-11-20",time:"10:00"}},{op:"add",event:{type:"termin",title:"Elternabend",from:"2026-11-27",to:"2026-11-27",time:"19:00"}},null,{op:"add",event:{type:"termin",title:"Kaputt",from:"2026-11-31",to:"2026-11-31"}}]} : { reply:"", actions:[] };
  r.fulfill({headers:H,body:JSON.stringify({value:v,text:""})}); });
await p.reload(); await p.waitForTimeout(2500);
const img = { name:"karte.png", mimeType:"image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==","base64") };
await p.evaluate(()=>showAssistant()); await p.fill("#a-in","Zahnarzt Freitag und Elternabend"); await p.setInputFiles("#a-files", img); await p.click("#a-go"); await p.waitForTimeout(2000);
console.log("Vorschläge:", await p.evaluate(()=>asstActions.map(a=>a.event.title+" "+a.event.from).join(" | ")));
await p.click('[data-adjust="0"]'); await p.waitForTimeout(300); await p.fill("#f-title","Zahnarzt Dr. Weiß"); await p.click("#f-save"); await p.waitForTimeout(500);
console.log("Zurück in Liste:", await p.evaluate(()=>sheetMode+" | "+document.querySelector("#a-out .acts-list")?.innerText.replace(/\s+/g," ").slice(0,120)));
await p.click("#a-apply"); await p.waitForTimeout(1500);
console.log("Gespeichert:", await p.evaluate(()=>EV.filter(e=>/Zahnarzt|Elternabend/.test(e.title)).map(e=>e.title+" files:"+(e.files||[]).length).join(" | ")));
mode="empty"; await p.evaluate(()=>showAssistant()); await p.fill("#a-in","bla"); await p.click("#a-go"); await p.waitForTimeout(1200);
console.log("Leere Antwort:", await p.evaluate(()=>$("a-out").innerText.slice(0,80)));
// Textwechsel
await p.evaluate(()=>showAssistant()); await p.fill("#a-in","Hallo,\nanbei die Buchung\nGruß"); await p.evaluate(() => switchEntry("form")); await p.waitForTimeout(300); await p.click('[data-emode="text"]'); await p.waitForTimeout(300);
console.log("Text erhalten:", JSON.stringify(await p.evaluate(()=>$("a-in").value)));
// Geburtstag -> Termin
await p.evaluate(()=>{ closeSheet(); showForm(); }); await p.waitForTimeout(300); await p.click('[data-ftype="birthday"]'); await p.click('[data-ftype="termin"]'); await p.waitForTimeout(200);
console.log("Wiederholung nach Wechsel:", await p.evaluate(()=>$("f-rep").value));
// Von ändern -> Bis rückt
await p.evaluate(()=>{ $("f-from").value="2026-11-25"; $("f-to").value="2026-11-26"; }); await p.focus("#f-from"); await p.evaluate(()=>{ const f=$("f-from"); f.value="2026-12-01"; f.dispatchEvent(new Event("change",{bubbles:true})); });
console.log("Bis:", await p.evaluate(()=>$("f-to").value));
await p.fill("#f-title","Chor"); await p.click('[data-qt="18:00"]'); await p.fill("#f-end","17:00"); await p.click("#f-save"); await p.waitForTimeout(300);
console.log("Endzeit-Meldung:", await p.evaluate(()=>$("f-err").innerText));
await p.click("#f-time-x"); console.log("Ohne Uhrzeit:", await p.evaluate(()=>$("f-time").value+"|"+$("f-time-wrap").hidden));
await p.click('[data-ftype="birthday"]'); await p.fill("#f-title","Oma"); await p.fill("#f-bd","30.02."); await p.click("#f-save"); await p.waitForTimeout(300);
console.log("30.02.:", await p.evaluate(()=>$("f-err").innerText));
await p.fill("#f-bd","29.02."); await p.click("#f-save"); await p.waitForTimeout(800);
console.log("29.02. gespeichert:", await p.evaluate(()=>EV.filter(e=>e.title==="Oma").map(e=>e.from).join()), "| 2028:", await p.evaluate(()=>OCC.some(o=>o.ev.title==="Oma"&&iso(o.a)==="2028-02-29")));
// Zurück in Einstellungen-Unterseite
await p.evaluate(()=>showSettings("arten")); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(400);
console.log("Nach Zurück aus Arten:", await p.evaluate(()=>sheetMode+" sub:"+setSub+" hidden:"+$("sheet").hidden));
// X und dann Zurück
await p.evaluate(()=>{ closeSheet(); }); await p.waitForTimeout(300); await p.evaluate(()=>showForm()); await p.waitForTimeout(300); await p.click("#sheet-close"); await p.waitForTimeout(400);
console.log("history state nach ✕:", await p.evaluate(()=>JSON.stringify(history.state)), "sheet hidden:", await p.evaluate(()=>$("sheet").hidden));
console.log("Punkte:", await p.evaluate(()=>[...document.querySelectorAll(".pgd")].map(b=>b.innerText).join("/")));
await p.click('[data-pg="p1"]'); await p.waitForTimeout(800); console.log("Seite nach Tipp:", await p.evaluate(()=>Math.round(document.querySelector(".wrap").scrollLeft/innerWidth)));
console.log("Fehler:", JSON.stringify(errs)); await b.close(); })();
