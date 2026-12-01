# Test-Team für PlanFlink

Feste Rollen für automatische Prüf-Agenten. Jede Datei beschreibt Blickwinkel und Prüfliste einer Rolle.
Die Agenten ändern keinen Code, sondern berichten Funde; behoben wird zentral, danach prüft die jeweilige Rolle nach.

| Datei | Rolle |
|---|---|
| erika.md | Erika, 74 – Einsteigerin ohne Technik-Erfahrung |
| lena.md | Lena – berufstätige Mutter, Familienalltag |
| max.md | Max – Technik-Tester |
| dr-daten.md | Dr. Daten – Sicherheitschef: Datenschutz & Sicherheit |
| sophie-ux.md | Sophie, 36 – UX-Designerin: Gestaltung, Einheitlichkeit, Texte |
| google-pruefer.md | Google-Prüfer – Blick der Google-OAuth-Prüfung |
| bernd.md | Bernd, 56 – der Nörgler: Benutzbarkeit aus Sicht eines Skeptikers |

Testwerkzeug: `tools/test/harness.js` (Playwright, alles gemockt – Supabase, Google, KI-Worker), Regressionstest `tools/test/qa.js`. Vorher bauen: `bash src/build-app.sh <repo>`.

Gemeinsame Regeln für alle Rollen:
- Nur fiktive Namen und Testdaten verwenden, keine echten Personen.
- Keine Quelldateien ändern; eigene Testskripte und Screenshots nur im Arbeitsordner.
- Bericht: Funde nach Dringlichkeit (hoch / mittel / niedrig), je mit Ort (Datei/Ansicht), Nachstellweg, Beleg (Testausgabe oder Screenshot) und einem konkreten Verbesserungsvorschlag (Wortlaut, wenn es um Texte geht).
- Handy (z. B. Pixel 7, iPhone 13) und Desktop (1440×900) prüfen, Screenshots auch wirklich ansehen.
- Was gut funktioniert, kurz bestätigen – aber der Schwerpunkt liegt auf dem, was hakt.
