// =================== Eigene App: Ersatz für die claude.ai-Schnittstellen ===================
// Stellt window.claude.use(...) mit denselben Formen bereit, die der Kalender aus dem Artefakt kennt:
// db (Supabase), user (Supabase-Anmeldung), sample (KI über den Worker), downloads (Datei speichern).
// mcp: Google Kalender direkt über die Google-API (Schlüssel aus der Google-Anmeldung, Erneuerung über den Worker).
window.MK_APP = true;
(() => {
  const CFG = window.MK_CFG;
  // Google-Anmeldung direkt (ohne Umweg über die Supabase-Adresse): Rückkehr mit ?code=&state= hier abholen
  let G_PEND = null;
  try { const P = new URLSearchParams(location.search), st = P.get("state") || "", want = sessionStorage.getItem("mk-g-state") || "";
    const ours = /^(login|cal|acc)\.[\w-]{8,}$/.test(st);
    const used = (P.get("code") || "") && sessionStorage.getItem("mk-g-used") === P.get("code");
    if (ours && !used && (!want || st === want) && (P.get("code") || P.get("error"))) {
      if (P.get("code")) sessionStorage.setItem("mk-g-used", P.get("code"));
      G_PEND = { code: P.get("code") || "", error: P.get("error") || "", purpose: st.split(".")[0] };
      sessionStorage.removeItem("mk-g-state");
      ["code", "state", "scope", "authuser", "prompt", "hd", "error", "iss"].forEach(k => P.delete(k));
      history.replaceState(null, "", location.pathname + (P.toString() ? "?" + P : "") + location.hash);
    } else if (ours) { ["code", "state", "scope", "authuser", "prompt", "hd", "error", "iss"].forEach(k => P.delete(k)); history.replaceState(null, "", location.pathname + (P.toString() ? "?" + P : "") + location.hash); }
  } catch {}
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  window.mkSupabase = sb;
  // Fehler aus der Rückleitung (Google/Supabase) festhalten, bevor supabase-js die Adresse aufräumt
  try { const P = new URLSearchParams(location.search + "&" + location.hash.slice(1)); const e = P.get("error_description") || P.get("error");
    if (P.get("type") === "recovery") sessionStorage.setItem("mk-newpw", "1");
    if (e && e !== "access_denied") { window.mkAuthErr = (P.get("error_code") ? P.get("error_code") + ": " : "") + e.replace(/\+/g, " "); sessionStorage.setItem("mk-auth-err", window.mkAuthErr); } else window.mkAuthErr = sessionStorage.getItem("mk-auth-err") || ""; sessionStorage.removeItem("mk-auth-err"); } catch {}
  let session = null;
  const gDone = G_PEND ? (async () => {
    const fail = m => { window.mkAuthErr = m; };
    if (G_PEND.error) { if (G_PEND.error !== "access_denied") fail("Die Google-Anmeldung wurde abgebrochen. Bitte noch einmal versuchen."); return; }
    let b = {}; try { const r = await fetch(CFG.workerUrl + "/google/exchange", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: G_PEND.code, redirect_uri: location.origin + "/app/" }) });
      b = await r.json().catch(() => ({})); if (!r.ok) return fail("Die Google-Anmeldung hat nicht geklappt. Bitte tippe noch einmal auf „Mit Google anmelden“."); }
    catch { return fail("Keine Verbindung – bitte noch einmal versuchen."); }
    if (G_PEND.purpose === "acc") {   // weiteres Google-Konto: nur Kalender, keine Anmeldung, Hauptverbindung bleibt unberührt
      if (!b.access_token || !/calendar/.test(b.scope || "")) return fail("Für das weitere Konto fehlt die Kalender-Freigabe – bitte noch einmal verbinden und beide Häkchen setzen.");
      let email = ""; try { email = JSON.parse(atob(String(b.id_token || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email || ""; } catch {}
      const me = (await sb.auth.getSession().catch(() => ({ data: {} }))).data?.session; if (!me) return fail("Bitte zuerst anmelden, dann das weitere Google-Konto verbinden.");
      if (email && (me.user?.email || "").toLowerCase() === email.toLowerCase()) return fail("Das ist schon dein Hauptkonto – bitte beim Verbinden das andere Google-Konto auswählen.");
      const L = accList(), ex = L.find(a => a.email && a.email === email), slot = ex ? ex.slot : [1, 2, 3, 4, 5].find(n => !L.some(a => a.slot === n));
      if (!slot) return fail("Es können höchstens 5 weitere Google-Konten verbunden werden.");
      const k = KS(slot); lsSet(k.at, b.access_token); lsSet(k.exp, String(Date.now() + Math.max(60, (b.expires_in || 3600) - 300) * 1000)); if (b.refresh_token) lsSet(k.rt, b.refresh_token);
      accSave([...L.filter(a => a.slot !== slot), { slot, email }]); try { localStorage.setItem("mk-g-accnew", String(slot)); } catch {} try { window.dispatchEvent(new Event("mk-gacc")); } catch {}
      if (b.refresh_token) await Promise.race([gStore(b.refresh_token, slot, email), new Promise(r => setTimeout(r, 6000))]); return; }   // abwarten: sonst überschreibt der Abgleich mit dem Worker das neue Konto
    if (b.access_token && /calendar/.test(b.scope || "")) { lsSet(GK.at, b.access_token); lsSet(GK.exp, String(Date.now() + Math.max(60, (b.expires_in || 3600) - 300) * 1000)); if (b.refresh_token) lsSet(GK.rt, b.refresh_token); }
    const cur = (await sb.auth.getSession().catch(() => ({ data: {} }))).data?.session;
    if (G_PEND.purpose === "login" || !cur) { if (!b.id_token) return fail("Die Google-Anmeldung hat nicht geklappt. Bitte noch einmal versuchen.");
      const x = await sb.auth.signInWithIdToken({ provider: "google", token: b.id_token }).catch(e => ({ error: e }));
      if (x?.error) fail("Die Google-Anmeldung hat nicht geklappt. Bitte noch einmal versuchen oder mit E-Mail anmelden."); }
    if (b.refresh_token && /calendar/.test(b.scope || "")) { try { sessionStorage.removeItem("mk-g-none"); } catch {} setTimeout(() => gStore(b.refresh_token), 0); }
  })().catch(() => {}) : Promise.resolve();
  const ready = gDone.then(() => sb.auth.getSession()).then(r => { session = r.data.session; keepGoogle(session); return session; }).catch(() => null);
  // Neu laden nur bei einem echten Wechsel NACH dem Start (z. B. Anmeldung in einem anderen Tab),
  // nie während die Seite selbst die Anmeldung aus der Adresse übernimmt – sonst lädt sie endlos neu.
  let startedWith = undefined;   // undefined = Start läuft noch, sonst: true/false
  ready.then(s => { startedWith = !!s; });
  sb.auth.onAuthStateChange((ev, s) => {
    if (ev === "PASSWORD_RECOVERY") { try { sessionStorage.setItem("mk-newpw", "1"); } catch {} }
    if (s) { session = s; keepGoogle(s); } else if (ev === "SIGNED_OUT") { session = null; Object.values(GK).forEach(k => lsSet(k, "")); }
    if (startedWith === undefined) return;
    if (ev === "SIGNED_OUT" && startedWith) location.reload();
    if (ev === "SIGNED_IN" && !startedWith && s) location.reload();
  });
  // Eine Anmeldung für beides: Konto + Zugriff auf Google Kalender (Google fragt die Kalender-Rechte einzeln ab)
  const G_SCOPES = "https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events";   // nur Kalenderliste + Termine
  // Zustimmungsseite nur, wenn auf diesem Gerät noch kein Erneuerungsschlüssel liegt (Google gibt ihn nur dabei heraus)
  const G_LOGIN = "openid email profile";
  const gGo = (purpose, scope, extra = {}) => { const st = purpose + "." + (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
    try { sessionStorage.setItem("mk-g-state", st); } catch {}
    const q = new URLSearchParams({ client_id: CFG.googleClientId, redirect_uri: location.origin + "/app/", response_type: "code", scope, state: st, include_granted_scopes: "true", ...extra });
    location.assign("https://accounts.google.com/o/oauth2/v2/auth?" + q); return new Promise(() => {}); };
  // Weiteres Google-Konto (andere E-Mail-Adresse) nur für den Kalender verbinden
  window.mkAddGoogleAccount = () => gGo("acc", G_LOGIN + " " + G_SCOPES, { access_type: "offline", prompt: "consent select_account" });
  // Anmelden mit Google: nur Name und E-Mail – der Kalenderzugriff wird erst beim „Google Kalender verbinden“ erfragt
  window.mkSignIn = () => gGo("login", G_LOGIN, { prompt: "select_account" });
  window.mkSignInOld = (force) => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + "/app/", scopes: G_SCOPES, queryParams: { access_type: "offline", include_granted_scopes: "true", prompt: force || !lsGet(GK.rt) ? "consent" : "select_account" } } });
  // Mit E-Mail angemeldet: Google-Kalender an DIESES Konto hängen (sonst entstünde ein zweites Konto)
  window.mkConnectGoogle = async () => { try { sessionStorage.setItem("mk-wz-g", "1"); } catch {}
    const me = session?.user; return gGo("cal", G_LOGIN + " " + G_SCOPES, { access_type: "offline", prompt: "consent", ...(me?.email ? { login_hint: me.email } : {}) });
    const u = session?.user, hasG = !u || u.app_metadata?.provider === "google" || (u.identities || []).some(i => i.provider === "google");
    if (hasG) return window.mkSignIn(true);
    const r = await sb.auth.linkIdentity({ provider: "google", options: { redirectTo: location.origin + "/app/", scopes: G_SCOPES, queryParams: { access_type: "offline", prompt: "consent" } } }).catch(e => ({ error: e }));
    if (r?.error) { try { sessionStorage.removeItem("mk-wz-g"); } catch {} return { error: { code: r.error.code || "", message: r.error.message || String(r.error) } }; }
    return r; };
  // Anmeldung mit E-Mail: Passwort (Passwortmanager-tauglich), Code/Link per Mail, Passwort vergessen
  window.mkAuth = async (op, a = {}) => {
    const red = location.origin + "/app/", email = String(a.email || "").replace(/\s+/g, "").toLowerCase(); if (a.pw != null) a.pw = String(a.pw).replace(/\s+/g, "");
    try {
      let r;
      if (op === "login") r = await sb.auth.signInWithPassword({ email, password: a.pw });
      else if (op === "signup") r = await sb.auth.signUp({ email, password: a.pw, options: { emailRedirectTo: red } });
      else if (op === "otp") r = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: red, shouldCreateUser: true } });
      else if (op === "resend") r = await sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: red } });
      else if (op === "reset") r = await sb.auth.resetPasswordForEmail(email, { redirectTo: red });
      else if (op === "verify") { if (a.type === "recovery") try { sessionStorage.setItem("mk-newpw", "1"); } catch {}
        r = await sb.auth.verifyOtp({ email, token: String(a.code || "").replace(/\D/g, ""), type: a.type || "email" });
        if (r.error) try { sessionStorage.removeItem("mk-newpw"); } catch {} }
      else if (op === "newpw") r = await sb.auth.updateUser({ password: a.pw });
      else return { ok: false, code: "op" };
      if (r.error) return { ok: false, code: r.error.code || (r.error.status === 429 ? "over_request_rate_limit" : ""), msg: r.error.message || "" };
      const d = r.data || {};
      return { ok: true, session: !!d.session, exists: op === "signup" && !!d.user && Array.isArray(d.user.identities) && d.user.identities.length === 0 };
    } catch (e) { return { ok: false, code: "net", msg: String(e?.message || e) }; }
  };
  window.mkAuthInfo = () => { const u = session?.user; return u ? { email: u.email || "", google: u.app_metadata?.provider === "google" || (u.identities || []).some(i => i.provider === "google"), pw: (u.identities || []).some(i => i.provider === "email") } : null; };
  // Google-Schlüssel aus der Anmeldung merken (nur in diesem Browser)
  const GK = { at: "mk-g-at", exp: "mk-g-exp", rt: "mk-g-rt" };
  const KS = n => n ? { at: `mk-g${n}-at`, exp: `mk-g${n}-exp`, rt: `mk-g${n}-rt` } : GK;
  const accList = () => { try { return JSON.parse(localStorage.getItem("mk-g-accs") || "[]").filter(a => a && a.slot); } catch { return []; } };
  const accSave = L => { try { L.length ? localStorage.setItem("mk-g-accs", JSON.stringify(L)) : localStorage.removeItem("mk-g-accs"); } catch {} };
  window.mkGAccounts = () => accList();
  const lsGet = k => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
  const lsSet = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} };
  const keepGoogle = s => { if (!s?.provider_token) return; lsSet(GK.at, s.provider_token); lsSet(GK.exp, String(Date.now() + 50 * 60e3)); if (s.provider_refresh_token) lsSet(GK.rt, s.provider_refresh_token); };
  // Abmelden: auch wenn der Server nicht antwortet, die Sitzung auf diesem Gerät sicher entfernen
  window.mkSignOut = async () => {
    startedWith = undefined;   // kein zweites Neuladen durch das Abmelde-Ereignis
    try { const r = await Promise.race([sb.auth.signOut(), new Promise(res => setTimeout(() => res({ error: "timeout" }), 4000))]); if (r?.error) await sb.auth.signOut({ scope: "local" }); } catch { try { await sb.auth.signOut({ scope: "local" }); } catch {} }
    try { Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k)); } catch {}
    Object.values(GK).forEach(k => lsSet(k, "")); lsSet("mk-g-srv", ""); session = null;   // die Google-Verbindung bleibt fürs Konto beim Worker gemerkt
    accList().forEach(a => Object.values(KS(a.slot)).forEach(k => lsSet(k, ""))); accSave([]);
    try { ["mk-wz-g", "mk-newpw", "mk-auth-err", "mk-g-none"].forEach(k => sessionStorage.removeItem(k)); } catch {}
    location.replace(location.origin + "/app/");
  };
  // Benachrichtigungen: öffentlicher Schlüssel & Test über den Worker
  window.mkPushKey = async () => { const r = await fetch(CFG.workerUrl + "/push/key"); const b = await r.json().catch(() => ({})); if (!b.key) throw Object.assign(new Error("no key"), { code: b.code || "no_vapid" }); return b.key; };
  const wPost = async route => { const s = await freshSession(); if (!s) return null; const r = await fetch(CFG.workerUrl + route, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: "{}" }); return r.json().catch(() => null); };
  window.mkAdminMe = () => wPost("/admin/me").catch(() => null);
  // Tarife: Status, simulierter Abschluss/Kündigung, Betreiber setzt Tarif
  const wPostB = async (route, data) => { const s = await freshSession(); if (!s) return null; const r = await fetch(CFG.workerUrl + route, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: JSON.stringify(data || {}) }); return r.json().catch(() => null); };
  // Dokumente in Cloudflare R2: PUT/GET/DELETE /files/<id>, GET /files = Belegung
  window.mkFile = async (method, id, blob, type) => { const s = await freshSession(); if (!s) throw Object.assign(new Error("not_signed_in"), { status: 401 });
    const r = await fetch(CFG.workerUrl + "/files" + (id ? "/" + id : ""), { method, headers: { Authorization: "Bearer " + s.access_token, ...(blob ? { "Content-Type": type || blob.type || "application/octet-stream" } : {}) }, body: blob || undefined });
    if (method === "GET" && id) { if (!r.ok) throw Object.assign(new Error("file"), { status: r.status }); return r.blob(); }
    const j = await r.json().catch(() => ({})); return { status: r.status, ...j }; };
  window.mkBilling = (op, data) => wPostB("/billing/" + op, data).catch(() => null);
  window.mkAdminPlan = (user, plan) => wPostB("/admin/plan", { user, plan }).catch(() => null);
  window.mkAdminStats = () => wPost("/admin/stats");
  window.mkAdminTrain = () => wPost("/admin/train");
  window.mkPushTest = async () => { const s = await freshSession(); const r = await fetch(CFG.workerUrl + "/push/test", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s?.access_token }, body: "{}" }); return r.json().catch(() => ({ ok: false })); };
  // Link auslesen (über den Worker, wegen CORS)
  window.mkReadLink = async url => {
    const s = await freshSession(); if (!s) throw new Error("Nicht angemeldet");
    const r = await fetch(CFG.workerUrl + "/page", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: JSON.stringify({ url }) });
    return r.json().catch(() => ({ ok: false }));
  };
  // Konto samt aller Daten löschen (über den Worker, der den Service-Schlüssel hat)
  window.mkDeleteAccount = async () => {
    const s = await freshSession(); if (!s) throw new Error("Nicht angemeldet");
    const r = await fetch(CFG.workerUrl + "/account/delete", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: JSON.stringify({ refresh_token: lsGet(GK.rt) || "" }) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(b.detail || b.code || "Löschen fehlgeschlagen"), { code: b.code || "delete_failed" });
    try { await sb.auth.signOut({ scope: "local" }); } catch {}
    try { localStorage.clear(); sessionStorage.clear(); } catch {}
    try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch {}
    location.replace("/?info&geloescht=1");
  };

  // ---------- db: Pfade wie im Artefakt auf zwei Tabellen abbilden ----------
  // data/users/<uid>/k/<coll>  → docs   (user_id = ich, coll)
  // out                        → outbox (owner = Dokument-ID, coll = '')
  // out/<owner>/<sub>          → outbox (owner, coll = sub)
  const parse = path => {
    const p = String(path).split("/");
    if (p[0] === "data" && p[1] === "users" && p[3] === "k" && p.length >= 5) return { table: "docs", own: "user_id", owner: p[2], coll: p.slice(4).join("/") };
    if (p[0] === "out" && p.length === 1) return { table: "outbox", own: "owner", owner: null, coll: "" };
    if (p[0] === "out" && p.length === 3) return { table: "outbox", own: "owner", owner: p[1], coll: p[2] };
    throw Object.assign(new Error("Pfad nicht unterstützt: " + path), { code: "invalid_argument" });
  };
  const clone = v => JSON.parse(JSON.stringify(v ?? null));
  const docSnap = (id, data) => ({ id, exists: data != null, data: () => (data == null ? undefined : clone(data)) });
  const err = e => Object.assign(new Error(e?.message || "Speichern fehlgeschlagen"), { code: e?.code === "42501" ? "permission_denied" : "unavailable" });
  let chanN = 0;
  const live = (t, filter, refetch) => {   // Änderungen in der Tabelle → neu laden (gebündelt)
    let timer = null; const kick = () => { clearTimeout(timer); timer = setTimeout(refetch, 120); };
    const ch = sb.channel(`mk-${t.table}-${++chanN}`).on("postgres_changes", { event: "*", schema: "public", table: t.table, ...(filter ? { filter } : {}) }, kick).subscribe();
    return () => { clearTimeout(timer); sb.removeChannel(ch); };
  };

  function collection(path, wheres = []) {
    const t = parse(path);
    const base = () => {
      let q = sb.from(t.table).select("id, data, owner:" + t.own).eq("coll", t.coll);
      if (t.owner) q = q.eq(t.own, t.owner);
      for (const [f, op, v] of wheres) if (op === "==") q = q.eq(`data->>${f}`, String(v));
      return q;
    };
    const fetchAll = async () => {
      const { data, error } = await base(); if (error) throw err(error);
      return { docs: data.map(r => docSnap(t.table === "outbox" && !t.coll ? r.owner : r.id, r.data)) };
    };
    const api = {
      where: (f, op, v) => collection(path, [...wheres, [f, op, v]]),
      get: fetchAll,
      onSnapshot(next, onErr) {   // schlägt das Laden fehl (z. B. morgens, Netz/Anmeldung noch nicht bereit): automatisch erneut versuchen
        let off = false, tm = 0, n = 0; const run = () => { clearTimeout(tm); fetchAll().then(s => { n = 0; if (!off) next(s); }).catch(e => { if (off) return; if (!n) onErr?.(e); tm = setTimeout(run, [2, 5, 10, 30, 60][Math.min(n++, 4)] * 1000); }); };
        const wake = () => { if (n && !off && document.visibilityState === "visible") run(); };
        addEventListener("online", wake); document.addEventListener("visibilitychange", wake);
        run(); const stop = live(t, t.owner ? `${t.own}=eq.${t.owner}` : null, run);
        return () => { off = true; clearTimeout(tm); removeEventListener("online", wake); document.removeEventListener("visibilitychange", wake); stop(); };
      },
      async add(v) { const id = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); await api.doc(id).set(v); return { id }; },
      doc(id) {
        const own = t.table === "outbox" && !t.coll ? id : t.owner;   // 'out/<uid>' gehört <uid>
        const key = t.table === "outbox" && !t.coll ? "_" : id;
        const one = () => sb.from(t.table).select("data").eq("coll", t.coll).eq(t.own, own).eq("id", key).maybeSingle();
        const get = async () => { const { data, error } = await one(); if (error) throw err(error); return docSnap(id, data?.data ?? null); };
        const set = async v => { const row = { coll: t.coll, id: key, data: clone(v), updated_at: new Date().toISOString() }; if (own) row[t.own] = own;
          const { error } = await sb.from(t.table).upsert(row, { onConflict: `${t.own},coll,id` }); if (error) throw err(error); };
        return {
          get, set,
          async update(patch) { const cur = (await get()).data() || {}; await set({ ...cur, ...clone(patch) }); },
          async delete() { const { error } = await sb.from(t.table).delete().eq("coll", t.coll).eq(t.own, own).eq("id", key); if (error) throw err(error); },
          onSnapshot(next, onErr) {
            let off = false, tm = 0, n = 0; const run = () => { clearTimeout(tm); get().then(s => { n = 0; if (!off) next(s); }).catch(e => { if (off) return; if (!n) onErr?.(e); tm = setTimeout(run, [2, 5, 10, 30, 60][Math.min(n++, 4)] * 1000); }); };
            run(); const stop = live(t, own ? `${t.own}=eq.${own}` : null, run);
            return () => { off = true; stop(); };
          },
        };
      },
    };
    return api;
  }
  const db = { collection, doc: path => { const p = String(path).split("/"); return collection(p.slice(0, -1).join("/")).doc(p.at(-1)); } };

  // ---------- user ----------
  const user = {
    id: async () => session?.user?.id || null,
    me: async () => ({ id: session?.user?.id || null, name: session?.user?.user_metadata?.full_name || session?.user?.user_metadata?.name || "", email: session?.user?.email || null, avatar: session?.user?.user_metadata?.avatar_url || null }),
    isOwner: async () => false, canEdit: async () => false, can: async () => true, profiles: async () => ({}), search: async () => [],
  };

  // ---------- sample: KI über den Worker ----------
  const toB64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(b); });
  const textOf = input => Array.isArray(input) ? input.map(m => (m.role === "assistant" ? "Assistent: " : "") + m.content).join("\n\n") : String(input);
  async function ask(input, opts = {}, json) {
    const s = await freshSession(); if (!s) throw Object.assign(new Error("Nicht angemeldet"), { code: "not_granted" });
    const images = [];
    for (const b of (opts.images || []).slice(0, 5)) images.push({ type: b.type || "image/jpeg", data: await toB64(b) });
    const task0 = opts.task || window.MK_TASK || "allgemein";
    const r = await fetch(CFG.workerUrl + "/ai", { method: "POST", signal: opts.signal,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token },
      body: JSON.stringify({ prompt: textOf(input), tier: opts.modelTier === "quick" ? "quick" : "default", json, images, task: opts.task || window.MK_TASK || "" }) }); window.MK_TASK = "";
    const body = await r.json().catch(() => ({}));
    const kiErr = c => { try { dispatchEvent(new CustomEvent("mk-ki-err", { detail: { task: task0, code: c } })); } catch {} };
    if (!r.ok) { kiErr(body.code || "http_" + r.status); window.mkKiLast = `KI ${r.status} ${body.code || ""}${body.detail ? " – " + body.detail : ""}`; throw Object.assign(new Error(body.message || "KI nicht erreichbar"), { code: body.code || "unavailable", reason: body.reason, kind: body.kind, plan: body.plan, used: body.used, limit: body.limit, reset: body.reset }); }
    if (body.quota) try { window.mkQuota = body.quota; dispatchEvent(new CustomEvent("mk-quota", { detail: body.quota })); } catch {}
    if (json && body.value == null) kiErr("kein_json"); else if (body.truncated) kiErr("abgeschnitten");
    if (json && body.value == null) window.mkKiLast = "KI-Antwort war kein gültiges JSON" + (body.truncated ? " (abgeschnitten)" : "");
    opts.onText?.({ text: body.text || "", delta: body.text || "" });
    return body;
  }
  const sample = async (input, opts) => { const b = await ask(input, opts, false); return { text: b.text || "", truncated: !!b.truncated }; };
  sample.json = async (input, opts) => { const b = await ask(input, opts, true); if (b.value == null) throw Object.assign(new Error("Keine gültige Antwort"), { code: "bad_output", text: b.text }); return b.value; };
  sample.limits = async () => ({ tools: {}, images: { maxCount: 5, maxInputBytes: 1_500_000, mediaTypes: ["image/jpeg", "image/png", "image/webp"] } });

  // ---------- downloads ----------
  const downloads = { save: async ({ filename, data }) => {
    const blob = data instanceof Blob ? data : new Blob([data]); const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } };

  // ---------- mcp: Google Kalender direkt über die Google-API ----------
  const GAPI = "https://www.googleapis.com/calendar/v3";
  const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Berlin";
  const gErr = (code, message) => Object.assign(new Error(message || code), { code });
  const refreshing = {};
  // Supabase-Anmeldung frisch halten: nach dem Aufwachen des Handys ist der alte Schlüssel oft schon abgelaufen
  async function freshSession(force) {
    try {
      if (force) { const r = await sb.auth.refreshSession(); if (r.data?.session) session = r.data.session; return session; }
      const r = await sb.auth.getSession(); const s = r.data?.session;
      if (s && s.expires_at && s.expires_at * 1000 < Date.now() + 60000) { const rr = await sb.auth.refreshSession(); if (rr.data?.session) { session = rr.data.session; return session; } }
      if (s) session = s; return session || await ready;
    } catch { return session || await ready; }
  }
  const gStore = async (rt, slot = 0, email = "") => { try { const s = await freshSession(); if (!s) return; const r = await fetch(CFG.workerUrl + "/google/store", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: JSON.stringify({ refresh_token: rt, ...(slot ? { slot, email } : {}) }) }); if (r.ok && !slot) lsSet("mk-g-srv", "1"); } catch {} };
  // weitere Konten: Liste vom Worker holen (anderes Gerät / nach dem Abmelden) und einzeln trennen
  window.mkGAccSync = async () => { try { const s = await freshSession(); if (!s) return accList(); const r = await fetch(CFG.workerUrl + "/google/accounts", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: "{}" });
    const b = await r.json().catch(() => ({})); if (r.ok && Array.isArray(b.accounts)) { const L = b.accounts.filter(a => a && a.slot).map(a => ({ slot: +a.slot, email: String(a.email || "") }));
      const fresh = +(localStorage.getItem("mk-g-accnew") || 0); if (fresh && !L.some(a => a.slot === fresh)) { const x = accList().find(a => a.slot === fresh); if (x) L.push(x); }   /* gerade verbunden, beim Worker evtl. noch nicht da */
      accList().filter(a => !L.some(x => x.slot === a.slot)).forEach(a => Object.values(KS(a.slot)).forEach(k => lsSet(k, ""))); accSave(L); } } catch {} return accList(); };
  window.mkGoogleForgetAcc = async slot => { try { const s = await freshSession(); if (s) await fetch(CFG.workerUrl + "/google/forget", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: JSON.stringify({ slot }) }); } catch {}
    const rt = lsGet(KS(slot).rt); if (rt) fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: rt }) }).catch(() => {});
    Object.values(KS(slot)).forEach(k => lsSet(k, "")); accSave(accList().filter(a => a.slot !== slot)); [...CACHE.keys()].forEach(k => CACHE.delete(k)); };
  // Google-Verbindung trennen: beim Worker vergessen und bei Google widerrufen, lokal löschen
  window.mkGoogleForget = async () => { try { const s = await freshSession(); if (s) await fetch(CFG.workerUrl + "/google/forget", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.access_token }, body: "{}" }); } catch {}
    const rt = lsGet(GK.rt); if (rt) fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: rt }) }).catch(() => {});
    Object.values(GK).forEach(k => lsSet(k, "")); lsSet("mk-g-srv", ""); try { sessionStorage.setItem("mk-g-none", session?.user?.id || "-"); } catch {} };
  async function gToken(force, slot = 0) {
    const K = KS(slot);
    if (!force && lsGet(K.at) && +lsGet(K.exp) > Date.now()) return lsGet(K.at);
    const rt = lsGet(K.rt); let none = false; try { none = !slot && !rt && sessionStorage.getItem("mk-g-none") === (session?.user?.id || "-"); } catch {}
    if (!rt && (!session || none)) { window.mkGLast = lsGet(K.at) ? "Google-Schlüssel abgelaufen, kein Erneuerungsschlüssel – bitte ab- und wieder anmelden" : "Google Kalender ist auf diesem Gerät nicht verbunden – bitte „Mit Google verbinden“ tippen"; throw gErr("needs_reauth"); }
    refreshing[slot] ??= (async () => {
      const call = async s => { try { return await fetch(CFG.workerUrl + "/google/token", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s?.access_token }, body: JSON.stringify({ refresh_token: rt, ...(slot ? { slot } : {}) }) }); }
        catch { await new Promise(r => setTimeout(r, 1200)); return fetch(CFG.workerUrl + "/google/token", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s?.access_token }, body: JSON.stringify({ refresh_token: rt, ...(slot ? { slot } : {}) }) }); } };
      let r = await call(await freshSession()).catch(() => null);
      if (r && r.status === 401) { const nb = await r.clone().json().catch(() => ({})); if (nb.code === "not_signed_in") r = await call(await freshSession(true)).catch(() => null); }   // Anmeldung über Nacht abgelaufen → einmal erneuern
      if (!r) { window.mkGLast = "Worker nicht erreichbar (kein Netz?)"; throw gErr("upstream_error"); }
      const b = await r.json().catch(() => ({}));
      if (!r.ok || !b.access_token) { window.mkGLast = `Erneuern über den Worker: ${r.status} ${b.code || ""}${b.detail ? " – " + b.detail : ""}`; if (b.code === "invalid_grant") { lsSet(K.rt, ""); lsSet(K.at, ""); } if (b.code === "no_token") { window.mkGLast = "Google Kalender ist noch nicht verbunden – bitte „Mit Google verbinden“ tippen"; try { sessionStorage.setItem("mk-g-none", session?.user?.id || "-"); } catch {} }
        throw gErr(b.code === "invalid_grant" || b.code === "no_token" ? "needs_reauth" : "upstream_error"); }
      if (!slot && rt && !lsGet("mk-g-srv")) gStore(rt);   // ältere Verbindung einmalig fürs Konto merken
      lsSet(K.at, b.access_token); lsSet(K.exp, String(Date.now() + Math.max(60, (b.expires_in || 3600) - 300) * 1000)); return b.access_token;
    })().finally(() => { refreshing[slot] = null; });
    return refreshing[slot];
  }
  async function gFetch(path, { method = "GET", body, signal, slot = 0 } = {}, retry = true) {
    let r;
    const go = async () => fetch(GAPI + path, { method, signal, headers: { Authorization: "Bearer " + await gToken(false, slot), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    try { r = await go(); }
    catch (e) { if (e?.code) throw e; if (signal?.aborted) throw gErr("upstream_error");
      await new Promise(res => setTimeout(res, 1200));                         // Netz nach dem Aufwachen noch nicht da → einmal nachfassen
      try { r = await go(); } catch (e2) { if (e2?.code) throw e2; window.mkGLast = "Google nicht erreichbar (Netz?)"; throw gErr("upstream_error"); } }
    if (r.status === 401 && retry) { lsSet(KS(slot).exp, "0"); await gToken(true, slot); return gFetch(path, { method, body, signal, slot }, false); }
    if (r.status === 204) return {};
    const b = await r.json().catch(() => ({}));
    if (!r.ok) window.mkGLast = `Google ${r.status}: ${b?.error?.message || b?.error?.status || ""}`.slice(0, 300);
    if (r.status === 403 && /has not been used|is disabled|accessNotConfigured|SERVICE_DISABLED/i.test(JSON.stringify(b))) throw gErr("api_disabled");
    if (r.status === 401 || (r.status === 403 && /insufficient|scope|PERMISSION/i.test(JSON.stringify(b)))) throw gErr("needs_reauth");
    if (r.status === 429 || r.status >= 500) throw gErr("upstream_error");
    if (!r.ok) throw gErr("tool_error", b?.error?.message);
    return b;
  }
  const rfc = local => new Date(local).toISOString();                       // "2026-11-20T00:00:00" (Ortszeit) → UTC
  const sp = i => { const m = String(i?.calendarId || "").match(/^acc(\d)~(.+)$/); return m ? [+m[1], m[2]] : [0, i?.calendarId || "primary"]; };   // „acc2~xyz“ = Kalender xyz im weiteren Konto 2
  const cal = i => encodeURIComponent(sp(i)[1]), sl = i => sp(i)[0];
  const when = (i, k, partial) => i.allDay ? { date: String(i[k]).slice(0, 10), ...(partial ? { dateTime: null, timeZone: null } : {}) } : { dateTime: i[k], timeZone: TZ, ...(partial ? { date: null } : {}) };   // PATCH mischt Felder: das jeweils andere ausdrücklich leeren
  const evBody = (i, partial) => { const b = {};
    if (i.summary != null) b.summary = i.summary; if (i.description != null) b.description = i.description; if (i.location != null) b.location = i.location;
    if (i.startTime) b.start = when(i, "startTime", partial); if (i.endTime) b.end = when(i, "endTime", partial);
    if (i.colorId !== undefined) b.colorId = i.colorId ? String(i.colorId) : null;   // Google-Farbe 1–11, leer = Kalenderfarbe
    if (i.recurrenceData) b.recurrence = i.recurrenceData; if (i.id && !partial) b.id = i.id; if (i.status) b.status = i.status; return b; };
  const TOOLS = {
    async list_calendars() { const b = await gFetch("/users/me/calendarList?maxResults=250");
      const out = (b.items || []).map(c => ({ id: c.id, summary: c.summaryOverride || c.summary || c.id, primary: !!c.primary, accessRole: c.accessRole, backgroundColor: c.backgroundColor }));
      for (const a of accList()) { try { const x = await gFetch("/users/me/calendarList?maxResults=250", { slot: a.slot });
        (x.items || []).forEach(c => { if (out.some(o => o.id === c.id)) return;   // schon über das Hauptkonto sichtbar (freigegeben)
          out.push({ id: `acc${a.slot}~${c.id}`, summary: c.primary ? (a.email || c.summary || c.id) : `${c.summaryOverride || c.summary || c.id} (${a.email || "weiteres Konto"})`, accessRole: c.accessRole, backgroundColor: c.backgroundColor, acc: a.slot, accEmail: a.email }); }); }
        catch (e) { out.push({ id: `acc${a.slot}~primary`, summary: `${a.email || "Weiteres Konto"} – bitte neu verbinden`, accessRole: "reader", acc: a.slot, accEmail: a.email, broken: true }); } }
      return { calendars: out }; },
    async list_events(i, signal) { const q = new URLSearchParams({ singleEvents: "true", maxResults: String(Math.min(2500, i.pageSize || 250)) });
      if (i.startTime) q.set("timeMin", rfc(i.startTime)); if (i.endTime) q.set("timeMax", rfc(i.endTime));
      if (i.orderBy === "startTime") q.set("orderBy", "startTime"); if (i.pageToken) q.set("pageToken", i.pageToken); if (i.query) q.set("q", i.query);
      (i.eventType || []).forEach(t => q.append("eventTypes", String(t).toLowerCase()));
      // Alle Seiten holen (Google liefert höchstens 2500 je Seite) – sonst fehlen bei vollen Kalendern die letzten Wochen eines Abschnitts
      if ((i.pageSize || 250) >= 250 && !i.pageToken) q.set("maxResults", "2500");
      let b = await gFetch(`/calendars/${cal(i)}/events?${q}`, { signal, slot: sl(i) }), items = b.items || [], summary = b.summary || "";
      for (let n = 0; b.nextPageToken && !i.pageToken && (i.pageSize || 250) >= 250 && n < 8; n++) { q.set("pageToken", b.nextPageToken); b = await gFetch(`/calendars/${cal(i)}/events?${q}`, { signal, slot: sl(i) }); items = items.concat(b.items || []); }
      return { events: items, nextPageToken: i.pageToken ? b.nextPageToken || "" : "", summary }; },
    async create_event(i) { return gFetch(`/calendars/${cal(i)}/events?sendUpdates=none`, { method: "POST", body: evBody(i), slot: sl(i) }); },
    async update_event(i) { return gFetch(`/calendars/${cal(i)}/events/${encodeURIComponent(i.eventId)}?sendUpdates=none`, { method: "PATCH", body: evBody(i, true), slot: sl(i) }); },
    async delete_event(i) { return gFetch(`/calendars/${cal(i)}/events/${encodeURIComponent(i.eventId)}?sendUpdates=none`, { method: "DELETE", slot: sl(i) }); },
  };
  const CACHE = new Map();                                                   // tool|input → { t, v }
  async function callTool(_server, tool, input = {}, opts = {}) {
    const fn = TOOLS[tool]; if (!fn) throw gErr("not_in_manifest");
    const key = tool + "|" + JSON.stringify(input), st = opts.cache?.staleTime || 0, hit = CACHE.get(key);
    if (st && hit && Date.now() - hit.t < st) return { payload: hit.v, cache: { storedAt: hit.t } };
    const v = await fn(input, opts.signal);
    if (/^list_/.test(tool)) CACHE.set(key, { t: Date.now(), v }); else [...CACHE.keys()].forEach(k => k.startsWith("list_events|") && CACHE.delete(k));
    return { payload: v };
  }
  const mcp = {
    callTool,
    invalidate: async (_s, tool) => { [...CACHE.keys()].forEach(k => (!tool || k.startsWith(tool + "|")) && CACHE.delete(k)); },
    watchTool(server, tool, input, handler, opts = {}) {
      let off = false; const run = () => callTool(server, tool, input, opts).then(r => !off && handler({ type: "data", result: r })).catch(e => !off && handler({ type: "error", error: { code: e?.code || "upstream_error" } }));
      run(); const iv = opts.refetchInterval ? setInterval(() => { if (!document.hidden) { CACHE.delete(tool + "|" + JSON.stringify(input)); run(); } }, opts.refetchInterval) : null;
      return () => { off = true; clearInterval(iv); };
    },
    listTools: async () => [{ server: "Google Calendar", tools: Object.keys(TOOLS) }],
  };

  window.claude = { use: async name => {
    const s = await ready;
    if (name === "db") return s ? db : null;
    if (name === "user") return s ? user : null;
    if (name === "sample") return s && CFG.workerUrl ? sample : null;
    if (name === "downloads") return downloads;
    if (name === "mcp") return s && CFG.workerUrl ? mcp : null;
    return null;
  } };
})();
