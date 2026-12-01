# Testwerkzeug

- `harness.js` – `setup(opt)` startet Chromium (Pixel 7, `{desk:true}` = 1440×900) mit der gebauten App unter `https://app.test/app/`, angemeldet als Testnutzer `9999`. Gemockt: Supabase (`fake-supabase.js`), Google Kalender, KI-Worker (`S.ai = async body => ({ value, text })`), Dateien, Ortssuche. Rückgabe: `{ b, ctx, p, errs, S, shot, txt, ovf }`.
- App-Funktionen sind im Browser global erreichbar (z. B. `COLL("events").add(plain({...}))`, `showEvent(findOcc(id, "2026-12-14"))`, `switchEntry("form")`).
- Skript-Aufruf: `node mein-test.js <repo> <ausgabeordner>`; Screenshots landen im Ausgabeordner.
- `qa.js` – kurzer Regressionstest, Ende „Fehler: []“ = gut.
- Nur erfundene Namen und Daten verwenden.
