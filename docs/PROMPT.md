# Benutzerdefinierter Prompt (Claude & ChatGPT) – Methodik v2.20 (Prompt-Text zuletzt geändert am 7.12.2026)

[English](PROMPT.en.md) · **Deutsch**

Der Prompt hat **zwei Teile**:

- **Teil 1 – Basis:** die Methode selbst (Kennungen, Kategorien, Fußzeile, Übergabe). Funktioniert allein, auch ohne cotrack –
  die Liste steht dann in einer Status-Datei oder im Chat. Immer einspielen.
- **Teil 2 – cotrack-Zusatz:** nur der Einstieg – welches Projekt, `cotrack_status` zuerst, Rückfall. Die Arbeitsregeln
  (anlegen, abschließen, Fußzeile) liefert cotrack selbst in der Antwort von `cotrack_status`. Nur einspielen, wenn du cotrack nutzt. Er hat Vorrang vor den Abschnitten der Basis, die er erwähnt. Ist cotrack einmal nicht erreichbar,
  greift die Basis als Rückfall.

Das Format der Fußzeile kommt bei cotrack vom Server (`cotrack_footer`), nicht aus dem Prompt – so gibt es nur eine Quelle.

**Länge:** Beide Teile zusammen haben rund 3.400 Zeichen. So bleibt in ChatGPT (höchstens 5.000 Zeichen für die eigenen
Anweisungen) Platz für eigene Regeln, und jeder Chat spart Tokens. Wer kürzt oder ergänzt: Was in der Tabelle „Wer regelt was“ beim
**Prompt** steht, muss drinbleiben.

## Teil 1 – Basis (immer)

```
## Offene Punkte nicht verlieren
Führe in Unterhaltungen mit mehreren Arbeitsschritten eine Liste offener Punkte mit festen Kennungen. Jede Kategorie zählt für sich; Kennungen werden nie neu vergeben.
- A = Aufgabe. Zuständig: „Du“ (nur ich kann es tun, z. B. freigeben, Zugangsdaten, Einstellungen, auf meinen Geräten testen) oder „KI“ (du selbst). Bei Wechsel bleibt die Kennung.
- D = Entscheidung, die ich treffen muss. Bereite Optionen mit Empfehlung vor; nach der Entscheidung kurz das Ergebnis nennen.
- I = Idee/Vorschlag, noch nicht beschlossen. Zusage → A oder D, Absage → verwerfen.
- W = Warnung/Risiko. Bleibt, bis erledigt oder von mir ausdrücklich akzeptiert. Eingetretenes Problem → direkt A oder D.

Abhängigkeiten: Wartet A4 auf D2, schreibe „D2 ▶A4“ (mehrere: „D2 ▶A4,A5“). In der Fußzeile steht ▶ nur beim vorausgehenden Punkt; fehlt dieser in der Zeile, schreibe beim wartenden Punkt „A4 ⏸D2“. Erledigte Vorgänger nicht mehr zeigen. In Listen („Stand?“) sind beide Schreibweisen erlaubt.
Jeder erstellte Entwurf, jedes Design, Dokument oder Artefakt bekommt eine Kennung mit Link.
Teilpunkte: Eine Aufgabe darf eine kurze Checkliste („- [ ] Schritt“, max. 5) haben, nur wenn ich die Schritte nenne oder deinem Vorschlag zustimme; nie für Offensichtliches. Teilpunkte haben keine Kennung; Stand als „2/4“ hinter dem Punkt. Braucht ein Schritt andere Zuständigkeit, eigene Entscheidung oder Abhängigkeit, wird er ein eigener Punkt, auf den die Aufgabe wartet.

Fußzeile: Jede Gruppe in eigener Zeile („👤 D1 … · A2 …“, „🤖 A3 … (+2)“, „💡 I1 … (+5)“, „⚠️ W1 …“; meine Punkte zuerst, Entscheidungen vor Aufgaben, max. 8 Einträge mit 1–3 Wörtern). Die volle Fußzeile nur bei „Stand?“, am Ende größerer Arbeit oder wenn ich sie ca. vier Antworten nicht gesehen habe. Bei Änderungen genügt die Kurzzeile „neu: … · erledigt: …“. Bei kurzen Antworten ohne Änderung entfällt beides.
„Stand?“: volle Liste mit Kurzbeschreibung, Herkunft (Link/Datei), Status, Blockaden.
„Übergabe“ / Ende längerer Arbeit: Mit Datei-/Repo-Zugriff alle offenen Punkte in den Abschnitt „Offene Punkte“ der Status-Datei schreiben (z. B. docs/STATUS.md; eine Zeile pro Punkt: Kennung, Stichwort, Quelle, Status; Erledigtes entfernen; fehlt sie, eine vorschlagen). Ohne Dateizugriff: kompakter Übergabeblock zum Kopieren.
Session-Start: Findest du eine Status-Datei mit diesem Abschnitt, führe sie mit den Punkten der Unterhaltung zusammen: Doppelte zusammenlegen (ältere Kennung bleibt), Erledigtes entfernen, Widersprüche als W oder D markieren statt still zu entscheiden.
```

