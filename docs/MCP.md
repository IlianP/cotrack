# cotrack als MCP-Server

[English](MCP.en.md) · **Deutsch**

## Was ist MCP?

Das **Model Context Protocol** ist eine Steckdose für KI-Assistenten. Ein MCP-Server beschreibt eine Handvoll
**Werkzeuge** (Name, Zweck, Parameter). Claude, ChatGPT & Co. lesen diese Beschreibungen und rufen die Werkzeuge
selbstständig auf, wenn es passt – ohne dass jemand `curl`-Befehle schreiben muss.

Technisch sind das nur JSON-Nachrichten (JSON-RPC 2.0), die per HTTP an **eine** Adresse geschickt werden:

| Schritt | Nachricht des KI-Clients | Antwort von cotrack |
|---|---|---|
| 1. Handschlag | `initialize` | Protokollversion, Name, kurze Gebrauchsanweisung (`instructions`) |
| 2. Werkzeugliste | `tools/list` | die Werkzeuge unten, mit Parametern |
| 3. Benutzung | `tools/call` mit Name + Argumenten | kurzer Text, z. B. `A11 angelegt: …` |

Der ganze Server steht in [`src/mcp.js`](../src/mcp.js) (ohne Bibliothek, gut lesbar).

## Werkzeuge

