# PlanFlink-Kasten im Agenten-Büro

Zeigt im Privathaus des Büros (Raum „Kalender“) die eigenen PlanFlink-Termine für heute und die nächsten 7 Tage. **Nur lesen.** Neue Termine werden weiter in PlanFlink angelegt.

## Woher die Termine kommen

- PlanFlink speichert Termine in Supabase (`vhwajjbrpibdurlovrrz`), Tabelle `public.docs`, Sammlung `coll = 'events'`, eine Zeile pro Termin und Nutzer (`user_id`). Siehe `supabase/schema.sql`.
- Es gibt keine eigene Termin-Tabelle, darum ist sie in der Tabellenliste nicht zu finden.
- **Nur Termine:** Die Erinnerungen in PlanFlink werden im Browser aus den Terminen berechnet und nicht gespeichert. Die Arten `contact` (Kontakt halten), `deadline` (Fristen) und `info` (Hinweise) sind wie Erinnerungen und bleiben draußen.
- Wiederholungen (jährlich, wöchentlich, alle N Wochen/Monate, n-ter Wochentag) werden im Kasten so aufgelöst wie in PlanFlink.
- **Nicht dabei:** Termine, die PlanFlink nur live aus Google Kalender anzeigt. Die holt die App im Browser mit dem Google-Login, sie liegen nicht in der Datenbank.

## Wie der Zugriff geregelt ist (Marek)

| Punkt | Regelung |
|---|---|
| Schlüssel | Keiner im Browser. Das Büro fragt über den Supabase-Connector von claude.ai mit Peters eigener Anmeldung; der Token bleibt bei claude.ai. |
| Wer sieht es | Das Büro-Artifact ist privat (nur Peter). Andere Betrachter bekommen keinen Connector (`null`). |
| Welches Konto | Feste Nutzer-ID im Büro (`PF_UID`, nicht im Repo). Die Abfrage filtert `user_id = PF_UID` und `coll = 'events'`. |
| Nur lesen | Eine feste `SELECT`-Abfrage, nur geprüfte Datumswerte (JJJJ-MM-TT) und eine geprüfte UUID werden eingesetzt. Nichts wird geschrieben. |
| Felder | Nur Titel, Art, Datum, Uhrzeit, Wiederholung, Ort, Geburtsjahr. Keine Notizen, Dateien, Packlisten oder Freigaben. |
| Rest-Risiko | Der Supabase-Connector selbst darf mehr als lesen (das gilt schon für die Datenleitungen im Büro). Technisch auf „nur lesen, nur ein Konto“ begrenzen ginge über eine eigene Datenbank-Funktion mit eigener Rolle. Das wäre eine Datenbank-Änderung, also nur nach Peters Ja. |

## Einbau

`planflink-kasten.js` kommt in das Haupt-Skript des Büros (vor dem Klick-Handler `data-privgo`). Der Raum „Kalender“ zeigt dann `<div id="pf-box">` und ruft `pfLoad()`. `PF_UID` wird im Büro auf Peters PlanFlink-Nutzer-ID gesetzt. Das Büro nutzt die vorhandenen Helfer `srcSql`, `esc` und `MCP` (Supabase-Connector `execute_sql`, schon freigegeben).

## Block „Offene Aufgaben“ (`aufgaben-kasten.js`)

Steht im Raum „Kalender“ unter den Terminen: zuerst überfällige (rot), dann heute und die nächsten 7 Tage. Nur lesen, abgehakt wird in PlanFlink. Es gelten dieselben Zugriffsregeln wie oben, mit `coll = 'tasks'`; gelesen werden nur Titel und Fälligkeit.

- `done`: erledigt. `state`: normalerweise leer, `"no"` = abgelehnter Aufgaben-Vorschlag, bleibt nur gespeichert, damit er nicht wiederkommt. Beides zählt nicht als offen.
- `fixed`: wird beim Anlegen immer auf `true` gesetzt und in der App nirgends ausgewertet. Für den Block ohne Bedeutung.
- Ohne Datum: eingeklappt unter „Irgendwann“. `PF_TK_OHNE = false` lässt sie weg.
- Aufgaben, die später als in 7 Tagen fällig sind, werden nicht gezeigt.

Einbau: Datei nach `planflink-kasten.js` in das Haupt-Skript, Stil aus dem Kommentar am Dateiende in den `<style>`-Block. In `privSheet()` nach `<div id="pf-box" …>` ein `<div id="pf-tk" class="pf">${pfTkHtml()}</div>` ergänzen und neben `pfLoad()` auch `pfTkLoad()` rufen.

**Kleiner Fix am Termin-Kasten:** Ein mehrtägiger Termin mit Uhrzeit zeigte an den Folgetagen wieder die Startzeit (z. B. „12:00“). Jetzt steht dort „läuft · bis …“. Im Büro erst nach Peters Ja.

Beim Einbau den gelben Hinweis im Raum „Kalender“ anpassen, z. B. „Termine und offene Aufgaben, nur lesen. Google-Termine fehlen noch.“