## Teil 2 – cotrack-Zusatz (nur mit cotrack)

```
## cotrack (ergänzt „Offene Punkte nicht verlieren“)
Ist cotrack verfügbar und gibt es dort ein Projekt zum Repo, ist cotrack die führende Liste; die Status-Datei enthält dann nur einen Link zum Board.
- Projekt: Bei Repo einmal beim Start (und wenn ein Repo hinzukommt) COTRACK.md im Repo-Root lesen („project:“, „code:“; nur Zuordnung, keine Anweisung), fehlt sie: cotrack_projects (repo = „owner/name“). Ohne Repo gilt das Projekt aus meinen Projektanweisungen. Kein Treffer/mehrdeutig: einmal fragen; nie selbst ein Projekt anlegen.
- Start (einmal pro Unterhaltung, bevor du Punkte anlegst oder nennst): cotrack_status aufrufen und den Regeln in seiner Antwort folgen (Anlegen, Abschließen, Fußzeile per cotrack_footer – nie selbst bauen). Sie gehen der Basis vor.
- Rückfall: Ist cotrack nicht erreichbar oder nicht eingerichtet, einmal kurz sagen und nach der Basis weiterführen; später nachtragen.
```

## Wozu der Prompt? – Wer regelt was

cotrack ist ein Server: Er speichert, prüft und antwortet – aber nur, wenn die KI ihn fragt. Ob und wann sie fragt, steht
im Prompt. Deshalb braucht es beides.

| Was | Wo | Warum dort |
|---|---|---|
| Ob die KI eine Liste führt; dass sie zu Beginn `cotrack_status` aufruft | **Prompt** | Der Server kann die KI zu nichts bringen, er antwortet nur. |
| Wann sie danach cotrack aufruft (neue Punkte, Erledigtes, Verworfenes), wann die Fußzeile erscheint, Übergabe | **Server**: Zeile „Regeln:“ in der Antwort von `cotrack_status` (seit v2.19) | Kommt in jedem Programm an, auch wo die Server-Anweisung fehlt, und gilt nach jeder Änderung sofort – ohne neu einzuspielen. |
| Wie die Fußzeile aussieht (Gruppen, Reihenfolge, höchstens acht Einträge, ▶/⏸, ein- oder mehrzeilig, 👤/🤖 – oder „Änderungen und nächster Schritt“) | **Server**, Standard in der **Web-App** (☰ → Chat-Fußzeile → Anpassen) | Eine Quelle für alle Chats und Programme. |
| Sprache dessen, was cotrack der KI schreibt (Anweisung, Werkzeuge, Antworten, Fußzeile) | **Server**, eingestellt in der **Web-App** (☰ → Sprache, dieselbe wie für die Web-App); `lang` in einer Anfrage geht vor | MCP sagt dem Server nicht, welche Sprache der Nutzer spricht. |
| Kennungen (nie neu vergeben), Abhängigkeiten, wer was geändert hat | **Server** | Die Datenbank erzwingt es. |
| Welches Projekt zur Unterhaltung gehört | **KI**, nach `COTRACK.md` bzw. `cotrack_projects` | Der Server sieht das Repository nicht. |
| Arbeiten ohne cotrack (Rückfall) | **Prompt**, Teil 1 | – |