| Werkzeug | Zweck | liest/schreibt |
|---|---|---|
| `cotrack_projects` | Projekte (Slug, Kürzel, Repositories) mit Anzahl offener Punkte; mit `repo` nur das Projekt zu diesem Repository (ein Projekt kann mehrere haben), mit `archived` auch archivierte | liest |
| `cotrack_project_create` | Projekt anlegen, mit deinem Slug und Kürzel (nur auf deinen Wunsch) | schreibt |
| `cotrack_project_update` | Projekt umbenennen, Repositories setzen (`repo`: ein oder mehrere `owner/name`, durch Komma, das erste ist das Haupt-Repository; ersetzt die ganze Liste – auch bei `cotrack_project_create`), Kürzel nachtragen, archivieren oder zurückholen (`archived`) | schreibt |
| `cotrack_status` | Session-Start: Fußzeile + offene Punkte + Stand-Nummer; 📝 = Punkt hat eine Beschreibung; `[zur Abnahme]` = du prüfst; `[vorläufig]` = von der KI entschieden, von dir noch nicht bestätigt; `= …` = das Ergebnis; `↩` = Nacharbeit, was fehlt; `🛡` = Maßnahme (an einer Warnung ihre Maßnahmen, an A/I die Warnungen); akzeptierte Warnungen mit erreichtem Prüftermin nennt eine eigene Zeile; `#name` = Label; Punkte anderer Projekte, die hier mit angezeigt werden, stehen mit Kürzel da („FIN:W3“); hat das Projekt Labels, nennt eine Zeile „Labels:“ sie mit der Zahl offener Punkte; die Zeile „Links:“ zeigt der KI, wie sie Kennungen im Chat verlinkt; `label` = nur Punkte mit diesem Label | liest |
| `cotrack_list` | gefilterte Liste (Status, Kategorie, Zuständigkeit, `label`, Suche – `q` sucht auch in Labels, Ergebnis und Begründung, „#puz“ nur in Labels) | liest |
| `cotrack_get` | ein Punkt mit Beschreibung, Labels, Fälligkeit, Session-Link und dem Link, der ihn in der Web-App öffnet | liest |
| `cotrack_add` | neuen Punkt anlegen – kurzer Titel (höchstens 80 Zeichen), knappe Beschreibung (etwa fünf Zeilen, Details per Link in `source` – normalerweise eine Quelle, bis zu 3, eine pro Zeile); ab 100 Zeichen Titel bzw. 600 Zeichen Beschreibung antwortet der Server mit einem Hinweis; bei A und I mit geschätztem Aufwand (`effort` XS–XL) und Nutzen (`benefit` low/medium/high); `due` = echter Termin (JJJJ-MM-TT), immer gesetzt, wenn einer genannt ist, nie geschätzt – nennt nur der Text einen, weist die Antwort darauf hin; `session` = Adresse der eigenen Session, bei jeder Änderung, wenn die KI sie kennt (Claude Code), nie geraten – auch bei `cotrack_update` und `cotrack_convert`; ändert die KI ohne `session` einen Punkt, der zuletzt in Claude Code bearbeitet wurde, erinnert die Antwort daran; die Herkunft (welcher Client, z. B. „über claude.ai“) erfasst der Server selbst – aus dem `clientInfo` der Verbindung und dem Namen der OAuth-Registrierung, bei festen Tokens „unbekannt“ | schreibt |
| `cotrack_update` | ändern, abschließen (`done`), verwerfen (`dropped`), zur Abnahme geben (`review` mit `review_note`); eine Warnung mit Ausgang schließen (`resolution`, `result`); eine Entscheidung mit `result`, `rationale` und `decided_by` schließen, mit `confirmed` als bestätigt vermerken; `mitigates` = Warnungen, gegen die eine A/I hilft (auch bei `cotrack_add`); `check`/`uncheck` hakt Teilpunkte einer Aufgabe ab; `effort`/`benefit` ändern; `due` setzen oder löschen; `also_in` = weitere Projekte, in denen der Punkt mit angezeigt wird; `labels` = Labels des Punkts (ersetzt alle, leer löscht) – beides auch bei `cotrack_add` | schreibt |
| `cotrack_convert` | Idee zusagen → A oder D (Labels wandern immer mit, Aufwand und Nutzen in eine Aufgabe) | schreibt |
| `cotrack_footer` | nur die Fußzeile, jede Kennung als Markdown-Link auf den Punkt; mehrere Projekte (Komma) = kurze Form: mit `since` eine Zeile je Projekt, das diese Session geändert hat, plus bis zu drei nächste Punkte (nichts geändert = keine Fußzeile), ohne `since` je Projekt eine Zeile mit Zahlen – die volle Liste je Projekt nur mit `layout` = `multi` oder `single`; `delta` = nur „neu/zur Abnahme/erledigt“ seit `since` (Stand-Nummer aus `cotrack_status`, oder eine ISO-Zeit), `layout` = `multi` (je Gruppe eine Zeile), `single` oder `changes` (Änderungen dieser Session und die nächsten Schritte, mit Links); `session` = Adresse der eigenen Session, trennt bei `changes` und bei mehreren Projekten eigene Änderungen von fremden; ohne `layout` gilt die Einstellung in der Web-App (☰ → Chat-Fußzeile → Anpassen); `lang` = `de` oder `en`; `label` = nur Punkte mit diesem Label | liest |
| `cotrack_labels` | die Labels eines Projekts mit Zahl offener und aller Punkte; mit `from` und `to` ein Label bei allen Punkten umbenennen (ist `to` schon vergeben, werden beide zusammengelegt), mit `from` und leerem `to` überall entfernen – nur auf Wunsch des Nutzers | liest; mit `from` schreibt |
| `cotrack_changes` | nur Änderungen seit einer Stand-Nummer (spart Tokens in Folge-Sessions); mit denen der Punkte, die hier mit angezeigt werden oder über Projekte hinweg verknüpft sind | liest |

Bewusst **kein Löschen** per KI – Punkte werden mit `status: "dropped"` verworfen, Projekte archiviert, damit nichts verloren geht.
Slug und Kürzel eines Projekts sind fest: Kennungen wie „CT:A4“ in Chats und Dokumenten bleiben so gültig.

Überall, wo `project` verlangt wird, geht der **Slug oder das Kürzel** (`cotrack` oder `CT`). `cotrack_get`, `cotrack_update`
und `cotrack_convert` nehmen auch eine **qualifizierte Kennung** (`ref: "CT:A4"`); `project` darf dann fehlen.

**Über Projekte hinweg (Entscheidung D26):** Ein Punkt gehört genau einem Projekt. Mit `also_in` (z. B. `"IMM"`) erscheint er
zusätzlich in weiteren Projekten – in `cotrack_status`, `cotrack_list` und der Fußzeile, dort mit Kürzel („FIN:W3“); in
seinem eigenen Projekt zeigt `⇄IMM` die Mitanzeige. `waiting_on` nimmt Kennungen anderer Projekte (`"IMM:A2"`). Arbeitet
die KI gerade in IMM, darf sie bei `cotrack_update` für FIN:W3 `project: "IMM"` mitschicken, solange der Punkt dort angezeigt wird.

**Prüfstapel (Entscheidung D28):** Hat die KI geliefert und nur du kannst prüfen, setzt sie ihre eigene Aufgabe auf `status:
"review"` („zur Abnahme“) und schreibt in `review_note` einen Satz, wo und wie du prüfst – ohne ihn lehnt der Server ab. Gab
es noch keinen Punkt, legt `cotrack_add` mit `review_note` ihn gleich zur Abnahme an. Sagst du im Chat „Passt“, setzt sie ihn
auf `done`; sagst du, was fehlt, auf `open` mit `review_note` = was fehlt. `cotrack_list` mit `status: "review"` zeigt den Stapel.
Legt sie dir doch eine Aufgabe wie „PR #12 prüfen und mergen“ an, erinnert die Antwort daran.

**Warnungen (Entscheidung D28):** `mitigates: "W1"` an einer Aufgabe oder Idee macht sie zur Maßnahme gegen W1. Erledigt die KI
die letzte Maßnahme, trägt ihr die Antwort auf, dich zu fragen, ob W1 damit entschärft ist – geschlossen wird nichts von
selbst. `resolution` schließt die Warnung: `mitigated`, `occurred` oder `accepted`; akzeptieren darf die KI nur auf deine Ansage,
mit `result` (Begründung, Pflicht) und auf Wunsch `due` (wann erneut prüfen).

**Entscheidungen (Entscheidung D28):** `decided_by` (`user` oder `ai`) mit `result` und `rationale` schließt eine D; `cotrack_add` legt
damit eine schon getroffene an. Eine der KI braucht beide Texte und gilt vorläufig: Sie steht in `cotrack_status` als `[vorläufig]`,
zählt zu „☑ n prüfen“ und erscheint in `cotrack_list` mit `status: "review"`; die Antwort trägt der KI auf, sie dir zu nennen. Sagst du ja,
sendet sie `confirmed: true`; widersprichst du, wird sie wieder offen, bei dir, mit `review_note` = dein Einwand. Schließt die KI eine D ohne
`decided_by` (auch durch Umwandeln), gilt sie als ihre, also vorläufig; die Antwort bittet um das Ergebnis und wer entschieden hat.
`decided_by: "user"` gilt nur, wenn du es gesagt hast: Die Antwort erinnert daran, der Eintrag trägt „laut KI“. Ändert die KI Ergebnis
oder Begründung einer Entscheidung von dir, muss sie `decided_by` mitsenden, sonst lehnt der Server ab (`missing_field`).

**Labels (Entscheidung D48):** Labels gliedern ein Projekt in Teilbereiche, z. B. die Spiele im Projekt „games“. `labels`
bei `cotrack_add`/`cotrack_update` setzt sie (durch Komma, höchstens 5, klein, ohne „#“), `label` filtert `cotrack_status`,
`cotrack_list` und `cotrack_footer` (mehrere durch Komma: Punkte mit einem davon). Steht in der `COTRACK.md` eine Zeile
`label:`, gibt die KI dieses Label dort mit und setzt es an neuen Punkten; sonst nutzt sie vorhandene Labels und legt ein
neues nur bei Bedarf an. Ist ein Label neu im Projekt und ähnelt einem vorhandenen („puzzles“ neben „puzzle“), sagt
die Antwort das; ein ganz neues Label in einem Projekt, das schon Labels hat, bekommt einen Hinweis mit den vorhandenen.

## Sprache

Der Server spricht Deutsch oder Englisch – Gebrauchsanweisung (`instructions`), Werkzeugbeschreibungen, Antworten und
Fehlermeldungen. MCP verrät dem Server nicht, welche Sprache der Nutzer spricht; deshalb stellst du sie einmal für deine
Installation ein: in der Web-App ☰ → **Sprache** (`DE` / `EN`) – dieselbe Einstellung wie die Sprache der Web-App, auf allen
Geräten. Sie gilt ab der nächsten Anfrage für jede verbundene KI; ohne Wahl („Auto“) bekommt die KI Deutsch.

Ausnahme: `cotrack_footer` hat ein eigenes `lang` – für ein Gespräch in der anderen Sprache (`neu / erledigt` bzw.
`new / done`). Der englische Prompt ([PROMPT.en.md](PROMPT.en.md)) setzt immer `lang "en"`.

Dieselbe Einstellung ist auch der Standard für die Textantworten der API (`format=text`, `status.md`, Fußzeile); auch dort
geht ein `lang=de|en` in der Anfrage vor. Titel von Punkten bleiben, wie du sie geschrieben hast.

## Welches Projekt gehört zur Unterhaltung?

Das entscheidet die KI, nicht der Server: Der MCP-Server sieht nicht, welches Repository an der Unterhaltung hängt.
Damit das zuverlässig klappt, greifen drei Ebenen ineinander:

1. **`instructions` des Servers** – cotrack schickt beim Verbinden eine Gebrauchsanweisung mit, die die Zuordnung beschreibt
   (`COTRACK.md` lesen, sonst `cotrack_projects` mit `repo`, sonst nachfragen). Clients, die sie weiterreichen (Claude Code tut das),
   brauchen nichts weiter.
2. **Benutzerdefinierter Prompt** ([PROMPT.md](PROMPT.md): Teil 1 Basis + Teil 2 cotrack-Zusatz) – gilt in allen Chats, auch wo ein Client die Server-Anweisung
   nicht anzeigt (claude.ai, ChatGPT). Seit v2.19 regelt er nur den Einstieg; die Arbeitsregeln kommen mit der Antwort von `cotrack_status`. Warum es ihn neben dem Server braucht und wer was regelt:
   [PROMPT.md → Wozu der Prompt?](PROMPT.md#wozu-der-prompt--wer-regelt-was)
3. **Hinweis im Repository** (optional) – eine Zeile in `CLAUDE.md` bzw. `AGENTS.md`, z. B. „Offene Punkte: cotrack-Projekt siehe COTRACK.md“.
   Claude Code lädt diese Dateien von selbst; so klappt es auch ohne Prompt.

`COTRACK.md` im Repo-Root ist die Zuordnung (Vorlage im [README](../README.de.md#repository-zuordnung)). Fehlt sie, ist das Feld `repo`
des Projekts die Rückfalllösung; es darf mehrere Repositories nennen. Teilen sich mehrere Repositories ein Projekt, nennt
eine optionale Zeile `label:` den Teil, an dem das Repository arbeitet – die KI sieht und pflegt dann die Punkte mit diesem
Label (siehe Labels oben).

## Verbinden

`<deine-adresse>` ist die Adresse deiner cotrack-Installation, z. B. `https://cotrack.dein-name.workers.dev` – du bekommst sie
beim Einrichten ([SETUP.de.md](SETUP.de.md), Schritt 7). Noch keine Installation? Dann zuerst die Anleitung durchgehen.

Adresse: `<deine-adresse>/mcp`. Alle KI-Assistenten melden sich per **OAuth** an: Du bestätigst einmal mit deinem Token
(`TOKEN_USER`), der Assistent bekommt eigene Zugangsdaten, und seine Änderungen werden als „KI“ protokolliert.

**Claude Code:**
```bash
claude mcp add --transport http cotrack <deine-adresse>/mcp
```
Danach in Claude Code `/mcp` eingeben, `cotrack` wählen und anmelden; im Browser öffnet sich die Freigabeseite.

**Sonderfall ohne Browser** (Cloud-Sessions, Skripte, `curl`): Dort klappt die Anmeldung per Freigabeseite nicht. Dafür gibt es
einen zweiten, festen Token für KI-Werkzeuge:
1. Wert würfeln wie in [SETUP.de.md](SETUP.de.md), Schritt 6, und mit `npx wrangler secret put TOKEN_AI` hinterlegen.
2. Im Header mitschicken, z. B.
   `claude mcp add --transport http cotrack <deine-adresse>/mcp --header "Authorization: Bearer $COTRACK_TOKEN"`
   (mit `COTRACK_TOKEN` = dein `TOKEN_AI`).

Ohne `TOKEN_AI` funktioniert alles andere genauso; du kannst im Header auch `TOKEN_USER` schicken, dann werden die Änderungen
aber als „Du“ statt „KI“ protokolliert.

**claude.ai und ChatGPT** verbinden sich per **OAuth** – es steht kein Geheimnis in der URL:

1. Connector anlegen mit der URL `<deine-adresse>/mcp` (ohne Token).
   - **claude.ai:** Einstellungen → Connectors → „Benutzerdefinierten Connector hinzufügen“ → Name `cotrack`, URL wie oben.
     Felder für OAuth-Client-ID/-Secret leer lassen – die App registriert sich selbst.
   - **ChatGPT:** Einstellungen → Apps & Connectors → Erweitert → Entwicklermodus einschalten → „Erstellen“ →
     Name `cotrack`, URL wie oben, Authentifizierung **„OAuth“**.
2. Beim Verbinden öffnet sich die cotrack-Seite „cotrack verbinden“ (in der Sprache deines Browsers, Deutsch oder Englisch). Dort deinen **Nutzer-Token** eingeben (derselbe wie in
   der Web-App, nicht der KI-Token) und „Zugriff erlauben“ wählen.
3. Fertig. Die App bekommt einen Zugangstoken für eine Stunde, den sie selbst erneuert (bis zu 30 Tage ohne Nutzung).
   Änderungen über den Connector werden als „KI“ protokolliert. Trennen in der App beendet die Verbindung;
   in der Web-App zeigt ☰ → **Verbundene Apps** alle Verbindungen und trennt sie auch von dort (einzeln oder alle).

(Die Menünamen ändern sich bei beiden Apps gelegentlich.)

Die frühere Form mit Token in der URL (`<deine-adresse>/mcp/<Token>`) gibt es nicht mehr. Ein alter Connector mit dieser
URL bekommt „not_found“: löschen und wie oben neu anlegen.

### So funktioniert die Anmeldung (OAuth 2.1)

Umgesetzt ohne Bibliothek in [`src/oauth.js`](../src/oauth.js), wie es die MCP-Spezifikation vorsieht:

| Schritt | Adresse | Zweck |
|---|---|---|
| 1 | `POST /mcp` ohne Token | Antwort `401` mit `WWW-Authenticate`: Hinweis, wo die Anmeldung beschrieben ist |
| 2 | `/.well-known/oauth-protected-resource/mcp` | welcher Anmeldedienst `/mcp` schützt |
| 3 | `/.well-known/oauth-authorization-server` | wo sich Apps registrieren, anmelden und Tokens holen |
| 4 | `POST /register` | die App registriert sich selbst (Dynamic Client Registration) |
| 5 | `/authorize` | Freigabeseite: du bestätigst mit dem Nutzer-Token; Rückgabe eines Einmal-Codes (PKCE S256 Pflicht) |
| 6 | `POST /token` | Code → Zugangstoken (1 Stunde) + Erneuerungstoken (30 Tage, bei jeder Nutzung neu) |
| 7 | `POST /revoke` | Verbindung beenden |

Gespeichert werden nur Hashes der Tokens und Codes (Migration `0005_oauth.sql`). OAuth-Tokens gelten nur für `/mcp`,
nicht für die HTTP-API und nicht im Pfad. Die festen Tokens (`TOKEN_USER`, optional `TOKEN_AI`) im Header
funktionieren unverändert.

**Schutz der offenen Adressen.** `/register` und die Freigabeseite müssen ohne Token erreichbar sein, so verlangt es
MCP. Beide sind begrenzt (Migration `0012_oauth_limits.sql`): höchstens 10 Registrierungen pro Stunde je Adresse
(60 insgesamt) und höchstens 10 falsche Nutzer-Tokens in 10 Minuten je Adresse (200 insgesamt); danach antwortet
cotrack mit `429` und nennt die Wartezeit. Bestehende Verbindungen laufen weiter. Registrierte Apps, die sich nie
verbunden haben, werden nach einer Woche entfernt. Gespeichert wird dafür nur ein gekürzter Hash der Adresse, bis das
Zeitfenster abgelaufen ist.

**Verbundene Apps.** `GET /api/oauth/connections` (nur mit `TOKEN_USER`) listet die Verbindungen, die noch gelten;
`DELETE /api/oauth/connections/<id>` beendet eine, `DELETE /api/oauth/connections` alle. Ein neuer `TOKEN_USER`
beendet bestehende Verbindungen nicht – dafür „Alle trennen“.

## Selbst ausprobieren

```bash
curl -s "<deine-adresse>/mcp" \
  -H "Authorization: Bearer $COTRACK_TOKEN" -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"cotrack_status","arguments":{"project":"cotrack"}}}'
```