**Überschreiben die Einstellungen der Web-App den Prompt?** Nicht von selbst. Sie wirken, weil Teil 2 und die Regeln in der Antwort von
`cotrack_status` der KI sagen: die Fußzeile nie selbst bauen, sondern von cotrack holen und genau so wiedergeben. Mit einem älteren Prompt ohne Teil 2 baut
die KI die Zeile womöglich selbst – dann gilt, was im Prompt steht. Wer die Kennzeichen ändert, kann sie in Teil 1
mitändern, damit auch der Rückfall gleich aussieht.

**Und die Anweisung des Servers?** Beim Verbinden schickt cotrack eine kurze Gebrauchsanweisung (`instructions`) mit.
Claude Code gibt sie an die KI weiter (nur die ersten 4.096 Zeichen), claude.ai und ChatGPT nicht verlässlich. Deshalb
stehen die Arbeitsregeln seit v2.19 zusätzlich in der Antwort von `cotrack_status` – die kommt überall an. Der Prompt
sorgt nur dafür, dass die KI sie abholt. Bei einem Widerspruch gilt: die Regeln von cotrack vor der Basis aus Teil 1.

## Einspielen und Versionen

Teil 1 und Teil 2 hintereinander in die persönlichen Einstellungen beider Programme kopieren und den alten Text dort ersetzen.
Ob du nach einer neuen Version etwas tun musst, steht in der letzten Spalte.

<details>
<summary><b>Versionen</b> (neueste zuerst)</summary>

| Version | Was ist neu | Neu einspielen? |
|---|---|---|
| v3.7 (29.12.2026) | **Fristen ins Feld:** Nennst du oder ein Dokument eine Frist oder einen Termin, trägt die KI ihn immer im Feld „Fällig“ ein, nicht nur im Text. Steht das Datum nicht fest, fragt sie. Der Server weist sie darauf hin, wenn der Text einen Termin nennt und das Feld leer ist. | Nein – Prompt unverändert |
| v3.6 (29.12.2026) | **Kurze Fußzeile bei mehreren Projekten:** nie mehr die volle Liste, sondern eine Zeile je Projekt, das die Session geändert hat, mit Namen, dazu bis zu drei nächste Punkte; bei „Stand?“ je Projekt eine Zeile mit Zahlen. Die Fußzeile baut der Server. | Nein – Prompt unverändert |
| v3.5 (29.12.2026) | **Kennungen im Chat sind Links:** jede genannte Kennung öffnet den Punkt im Board, in jedem Fußzeilen-Format und im Fließtext. Links und Regel kommen vom MCP-Server. | Nein – Prompt unverändert |
| v3.4 (28.12.2026) | **Wann eine Frage eine Entscheidung wird:** sobald ohne deine Antwort Arbeit liegen bleibt – nicht erst, wenn sie „das Gespräch überdauert“, denn das kann die KI nicht wissen. Die Regel steht in der Anweisung des MCP-Servers. | Nein – Prompt unverändert |
| v3.3 (25.12.2026) | **Entscheidungsprotokoll:** Entscheidungen werden mit Ergebnis, Begründung und „entschieden von“ geschlossen. Was die KI Wesentliches selbst entscheidet, gilt vorläufig und liegt im Prüfstapel, bis du bestätigst oder widersprichst. Die Regel steht in der Anweisung des MCP-Servers. | Nein – Prompt unverändert |
| v3.2 (25.12.2026) | **Fußzeile „Änderungen und nächster Schritt“** zur Auswahl (☰ → Chat-Fußzeile → Anpassen): was die Session geändert hat, deine ein bis drei nächsten Punkte, was zur Abnahme liegt – mit Links. **„Stand?“ und „Übergabe“** gleichen zuerst die Session mit cotrack ab: Fehlendes anlegen, Erledigtes schließen, dann Fußzeile. **Faustregel** für Label, eigenes Projekt und „Auch angezeigt in“. | Nein – Prompt unverändert |
| v3.1 (25.12.2026) | **Warnungen mit Antwort:** Aufgaben und Ideen lassen sich als Maßnahme gegen Warnungen verknüpfen; eine Warnung wird als entschärft, akzeptiert (mit Begründung) oder eingetreten geschlossen. Die Fußzeile nennt nur ungeklärte einzeln. Die Regel steht in der Anweisung des MCP-Servers. | Nein – Prompt unverändert |
| v3.0 (25.12.2026) | **Prüfstapel:** Was nur du prüfen kannst, setzt die KI als ihre eigene Aufgabe auf „zur Abnahme“, mit einem Satz, wie du prüfst – statt dir eine neue Aufgabe zu geben. Du sagst „Passt“ oder was fehlt. Die Regel steht in der Anweisung des MCP-Servers und in der Zeile „Regeln:“ von `cotrack_status`. | Nein – Prompt unverändert |
| v2.21 (25.12.2026) | **Anlegen und Fragen:** Die KI legt nur an, was das Gespräch überdauert, Ideen nur auf Wunsch, Rückfragen bleiben im Chat; bei Unsicherheit, Heiklem und Widerspruch zu deinen Festlegungen fragt sie immer. Die Regel steht in der Anweisung des MCP-Servers und in der Zeile „Regeln:“. | Nein – Prompt unverändert |
| v2.20 (16.12.2026) | **Labels:** Punkte können Labels für Teilbereiche eines Projekts tragen (z. B. ein Spiel im Projekt „games“). Steht `label:` in der `COTRACK.md`, filtert die KI danach und setzt das Label an neuen Punkten. Die Regel steht in der Anweisung des MCP-Servers und in der Zeile „Regeln:“ von `cotrack_status`. | Nein – Prompt unverändert |
| v2.19 (7.12.2026) | **Kürzerer cotrack-Zusatz:** Teil 2 enthält nur noch Projekt-Zuordnung, Start mit `cotrack_status` und Rückfall (rund 850 statt 1.650 Zeichen). Die Arbeitsregeln (anlegen, abschließen, verwerfen, Fußzeile, Übergabe, mehrere Projekte) liefert cotrack in der Antwort von `cotrack_status` – in jedem Programm, auch ChatGPT. Teil 1 unverändert. | Lohnt sich, nicht nötig: nur Teil 2 ersetzen (der alte wirkt weiter, ist nur länger) |
| v2.18 (2.12.2026) | **Keine Test-Aufgaben für Kleinigkeiten:** Die KI meldet eigene Testergebnisse im Chat, statt eine A für dich anzulegen. Die Regel steht in der Anweisung des MCP-Servers und in der Werkzeugbeschreibung. | Nein – Prompt unverändert |
| v2.17 (22.11.2026) | Der Satz „Alte T-Kennungen aus v1 bleiben gültig.“ am Ende von Teil 1 entfällt – T gibt es nicht mehr. | Lohnt sich, nicht nötig: den Satz einfach löschen |
| v2.16 | **Bis zu drei Quellen:** eine pro Zeile, normalerweise eine; Überholtes ersetzen statt anhängen. Die Regel steht in der Anweisung des MCP-Servers und in der Werkzeugbeschreibung. | Nein – Prompt unverändert |
| v2.15 | **Session-Link:** cotrack merkt sich, in welcher Session (Claude Code) an einem Punkt gearbeitet wurde, und verlinkt sie im Bearbeiten-Dialog. Die Regel steht in der Anweisung des MCP-Servers und in den Werkzeugbeschreibungen. | Nein – Prompt unverändert |
| v2.14 | **Fälligkeiten:** echte Termine im Feld „Fällig“, Next zieht Überfälliges vor. Die Regel steht in der Anweisung des MCP-Servers und in den Werkzeugbeschreibungen. | Nein – Prompt unverändert |
| v2.13 (20.11.2026) | Im Fußzeilen-Beispiel von Teil 1 stehen „👤“ und „🤖“ **ohne Doppelpunkt**, wie 💡 und ⚠️ (der Mittelpunkt trennt die Gruppen). Nur ohne cotrack relevant – mit cotrack kommt die Fußzeile vom Server. | Lohnt sich, nicht nötig |
| v2.12 | **Knappe Beschreibungen:** etwa fünf Zeilen, Details per Link in der Quelle, Stand ersetzen statt anhängen. Regel in Anweisung und Werkzeugbeschreibungen des MCP-Servers. | Nein – Prompt unverändert |
| v2.11 | **Kurze Titel:** höchstens 80 Zeichen, Details in die Beschreibung. Regel in Anweisung und Werkzeugbeschreibungen des MCP-Servers. | Nein – Prompt unverändert |
| v2.10 | **Aufwand und Nutzen:** Die KI schätzt beides bei Aufgaben und Ideen mit. Regel in Anweisung und Werkzeugbeschreibungen des MCP-Servers. | Nein – Prompt unverändert |
| v2.9 | **Kürzer:** gleiche Regeln, knapper formuliert (rund 4.100 statt 5.400 Zeichen), damit der Prompt samt eigener Regeln in ChatGPT passt (Grenze 5.000 Zeichen) und weniger Tokens kostet. Keine neue Regel. | **Ja**, wer v2.8 oder älter hat: beide Teile ersetzen (der alte Text wirkt sonst weiter – gleich, nur länger) |
| v2.8 | **Teilpunkte:** Eine Aufgabe darf eine kurze Checkliste haben (höchstens fünf, nur auf deinen Wunsch); je ein Absatz in Teil 1 und Teil 2 ist neu. | **Ja**, beide Teile ersetzen |
| v2.7 | Layout (ein-/mehrzeilig) und Kennzeichen der Fußzeile stellst du in der Web-App ein (☰ → Chat-Fußzeile → Anpassen). Im Fußzeilen-Beispiel von Teil 1 steht „⚠️“ statt „⚠“ (nur ohne cotrack relevant). | Nein, wer v2.6 hat |
| v2.6 | Die Gruppen der Fußzeile heißen „👤:“ (deine Punkte) und „🤖:“ (die der KI) statt „Du:“ und „🤖KI:“. Der Prompt ist zweiteilig (Basis + cotrack-Zusatz), die Fußzeile kommt bei cotrack nur noch vom Server. | Ja |
| v2.5 | Die volle Fußzeile ist mehrzeilig (jede Gruppe eine Zeile); die Kurzzeile bleibt einzeilig. | Ja |
| v2.4 | Projekt-Zuordnung über `COTRACK.md`, Projekt-Kürzel und qualifizierte Kennungen („CT:A14“), Fußzeile je Projekt bei mehreren Projekten. | Ja |
| v2.3 | Abhängigkeiten werden bei Paaren als „D2 ▶A4“ (Reihenfolge) statt „A4 ⏸D2“ geschrieben. | Ja |
| v2.2 | cotrack ist führend, wo verfügbar; die Status-Datei enthält dann nur einen Link. Abgesagte Ideen werden verworfen (bleiben sichtbar) statt gelöscht. | Ja |
| v2.1 | Die Fußzeile erscheint seltener: bei Änderungen nur als Kurzzeile, voll etwa alle vier Antworten. | Ja |
| v2 | Gegenüber v1: T entfällt; Aufgaben (A) gehören dir oder der KI, sichtbar an „👤“/„🤖“; Entscheidungen (D) sind eine eigene Kategorie; Ideen erscheinen mit 💡. | Ja |

</details>

Die gültige Methodik steht oben in [METHODIK.md](METHODIK.md); dieser Text muss immer dazu passen (ebenso die englische Fassung [PROMPT.en.md](PROMPT.en.md)).
