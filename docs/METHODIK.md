# Methodik: offene Punkte gemeinsam führen

[English](METHODOLOGY.md) · **Deutsch**

> Die Kennzeichen `👤` und `🤖` sind in jeder Sprache gleich. Nur die Kurzzeile unterscheidet sich: `neu: … · erledigt: …`
> (Deutsch) oder `new: … · done: …` (`lang=en`); ohne `lang` gilt die Sprache aus der Web-App (☰ → Sprache,
> dieselbe wie für die Web-App; ohne Wahl Deutsch). Sie bestimmt auch die Sprache der Anweisung, Werkzeugbeschreibungen und Antworten des Servers.
> Die Buchstaben A/D/I/W und die Kennungen sind sprachunabhängig.

## Gültig: Methodik v3.7 (Stand 29. Dezember 2026)

| Kürzel | Bedeutung | Fußzeile |
|---|---|---|
| **A** | Aufgabe – für dich (Du) oder die KI; Zuständigkeit kann wechseln, Kennung bleibt | unter „👤“ bzw. „🤖“ |
| **D** | Entscheidung – triffst du, die KI bereitet Optionen vor; Ergebnis, Begründung und wer entschieden hat werden festgehalten | unter „👤“, vor den Aufgaben |
| **I** | Idee – bei Zusage wird daraus A oder D, bei Absage „verworfen“ | 💡 |
| **W** | Warnung/Risiko – bleibt, bis sie eine Antwort hat: entschärft, ausdrücklich akzeptiert oder eingetreten (dann A/D) | ⚠️, einzeln nur ohne Maßnahme |

- **Nummerierung:** je Kategorie, nie neu vergeben.
- **Abhängigkeiten:** gespeichert wird nur „A4 wartet auf D2“. Angezeigt wird die Reihenfolge: **„D2 ▶A4“** (D2 zuerst, dann A4),
  bei mehreren „D2 ▶A4,A5“. In der Fußzeile steht ▶ bei Paaren nur am vorausgehenden Punkt; **„A4 ⏸D2“** nur, wenn D2 nicht
  in der Zeile steht. Erledigte Vorgänger verschwinden aus der Anzeige. Der Nachfolger wird berechnet, nicht gepflegt.
- **Teilpunkte (v2.8, Entscheidung D16):** Eine Aufgabe (A) darf eine kurze Checkliste haben – Zeilen `- [ ] Schritt` /
  `- [x] Schritt` in der Beschreibung. Teilpunkte bekommen **keine eigene Kennung**, keinen eigenen Status, keine Zuständigkeit
  und keine Abhängigkeit; angezeigt wird nur der Stand („A17 Post 2/4“ in der Fußzeile, ohne Klammern – „(+7)“ bleibt den
  ausgeblendeten Punkten vorbehalten). Leitplanken gegen Überzerlegung:
  - Sinnvoll nur bei **2–5 nicht offensichtlichen Schritten** derselben Zuständigkeit, wenn die Aufgabe über mehrere Sessions
    läuft und der Zwischenstand interessant ist. Nie für Selbstverständliches („Code, Test, PR“), nie bei I, D oder W.
  - **Höchstens fünf**; der Server lehnt mehr als acht ab.
  - Die KI legt Teilpunkte **nicht von sich aus** an: nur, wenn du die Schritte nennst oder ihrem Vorschlag zustimmst. Abhaken
    darf sie selbst (`cotrack_update` mit `check`), sobald ein Schritt erledigt ist.
  - **Eigener Punkt statt Teilpunkt**, wenn ein Schritt eine andere Zuständigkeit hat, eine eigene Entscheidung ist, einen
    anderen Punkt blockiert oder auf einen wartet oder einzeln zitiert werden muss: dann A/D mit „wartet auf“; in der
    Checkliste bleibt höchstens ein Verweis („→A60“).
  - Das letzte Häkchen schließt die Aufgabe nicht automatisch, und eine Aufgabe darf mit offenen Häkchen abgeschlossen werden.
    Ein Häkchen gilt nicht als „erledigt“ in der Kurzzeile. Bei `/convert` (I → A) wandert die Liste mit.
- **Aufwand und Nutzen (v2.10, Entscheidung D21):** Aufgaben (A) und Ideen (I) können zwei optionale, grobe Werte haben –
  **Aufwand** als Zeit des Zuständigen (`XS` ≤ 5 Min. · `S` ≤ 30 Min. · `M` ≤ 2 Std. · `L` ≤ 1 Tag · `XL` mehr) und **Nutzen**
  fürs Projektziel (gering · mittel · hoch). Nie Pflicht.
  - Die **KI schätzt beides beim Anlegen**. Ihre Werte gelten als Schätzung (Web-App gestrichelt, Listen mit „?“: `⏱S·★hoch?`),
    bis du sie bestätigst oder änderst – mit einem Tipp in Next oder im Punkt, oder im Chat (dann speichert die KI sie mit
    `confirmed`). Bestätigte Werte ändert die KI nur auf deinen Wunsch.
  - **Entscheidungen** bekommen keine Werte: Sie erben den Nutzen der Punkte, die auf sie warten (berechnet, nicht gespeichert).
    Warnungen bleiben außen vor. Bei `/convert` wandern die Werte in eine Aufgabe mit.
  - **Next** sortiert danach: in Arbeit zuerst, dann (seit v2.14) was überfällig oder bald fällig ist, dann Nutzen im Verhältnis zum Aufwand – ein Punkt ist mindestens so viel wert
    wie das, was auf ihn wartet, plus etwas für jeden Punkt, den er aufhält; ohne Schätzung zählt „mittel“ bzw. M, Entscheidungen
    zählen als S. Dazu ein Zeit-Filter (5 Min. · 30 Min. · 2 Std.). Die Statistiken zeigen die Matrix Nutzen × Aufwand,
    erledigten Nutzen je Woche, Liegezeit je Aufwandsklasse und eine grobe Prognose.
  - Fußzeile und Prompt bleiben unverändert: Die Regel steht in der Server-Anweisung des MCP-Servers (kein Platz mehr im
    ChatGPT-Prompt). PrioFlow nutzt die gespeicherten Werte und ergänzt fehlende.
- **Kurze Titel (v2.11, Entscheidung D23):** Der Titel sagt in **höchstens 80 Zeichen**, was zu tun, zu entscheiden oder zu
  beachten ist. Alles Weitere steht in der Beschreibung: bei D die Optionen mit Empfehlung, bei A Schritte oder Anleitung, bei W
  Auswirkung und Gegenmaßnahme, dazu Begründung, Zahlen und Zwischenstände (Fristen: Feld „Fällig“) – Zwischenstände werden nie an den Titel
  gehängt. Anlass: Eine Auswertung am 15.11. fand bei 169 von 231 offenen Punkten Titel über 100 Zeichen, die Details standen im
  Titel statt in der Beschreibung.
  - Keine harte Grenze: Ab 100 Zeichen antwortet der MCP-Server mit einem Hinweis (der Punkt wird trotzdem gespeichert), die
    Web-App zählt im Bearbeiten-Dialog ab 80 Zeichen mit.
  - In den Punktlisten (`cotrack_status`, `cotrack_list`, `format=text`) zeigt **📝**, dass ein Punkt eine Beschreibung hat;
    die KI holt sie bei Bedarf mit `cotrack_get`. So muss nichts in den Titel, nur damit die nächste Session es sieht.
  - Wie die Fußzeile bleibt der Prompt unverändert; die Regel steht in der Server-Anweisung und den Werkzeugbeschreibungen.
- **Knappe Beschreibungen (v2.12, Entscheidung D25):** cotrack ist **Tracking, keine Wissensablage** – es hält fest, was offen
  ist, wer dran ist, in welcher Reihenfolge und wo die Details stehen. Die Beschreibung enthält nur, was man zum Handeln braucht,
  **etwa fünf Zeilen**: bei D die Optionen mit Empfehlung (danach das Ergebnis), bei A Ziel oder Schritte, bei W Folge und
  Gegenmaßnahme. Details, Messwerte, Recherche und Verlauf gehören ins Repository, in PRs oder Dokumente; `source` verweist
  darauf. Ein Zwischenstand ist **eine** Zeile „Stand: …“, die beim nächsten Update ersetzt wird, statt angehängt zu werden.
  - Warum nicht ganz ohne Beschreibung: Die KIs (Claude Code, claude.ai, ChatGPT) sehen die Unterhaltungen der anderen nicht;
    cotrack ist die gemeinsame Stelle. Deine eigenen Aufgaben brauchen die Schritte dort, wo du sie auf dem Handy liest.
  - Keine harte Grenze: Ab 600 Zeichen antwortet der MCP-Server mit einem Hinweis, die Web-App zählt im Bearbeiten-Dialog mit.
  - Bestand: Kein großes Aufräumen. Ändert die KI ohnehin einen Punkt mit langer Beschreibung, verdichtet sie diese auf das
    Nötige – und löscht nichts, was nirgends sonst steht. Anlass: Am 17.11. lag der Median bei rund 200 Zeichen, nur 14 von 183
    Beschreibungen hatten über 500.
  - Der Prompt bleibt unverändert; die Regel steht in der Server-Anweisung und den Werkzeugbeschreibungen.
- **Punkte, die mehrere Projekte betreffen (v2.13, Entscheidung D26):** Jeder Punkt hat **genau ein Heimatprojekt** und
  behält dort seine Kennung. Betrifft er ein weiteres Projekt, trägt die KI es unter **„Auch angezeigt in“** (`also_in`) ein:
  Dann erscheint der Punkt auch dort – in Status, Listen, Fußzeile und Web-App – mit Kürzel („FIN:W3“). Es gibt ihn nur
  einmal, also nur einen Status; nichts wird doppelt angelegt oder umgezogen. Anlass: Überschneidungen zwischen Finanzen und
  Immobilien; bewertet wurden sechs Wege (u. a. ein Punkt mit eigener Nummer je Projekt – verworfen, weil dasselbe Ding dann
  zwei Kennungen hätte).
  - **Abhängigkeiten über Projekte:** „wartet auf“ darf auf Punkte anderer Projekte zeigen (`IMM:A2`). ⏸ und ▶ erscheinen
    in beiden Projekten; Kennungen anderer Projekte stehen immer mit Kürzel da.
  - Im Heimatprojekt zeigt **⇄ IMM**, wo ein Punkt noch angezeigt wird. In der Fußzeile über mehrere Projekte steht ein
    Punkt nur einmal, beim Heimatprojekt.
  - Das Feld „Auch angezeigt in“ pflegt die KI; im Bearbeiten-Dialog erscheint es nur, wenn es befüllt ist. Selbst eintragen
    geht über „+ Auch angezeigt in“: Name, Kürzel oder Repo tippen und aus den Vorschlägen wählen (bis zu 5 Projekte).
- **Fußzeile:** voll nur bei „Stand?“, am Ende größerer Arbeiten oder etwa alle vier Antworten;
  bei Änderungen nur die Kurzzeile „neu: … · zur Abnahme: … · erledigt: …“ (nur, was es gab); sonst gar nichts. Jeder Punkt steht darin nur einmal, im
  letzten Zustand: neu angelegt und schon erledigt → nur unter „erledigt“ (seit 01.12.2026).
- **„Stand?“ gleicht zuerst ab (v3.2, A175):** Fragst du „Stand?“, „Wie ist der Stand?“ oder „Übergabe“, bringt die KI cotrack
  erst auf den Stand der Session, dann zeigt sie die Fußzeile und sagt in ein, zwei Sätzen, was sie geändert hat.
  - **Selbst:** Fehlendes anlegen (vorher suchen, nichts doppelt), in der Session Erledigtes schließen, Zuständigkeit,
    „wartet auf“ und Status berichtigen, im Chat Entschiedenes mit Ergebnis schließen samt Folgeaufgabe.
  - **Nur vorschlagen:** Ideen ohne deine Zusage umwandeln, etwas verwerfen, Punkte außerhalb der Session, von dir bestätigte Werte.
  - **Nie:** Geschlossenes wieder öffnen. Was du oder eine andere Session seit dem Start geändert hat, gilt.
  - Ohne cotrack schreibt „Übergabe“ weiter die Status-Datei. Die Regel steht in der Server-Anweisung, der Zeile „Regeln:“ und
    ausführlich bei `cotrack_footer`; Prompt unverändert.
- **Gruppenzeichen (v2.6):** In der Fußzeile steht `👤` für deine Punkte und `🤖` für die der KI (statt „Du:“ und „🤖KI:“) –
  sprachunabhängig, kürzer. Seit 20.11.2026 ohne Doppelpunkt, wie 💡 und ⚠️ (der Mittelpunkt trennt die Gruppen); nur
  Kennzeichen aus Text („Du“, „KI“) bekommen ihn weiter. Die Zuständigkeit heißt im Text weiter „Du“ und „KI“. Seit v2.7 lassen sich die Kennzeichen in
  der Web-App ändern (☰ → Chat-Fußzeile → Anpassen, z. B. zurück auf „Du“/„KI“); 👤/🤖 bleibt der Standard.
- **Fußzeile mehrzeilig (v2.5):** Die volle Fußzeile hat je Gruppe eine eigene Zeile (`👤`, `🤖`, `💡`, `⚠️`),
  danach bei Bedarf die Zeile „neu: … · erledigt: …“. Das ist der Standard; einzeilig gibt es weiter mit `layout=single`. Die Kurzzeile bleibt immer einzeilig. Seit v2.7 wählst du den Standard
  selbst in der Web-App (☰ → Chat-Fußzeile → Anpassen, gespeichert in cotrack); ein `layout` im einzelnen Aufruf geht vor.
  Eine neue Installation startet mehrzeilig.
- **Fußzeile „Änderungen und nächster Schritt“ (v3.2, Entscheidung D38), zur Auswahl:** Wer den Überblick im Board hat, braucht
  ihn im Chat nicht noch einmal. Stellst du in der Web-App dieses Format ein, besteht die Fußzeile aus höchstens drei Zeilen,
  jede Kennung mit Kurzname und Link:
  - **Änderungen dieser Session:** „neu: … · zur Abnahme: … · erledigt: … · verworfen: … · geändert: …“, die letzten fünf mit
    Namen. Was die KI in **anderen Sessions** geändert hat, ist nur eine Zahl mit Link zur Übersicht; was du selbst im Board
    geändert hast, steht nicht da. Getrennt wird nach dem Session-Link, ohne ihn (claude.ai-Chat, ChatGPT) nach dem Programm.
  - **„Als Nächstes für dich“:** ein bis drei Punkte in der Reihenfolge von Next, der Rest als Zahl.
  - **„☑ Zur Abnahme“**, wenn etwas auf deine Prüfung wartet.
  - Bei mehreren Projekten gilt seit v3.6 die kurze Form unten, hier mit Links. Wann die Fußzeile erscheint, bleibt
    gleich; bei „Stand?“ steht statt der Liste aller Punkte der nächste Schritt da. Standard bleibt „mehrzeilig“.
- **Kennungen im Chat sind Links (v3.5):** Jede Kennung, die die KI im Chat nennt, öffnet per Klick den Punkt im Board – in jedem
  Fußzeilen-Format, in der Kurzzeile, im Fließtext, in Listen und Tabellen. In Code, Commits und Dateien bleibt sie reiner Text. Die
  Fußzeile und die Antworten auf Änderungen bringen die Links fertig mit; für eigene Sätze nennt `cotrack_status` das Muster (Zeile „Links:“).
- **Wer regelt was (v2.7):** Der **Prompt** regelt das Verhalten der KI (ob und wann sie cotrack nutzt, wann die Fußzeile
  erscheint, Rückfall ohne cotrack). Der **Server** regelt, was er selbst durchsetzen kann (Kennungen, Protokoll, Aussehen
  der Fußzeile). Die **Einstellungen der Web-App** geben den Standard für dieses Aussehen vor. Sie überschreiben den Prompt
  nicht, sondern wirken, weil der cotrack-Zusatz im Prompt die Fußzeile an den Server übergibt. Übersicht:
  [PROMPT.md → Wozu der Prompt?](PROMPT.md#wozu-der-prompt--wer-regelt-was)
- **Führende Liste:** cotrack (Web-App + MCP-Connector). Die `docs/STATUS.md` eines Repositorys enthält nur einen Link
  zum Board, damit niemand bei jeder Änderung eine Datei pushen muss. Ohne cotrack gilt weiter die Liste in `STATUS.md`.
- **Projekt-Kürzel (v2.4):** Jedes Projekt hat einen eindeutigen Slug (Identität) und optional ein **Kürzel** aus 2–4 Zeichen
  (zwei Buchstaben, dann Buchstaben oder Ziffern), das du selbst wählst; ohne Wunsch wird eines aus dem Slug vorgeschlagen.
  Es wird nur einmal festgelegt und nie geändert. Damit gibt es die **qualifizierte Kennung `CT:A14`**; `A14` allein bleibt gültig,
  solange nur ein Projekt im Gespräch ist.
- **Zuordnung Unterhaltung → Projekt (v2.4):** Die KI bestimmt sie, nicht der Server. Reihenfolge: (1) `COTRACK.md` im Repo-Root
  (`project:`/`code:`, seit v2.20 optional `label:`), einmal beim Start und wenn ein Repository hinzukommt; (2) `cotrack_projects`
  mit dem Repository (`owner/name`; ein Projekt kann mehrere Repositories haben); (3) ohne Repository das Projekt aus den
  Projektanweisungen; (4) sonst einmal nachfragen. Nie selbst ein Projekt anlegen.
- **Fußzeile bei mehreren Projekten (v3.6, Entscheidung D51):** Ab zwei Projekten kommt **nie die volle Liste**, egal welches
  Format in der Web-App eingestellt ist. Löst den Fußzeilen-Teil von D4 (v2.4) ab: ein Block je Projekt mit Kürzel
  (`CT ▸ 👤 … · 🤖 …`) – bei sechs Repositories waren das rund 30 Zeilen ohne Überblick.
  - **Nur Projekte, die diese Session geändert hat**, je eine Zeile mit ausgeschriebenem Namen, darunter höchstens drei nächste
    Punkte aus diesen Projekten: „cotrack – neu: D53 Titelkurz · zur Abnahme: A176 Filterleiste · erledigt: A177, A178“, dann „Als Nächstes für
    dich: cotrack D27 Routinen? · Timetracker A18 Abnahme Handy“. Die Kurzzeile bei Änderungen besteht nur aus den Projektzeilen.
  - **Nichts geändert: keine Fußzeile.** Was andere Sessions geändert haben, steht nur als Zahl bei einem Projekt, das auch diese
    Session geändert hat; was du selbst im Board geändert hast, steht nicht da.
  - **Höchstens fünf Änderungen je Projekt** mit Kennung, zuerst was dich braucht: was auf deine Abnahme wartet, dann neue
    Entscheidungen und Aufgaben für dich, dann neue Warnungen, dann das Übrige, jeweils das Neueste zuerst. Der Rest ist eine Zahl; sind darunter noch
    Punkte für dich, steht es dabei: „+4 weitere, davon 2 für dich“. Neues und was zur Abnahme liegt, trägt seinen Kurznamen.
  - **„Stand?“ über mehrere Projekte:** je Projekt eine Zeile mit Zahlen („cotrack – 24 für dich · 4 KI · 6 zur Abnahme“), dazu die
    drei nächsten Punkte. Ideen und Warnungen zählt sie nicht mit.
  - Willst du doch einmal alles sehen, sag es im Chat („volle Fußzeile für alle Projekte“): Die KI ruft sie dann mit `layout` = `multi`
    oder `single` ab. Für ein einzelnes Projekt ändert sich nichts. Prompt unverändert; die Regel steht bei `cotrack_footer`.
- **Mehrere Projekte in einem Gespräch (v2.4):** Kennungen im Text mit Kürzel (`CT:A14`); die Fußzeile dazu steht im Punkt darüber
  (bis v3.5 bekam sie je Projekt einen Block). Neue Punkte gehören zum Projekt des Repos,
  an dem gerade gearbeitet wird; bei Unklarheit fragen. „Wartet auf“ darf seit v2.13 auch auf Punkte anderer Projekte zeigen (`IMM:A2`, siehe oben).
- **Fälligkeiten (v2.14, Entscheidung D34):** Hat ein Punkt einen **echten Termin** (Frist, Veranstaltung, Zusage), steht
  er im Feld „Fällig“ (`due`, JJJJ-MM-TT). Die KI setzt es beim Anlegen oder Ändern mit – und **schätzt nie** einen Termin;
  ohne echten Termin bleibt das Feld leer. Erläuterungen zur Frist dürfen weiter in der Beschreibung stehen.
  - **Immer ins Feld (v3.7):** Wird eine Frist oder ein Termin genannt, auch in einem Dokument, gehört er ins Feld, nicht nur in den
    Text – sonst sehen ihn weder Web-App noch Next. Relatives („zwei Wochen ab Empfang“) rechnet die KI aus, wenn der Beginn
    feststeht, sonst fragt sie dich. Nennt der Text einen Termin und das Feld ist leer, weist der Server die KI darauf hin. Beim
    Umwandeln einer Idee wandert die Fälligkeit mit.
  - Die Web-App zeigt Wochentag und Abstand („Do., 19.11. · 2 Tage überfällig“), gelb ab zwei Tagen vorher, rot danach.
    Das Board lässt sich nach Fälligkeit sortieren, die Übersicht zählt Überfälliges über alle Projekte. In den Punktlisten
    steht der Termin als `📅2026-11-24`.
  - **Next** zieht vor, was überfällig oder in den nächsten zwei Tagen fällig ist – direkt nach dem, was in Arbeit ist,
    und vor Nutzen im Verhältnis zum Aufwand.
  - Fußzeile und Prompt bleiben unverändert; die Regel steht in der Server-Anweisung und in der Werkzeugbeschreibung.
- **Session-Link (v2.15, Entscheidung D35):** cotrack merkt sich, **in welcher Session** an einem Punkt gearbeitet wurde – die
  Adresse des Chats oder der Coding-Session (z. B. `https://claude.ai/code/session_…`). Kennt die KI ihre Adresse, schickt sie
  sie bei jedem Anlegen, Ändern und Umwandeln als `session` mit. Der Punkt hält die **erste** und die **letzte** Session fest,
  der Verlauf jede einzelne. So springst du aus dem Punkt direkt zurück in die Session, statt eine neue zu beginnen.
  - Session-Links gehören **nicht in die Quelle**: Die Quelle sagt, wo die Details stehen (Dokument, PR, Recherche), die
    Session, wo daran gearbeitet wurde. Landet doch einer in der Quelle, antwortet der MCP-Server mit einem Hinweis.
  - Nur Claude Code kennt seine Session-Adresse. claude.ai-Chat und ChatGPT geben dem Modell ihre Adresse nicht – dort bleibt
    der Punkt ohne Session, die KI rät nie. Von Hand lässt sich keine eintragen: Das Feld füllt nur die KI.
  - Im Bearbeiten-Dialog steht sie als kleine Link-Zeile direkt über dem Verlauf, benannt nach ihrer Rolle und dem Ziel
    („Claude Code ↗“, „claude.ai ↗“, „ChatGPT ↗“): „Angelegt in Claude Code ↗ · zuletzt bearbeitet in Claude Code ↗“, bei nur
    einer Session „Bearbeitet in Claude Code ↗“ (D46) – ohne Session keine Zeile; der Verlauf zeigt je Zeile ein ↗. Das Board zeigt ihn nicht.
  - Fußzeile und Prompt bleiben unverändert; die Regel steht in der Server-Anweisung und in den Werkzeugbeschreibungen.
- **Entscheidungsprotokoll (v3.3, Entscheidung D28, A92):** Eine Entscheidung wird nicht mehr mit „Entschieden: …“ in der Beschreibung
  geschlossen, sondern mit eigenen Feldern: **Ergebnis** (`result`), **Begründung** samt verworfener Optionen (`rationale`) und
  **entschieden von** (`decided_by`: du oder die KI). Die Beschreibung behält die Optionen.
  - **Die KI entscheidet mit – vorläufig:** Leicht Umkehrbares entscheidet sie ohne Eintrag. Wesentliches, das schwer umkehrbar ist,
    und kritische Annahmen hält sie **sparsam** als bereits getroffene D fest, mit Ergebnis und Begründung. Eine solche
    Entscheidung gilt **vorläufig**: Nichts wartet auf sie, aber sie liegt im Prüfstapel (`☑ n prüfen`, in Listen `[vorläufig]`), bis du etwas sagst.
  - **„Passt“** bestätigt sie. **Einspruch** macht sie wieder offen, bei dir, mit deinem Einwand (`↩`); das alte Ergebnis bleibt
    zum Nachlesen stehen, bis du neu entscheidest. Änderst du Ergebnis oder Begründung selbst, gilt das als Bestätigung; ändert
    die KI eine bestätigte Entscheidung, liegt sie wieder im Prüfstapel.
  - **Wessen Wort es ist, muss die KI sagen:** Schließt sie eine Entscheidung ohne diese Angabe, gilt sie als ihre und liegt im
    Prüfstapel. Hält sie fest, dass du entschieden oder zugestimmt hast, steht **„laut KI“** dabei, bis du selbst etwas daran änderst.
  - Was du festgelegt hast, ändert die KI weiterhin nicht von sich aus (v2.21): Bei Widerspruch fragt sie. Ergebnis oder Begründung
    einer Entscheidung von dir nimmt der Server von ihr nur an, wenn sie dazusagt, wer das jetzt entschieden hat.
  - **Web-App:** ☰ → Entscheidungen zeigt alle, neueste zuerst, und kopiert sie als Markdown (auch `decisions.md` der API). In Next
    und im Punkt trägst du das Ergebnis direkt ein. Ältere Entscheidungen bleiben, wie sie sind; die Liste liest ihr Ergebnis aus der
    Beschreibung („Entschieden …“, „Ergebnis …“).
  - Prompt unverändert; die Regel steht in der Server-Anweisung und bei `decided_by`.
- **Warnungen bekommen eine Antwort (v3.1, Entscheidung D28, A91):** Eine offene Warnung ist entweder **ungeklärt** oder hat eine
  **Maßnahme**; geschlossen wird sie mit einem **Ausgang**.
  - **Maßnahme:** Eine Aufgabe oder Idee nennt die Warnungen, gegen die sie hilft (`mitigates`, z. B. „W1, W6“, im selben Projekt).
    Die Warnung zeigt ihre Maßnahmen von selbst (`🛡 A7`), auch „nur Idee“. Wird die Idee zugesagt, wandert die Verknüpfung mit.
  - **Maßnahme erledigt:** Nichts schließt sich von allein. Die Warnung zeigt „entschärft?“, die KI fragt dich: „W1 damit
    entschärft?“ – bei Nein kommt eine weitere Maßnahme dazu.
  - **Ausgang** (`resolution`, Status bleibt „erledigt“): **entschärft** · **akzeptiert** – nur du, mit Begründung (`result`) und auf
    Wunsch einem Termin zum erneuten Prüfen (Feld „Fällig“) · **eingetreten**, wenn daraus eine Aufgabe oder Entscheidung wird.
    Ist der Prüftermin erreicht, nennt `cotrack_status` die akzeptierte Warnung wieder. Wieder geöffnet, ist der Ausgang weg.
  - **Fußzeile:** Einzeln stehen nur ungeklärte Warnungen und solche mit erledigter Maßnahme (`W1 ✓A7 Auth`); die übrigen zählen
    mit: `⚠️ W4 Zuordnung (+1 mit Maßnahme)`.
  - Prompt unverändert; die Regel steht in der Server-Anweisung und den Werkzeugbeschreibungen.
- **Prüfstapel (v3.0, Entscheidung D28, A89):** Muss etwas von dir geprüft oder freigegeben werden, legt die KI **keine neue
  Aufgabe für dich** an, sondern setzt **ihre eigene** auf den Status **„zur Abnahme“** (`review`) und schreibt in einem Satz
  dazu, **wo und wie du prüfst** (`review_note`). Was sie selbst testen kann (Tests, Build, Container), testet sie weiter selbst.
  - Der Punkt bleibt **offen, bis du „Passt“ sagst** – in der Web-App oder im Chat – und hält so lange auf, was auf ihn wartet.
  - **„Nacharbeit“** macht ihn wieder offen, für die KI, mit dem, was fehlt. Listen zeigen das mit `↩`; die KI erledigt es zuerst
    und gibt ihn dann mit einem neuen Prüfhinweis zurück.
  - **Fußzeile:** Punkte zur Abnahme stehen nicht einzeln da, sondern als Zähler am Ende deiner Zeile: `👤 D9 … (+3) · ☑ 9 prüfen`.
    Die Kurzzeile nennt sie beim Übergeben: „neu: … · zur Abnahme: A75 · erledigt: …“.
  - **Web-App:** Auf dem Board stehen sie oben in der Spalte, mit Prüfhinweis; `☑ 3` in der Filterleiste zeigt nur sie. Next hat
    dafür den Reiter „Prüfen“ mit „Passt“ und „Nacharbeit …“, der Punkt selbst beides ganz oben. Alles lässt sich rückgängig machen.
  - Nur Aufgaben (A), seit v3.3 dazu die vorläufigen Entscheidungen der KI. Eine eigene Prüf-Aufgabe für dich gibt es nur noch, wenn du sie ausdrücklich willst; legt die KI doch eine
    an („PR #12 prüfen und mergen“), erinnert die Antwort des Servers an den Prüfstapel.
  - Prompt unverändert; die Regel steht in der Server-Anweisung, der Zeile „Regeln:“ und den Werkzeugbeschreibungen.
- **Anlegen und Fragen (v2.21, Entscheidungen D28 und D44, A94/A95):** Das Board ist eine **Zusagen-Liste**, kein
  Arbeitsprotokoll: Die KI legt nur an, was das Gespräch überdauert. **Ideen (I)** nur auf deinen Wunsch oder nach einem
  Vorschlag, den du annimmst; ab 15 offenen Ideen antwortet `cotrack_add` mit dem Hinweis, erst zu sichten. **Rückfragen**
  bleiben im Chat, höchstens eine pro Antwort; eine **D**, wenn ohne Antwort Arbeit liegen bleibt (seit v3.4). Leicht Umkehrbares
  entscheidet die KI selbst. **Immer fragen** muss sie: bei Unsicherheit beim Einsortieren, bei heiklen Themen (Gesundheit,
  Geld, Streit) und wenn etwas deiner Festlegung widerspricht – dann entscheidest du, nicht die neuere Information.
  Die Regel steht in der Server-Anweisung, der Zeile „Regeln:“ und bei `kind` von `cotrack_add`; Prompt unverändert.
  Weitere Hinweise des Servers (ähnlicher offener Punkt, Limit für deine offenen Punkte) folgen getrennt.
  - **Warum „liegen bleibt“ (v3.4, Entscheidung D52):** Bis dahin hieß es „wenn die Frage das Gespräch überdauert“. Das kann die KI
    nicht wissen: Viele Sessions laufen parallel, manche werden nie fortgesetzt. Angebote („Soll ich noch …?“) werden weiter keine D.
  - Ergänzend kann eine wöchentliche geplante Aufgabe die Liste der Claude-Code-Sessions lesen und Fragen nachtragen, auf die eine
    Session seit über einer Woche wartet und die im Board fehlen – eine Aufgabe für alle, statt jede Session zu wecken.
- **Regeln kommen mit dem Start (v2.19, Schritt 1 zu D43):** Die Arbeitsregeln – neue Punkte sofort anlegen, Erledigtes
  abschließen, Verworfenes auf „verworfen“, Ideen umwandeln, Teilpunkte abhaken, wann und wie die Fußzeile erscheint, Übergabe,
  Kürzel bei mehreren Projekten – stehen als Zeile „Regeln:“ in der Antwort von `cotrack_status`. Grund: claude.ai-Chat und
  ChatGPT reichen die Server-Anweisung nicht verlässlich weiter, Claude Code nur ihre ersten 4.096 Zeichen; die Antwort eines
  Werkzeugs kommt überall an und ist nach jedem Deploy sofort aktuell. Der Prompt-Zusatz (Teil 2) regelt nur noch den Einstieg:
  Projekt bestimmen, `cotrack_status` aufrufen, Rückfall. Die Regeln haben Vorrang vor der Basis (Teil 1).
- **Keine Test-Aufgaben für Kleinigkeiten (v2.18, Sofortregel vor D28/D44):** Die KI legt keine A „testen / ausprobieren /
  PR prüfen“ für dich an, wenn sie die Änderung selbst testen kann (Tests, Build, Lauf im Container). Das Ergebnis steht im
  Chat („Tests grün, Regressionstest ergänzt“). Eine A für dich nur, wenn der Test **allein auf deinen Geräten oder Konten**
  möglich ist **und** es um mehr als eine Kleinigkeit geht (z. B. Tablet-Prototyp, größere Funktion) oder du es wünschst.
  Zusagen („Ich teste das später“) bleiben möglich. Die Regel steht in der Anweisung des MCP-Servers und in der Beschreibung
  von `owner` bei `cotrack_add`; Prompt unverändert. Seit v3.0 gilt für den Rest – was nur du prüfen kannst – der Prüfstapel (oben).
- **Quellen (v2.16, Entscheidung D36):** Ein Punkt hat **normalerweise eine** Quelle – die Stelle, an der die Details stehen.
  Bis zu **drei** sind möglich, eine pro Zeile, aber nur, wenn sie Verschiedenes enthalten (z. B. das Konzept und der PR, der
  es umsetzt). Eine überholte Quelle wird **ersetzt statt angehängt**; Session-Links gehören nie in die Quelle (v2.15).
  - Der Server lehnt mehr als drei ab. Die Karte zeigt jede Quelle als eigenen Link, der Bearbeiten-Dialog hat dafür ein
    mehrzeiliges Feld; die kompakte Ansicht zeigt weiter keine.
  - Anlass: Kam eine neue Quelle dazu (Konzept → PR), überschrieb die KI die alte, und der erste Verweis war weg.
  - Fußzeile und Prompt bleiben unverändert; die Regel steht in der Server-Anweisung und in der Werkzeugbeschreibung.
- **Labels (v2.20, Entscheidung D48):** Ein Punkt jeder Kategorie kann **Labels** tragen – freie Schlagworte wie `#puzzle`
  für Teilbereiche eines Projekts, z. B. ein Spiel im Projekt „games“. **Höchstens fünf** je Punkt, klein geschrieben und
  ohne „#“ (vorn Buchstaben und Ziffern, danach auch `.` `_` `-`; je höchstens 30 Zeichen). Eine eigene Liste gibt es nicht:
  Die Labels eines Projekts ergeben sich aus seinen Punkten.
  - **Faustregel (v3.2, Entscheidung D50):** **Eigenes Projekt**, wenn etwas ein eigenes Ziel oder einen eigenen Rhythmus hat
    oder sehr viele Punkte sammelt. **Label**, wenn es ein Teilbereich desselben Ziels ist (ein Spiel in „games“). **„Auch
    angezeigt in“**, wenn ein einzelner Punkt wirklich mehrere Projekte betrifft, also in jedem davon zu erledigen, zu
    entscheiden oder zu beachten ist. Im Zweifel mit einem Label anfangen: Ein Projekt lässt sich später noch anlegen, Slug
    und Kürzel sind danach fest.
  - Steht in der `COTRACK.md` des Repositorys eine Zeile **`label:`**, gibt die KI dieses Label bei `cotrack_status`,
    `cotrack_list` und `cotrack_footer` als Filter mit und setzt es an neuen Punkten. Sonst nutzt sie vorhandene Labels
    (`cotrack_status` nennt sie) und legt ein neues nur an, wenn keins passt. Ähnelt ein neues Label einem vorhandenen
    („puzzles“ neben „puzzle“), antwortet der MCP-Server mit einem Hinweis.
  - Die Web-App zeigt Labels als kleines „#name“ auf der Karte. Der Filter `#` neben Du/KI erscheint nur, wenn das Projekt
    Labels hat (eines oder mehrere; Board, Next, Ketten und Statistiken folgen ihm, gespeichert je Projekt und Gerät).
    Umbenennen, Zusammenlegen und Entfernen gehen im Filter-Menü (✎) für alle Punkte auf einmal. Bei `/convert` wandern
    die Labels mit.
  - Der Prompt bleibt unverändert; die Regel steht in der Server-Anweisung, in der Zeile „Regeln:“ von `cotrack_status`
    und in den Werkzeugbeschreibungen.
- **PrioFlow (optional, Skill):** Statt selbst aus der Liste auszuwählen, rufst du den Skill `prioflow` auf. Das Modell
  bewertet die offenen Punkte (macht andere frei, schnell erledigt, Frist und Alter, Wirkung aufs Projektziel; Warnungen
  als Gewicht), schlägt die drei nächsten vor und führt dich der Reihe nach durch, bis du „Stopp“ sagst. Die Bewertung
  macht das Modell, nicht der Server – so lassen sich Modell und Denkaufwand frei wählen. Mit einem Label („PrioFlow games
  puzzle“ oder `label:` in der `COTRACK.md`) bewertet es nur die Punkte mit diesem Label (seit v2.20). Kein Teil des Prompts:
  [skills/de/prioflow/SKILL.md](../skills/de/prioflow/SKILL.md).
- **Nicht übernommen:** P (Problem), L (Erkenntnis) in der Fußzeile, fortlaufende Projektnummer.
- Der Prompt-Text dazu: [PROMPT.md](PROMPT.md) – zweiteilig: Basis (ohne cotrack nutzbar) und cotrack-Zusatz (nur mit MCP). Beide Dateien müssen immer zueinander passen – ebenso mit den englischen Fassungen
  ([METHODOLOGY.md](METHODOLOGY.md), [PROMPT.en.md](PROMPT.en.md)).
  v3.7 ändert den Prompt nicht (die Regel zu Fristen steht in der Server-Anweisung, in der Zeile „Regeln:“ und bei `due`).
  v3.6 ändert den Prompt nicht (die Fußzeile bei mehreren Projekten baut der Server, die Regel steht bei `cotrack_footer`).
  v3.5 ändert den Prompt nicht (die Links kommen vom Server, die Regel steht in seiner Anweisung und in der Antwort von `cotrack_status`).
  v3.4 ändert den Prompt nicht (wann eine Frage eine D wird, steht in der Server-Anweisung und bei `kind`).
  v3.3 ändert den Prompt nicht (das Entscheidungsprotokoll steht in der Server-Anweisung und bei den Parametern).
  v3.2 ändert den Prompt nicht (das Format der Fußzeile stellst du in der Web-App ein, der Abgleich bei „Stand?“ steht in der Server-Anweisung und bei `cotrack_footer`, die Faustregel zu Labels bei den Parametern).
  v3.1 ändert den Prompt nicht (Maßnahme und Ausgang von Warnungen stehen in der Server-Anweisung).
  v3.0 ändert den Prompt nicht (der Prüfstapel steht in der Server-Anweisung und der Zeile „Regeln:“).
  v2.21 ändert den Prompt nicht (Anlege- und Fragen-Regeln stehen in der Server-Anweisung und der Zeile „Regeln:“).
  v2.20 ändert den Prompt nicht (die Regel für Labels steht in der Server-Anweisung und in der Zeile „Regeln:“ von `cotrack_status`).
  v2.19 kürzt Teil 2 auf den Einstieg (Projekt, `cotrack_status`, Rückfall); die Arbeitsregeln kommen mit der Antwort von `cotrack_status`.
  v2.18 ändert den Prompt nicht (die Regel gegen Test-Aufgaben steht in der Server-Anweisung).
  v2.17 streicht im Prompt den Satz zu alten T-Kennungen aus v1 (T gibt es nicht mehr).
  v2.16 ändert den Prompt nicht (die Regel für Quellen steht in der Server-Anweisung).
  v2.15 ändert den Prompt nicht (der Session-Link steht in der Server-Anweisung).
  v2.14 ändert den Prompt nicht (Fälligkeiten stehen in der Server-Anweisung).
  v2.13 ändert den Prompt nicht (die Mitanzeige steht in der Server-Anweisung).
  v2.12 ändert den Prompt nicht (die Regel für knappe Beschreibungen steht in der Server-Anweisung).
  v2.11 ändert den Prompt nicht (die Titelregel steht in der Server-Anweisung).
  v2.10 ändert den Prompt nicht (Aufwand und Nutzen regelt die Server-Anweisung).
  v2.9 hat keine neue Regel: Der Prompt-Text ist nur kürzer (rund 4.100 Zeichen, passt mit eigenen Regeln unter das
  ChatGPT-Limit von 5.000 Zeichen).

---

*Die folgenden Abschnitte dokumentieren, wie es zu dieser Methodik kam (Herleitung und Diskussion).*

## 1. Ausgangslage – Schema v1 (bis 3. November)

| Kürzel | Bedeutung | Wer |
|---|---|---|
| **T** | To-do – nur der Mensch kann es tun (entscheiden, freigeben, Zugänge, Tests). Entscheidungen beginnen mit „entscheiden:“ | Du |
| **A** | Aufgabe – die KI kann sie selbst erledigen | KI |
| **I** | Idee – noch nicht beschlossen; bei Zusage → A oder T, bei Absage entfernt | – |
| **W** | Warnung/Risiko – bleibt, bis erledigt oder ausdrücklich akzeptiert | – |

Regeln: Kennungen werden nie neu vergeben · Abhängigkeiten als „A4 ⏸T2“ ·
Fußzeile am Ende jeder Antwort · Übergabe in `docs/STATUS.md` → „Offene Punkte“.

**Was gut funktioniert:** feste Kennungen, die Fußzeile als ständiger Überblick, ⏸ für Abhängigkeiten,
die klare Trennung „das musst du tun“ vs. „das mache ich“.

## 2. Schwachstellen

1. **T und A vermischen zwei Fragen.** Der Buchstabe sagt gleichzeitig *was* es ist (Aufgabe) und *wer*
   es tut (Du/KI). Folgen:
   - Wandert eine Aufgabe von der KI zu dir (z. B. weil ein Zugang fehlt), muss sie eine neue Kennung bekommen.
   - Entscheidungen verstecken sich als T mit dem Präfix „entscheiden:“; das Ergebnis der Entscheidung wird nirgends festgehalten.
2. **W mischt Risiko und Problem.** „Könnte passieren“ (Risiko) und „ist bereits passiert“ (Problem/Issue)
   werden in allen PM-Standards getrennt behandelt – unterschiedliche Reaktion, unterschiedliche Dringlichkeit.
3. **Kein Lernen über Projekte hinweg.** Erkenntnisse („Das nächste Mal früher X klären“) gehen verloren.
4. **Keine Termine/Prioritäten.** In PM-Standards hat jede Aufgabe genau *einen Verantwortlichen* und
   idealerweise *ein Fälligkeitsdatum*.
5. **Abgesagte Ideen werden gelöscht.** Damit geht verloren, *dass* und *warum* etwas verworfen wurde.

## 3. Was die Standards sagen (kurz)

- **PRINCE2** führt neben dem Plan mehrere Register/Logs: *Daily Log* (informelle Aufgaben/Notizen),
  *Issue Register* (Änderungswünsche, Abweichungen, Probleme), *Risk Register*, *Lessons Log*, *Quality Register*.
  Entscheidungen trifft die Projektleitung bzw. der Lenkungsausschuss („Manage by Exception“) –
  Prinzip „Definierte Rollen und Verantwortlichkeiten“ und „Aus Erfahrung lernen“.
- **PMBOK (PMI)** kennt *Issue Log*, *Risk Register*, *Change Log*, *Decision Log*, *Lessons Learned Register*.
- **RAID-Log** (in der Praxis am weitesten verbreitet): **R**isks, **A**ctions (oder Assumptions),
  **I**ssues, **D**ecisions (oder Dependencies) – also genau eine „leichte“ Version der obigen Register.
- **Agile/Kanban:** Ideen gehören in ein *Backlog*; Status-Spalten statt Listen; „Definition of Done“.

Gemeinsamer Nenner: **Art** (Aktion, Entscheidung, Risiko, Problem …) und **Verantwortung** (wer)
sind zwei getrennte Eigenschaften.

## 4. Vorschlag: zwei Achsen – Art × Verantwortung

### Option 1 – Minimal (v1 behalten, nur schärfen)
T/A/I/W bleiben. Nur Ergänzungen: abgesagte Ideen werden „verworfen“ statt gelöscht, optional Fälligkeit.
*Pro:* keine Umstellung. *Contra:* Schwachstellen 1–3 bleiben.

### Option 2 – Art × Verantwortung (Empfehlung)

| Kürzel | Art | Englisch | Typische Verantwortung | Entspricht |
|---|---|---|---|---|
| **A** | Aufgabe | Action | Du **oder** KI (oder eine andere Person) | RAID „Action“, PRINCE2 Daily Log |
| **D** | Entscheidung | Decision | meist Du – KI bereitet Optionen vor | RAID „Decision“, Decision Log |
| **I** | Idee | Idea | – | Backlog |
| **R** | Risiko (könnte passieren) | Risk | – | Risk Register |
| **P** | Problem (ist passiert) | Problem/Issue | – | Issue Register |
| **L** | Erkenntnis *(optional)* | Lesson | – | Lessons Log |

Die Fußzeile bleibt fast gleich – gruppiert wird weiterhin nach **Du / KI**:

```
Du: D1 Lizenz · A6 Tokens · 🤖KI: A2 ⏸D1 MCP-Server · 💡 I2 Sync · ⚠ R1 Auth · neu: A6 · erledigt: A1
```

Vorteile:
- Eine Aufgabe behält ihre Kennung, auch wenn sie den Besitzer wechselt.
- Entscheidungen bekommen beim Abschließen ein **Ergebnis** → automatisch ein Entscheidungsprotokoll.
- A, I, R, P funktionieren auf Deutsch und Englisch; offen ist nur D (Decision) vs. E (Entscheidung).

### Option 3 – Voller RAID-/PRINCE2-Umfang
Zusätzlich Annahmen (Assumptions), Abhängigkeiten (Dependencies), Änderungsanträge, Qualitätsprüfungen.
*Für Chats zu schwer* – eher etwas für ein späteres „Profi-Profil“ pro Projekt.

### Statusmodell (für alle Optionen)

`offen` → `in Arbeit` → (`zur Abnahme`, seit v3.0) → `erledigt` · Seitenwege: `blockiert` (mit ⏸ auf andere Kennung) und
`verworfen` (statt löschen, damit die Historie erhalten bleibt). Ideen werden bei Zusage **umgewandelt**
(I3 → A7); die Idee bleibt mit Verweis „→ A7“ erhalten.

## 5. Umsetzung in cotrack

Kategorien sind im Tool **konfigurierbar** (Tabelle `kinds`, API `POST /api/kinds`). Verantwortung ist bereits
ein eigenes Feld (`owner`). Damit lassen sich alle drei Optionen ohne Code-Änderung abbilden; v1 ist
voreingestellt. Ein Wechsel auf Option 2 wäre: Arten D, R, P (L) anlegen, A auf „Verantwortung frei“ stellen,
T/W für neue Einträge deaktivieren. Bestehende Kennungen bleiben gültig.

## 6. Offene Fragen an dich (T4)

1. **Schema:** Option 1, 2 oder 3?
2. **Entscheidungen:** Eigene Art (D) mit festgehaltenem Ergebnis – oder bleiben sie To-dos?
3. **Warnungen:** Risiko und Problem trennen (R/P) – oder bleibt ein gemeinsames W?
4. **Erkenntnisse (L):** gewünscht? Pro Projekt oder projektübergreifend?
5. **Fälligkeit/Priorität:** Pflicht, optional oder gar nicht?
6. **Buchstaben:** Englisch (A/D/I/R/P/L) oder Deutsch (A/E/I/R/P/L)?
7. **Abgesagte Ideen:** löschen (wie bisher) oder als „verworfen“ behalten?
8. **Verantwortliche:** Reichen „Du“ und „KI“ – oder sollen weitere Personen bzw. Claude und ChatGPT getrennt auftauchen?

## 7. Stand der Diskussion (4. November)

**Entschieden**
- Ideen werden in der Fußzeile mit 💡 statt „Ideen:“ angezeigt (umgesetzt).
- „Du:“ und „KI:“ bleiben als Gruppen in der Fußzeile. Keine Emojis für Verantwortliche: zwei Buchstaben sind eindeutiger.
- Entscheidungen bekommen eine eigene Kategorie, getrennt von Aufgaben.
- Die Kategorien sollen geschärft werden (also nicht Option 1). Wie genau, ist noch offen.

**Empfehlung nach Rückfragen**
- **Kein eigenes P (Problem).** Ein Problem, das schon eingetreten ist, wird im Chat praktisch immer sofort
  zu einer Aufgabe („Deployment schlägt fehl“ → A „Deployment reparieren“) oder zu einer Entscheidung.
  Die Trennung lohnt sich nur in großen Projekten mit eigenem Issue-Register. Deshalb bleibt **⚠ W** für alles,
  was *noch nicht* Aufgabe ist, aber beobachtet oder bewusst akzeptiert werden muss.
  - Typisches W/Risiko: „Token steht im Chatverlauf – könnte missbraucht werden“, „Free-Tarif reicht evtl. nicht“.
  - Typisches Problem: „Codex hat einen Fehler gefunden“, „Build ist rot“. Daraus wird direkt eine A.
- **Erkenntnisse (L) nicht in der Fußzeile.** Sie sind am Ende einer Arbeit (Übergabe) nützlich, nicht in jedem
  Schritt. Mögliche Umsetzung: cotrack fragt bei der Übergabe nach „Was nehmen wir mit?“ und speichert es
  projektübergreifend, zeigt es aber im Chat nicht an.

**Nummerierung** (entschieden: bleibt je Kategorie)
- Heute zählt jede Kategorie für sich: T4, A4 und I4 können gleichzeitig existieren.
- Beim Wechsel der Kategorie (Idee wird zugesagt, Aufgabe wandert von der KI zu dir) entsteht eine neue Nummer.
- Alternative: **eine fortlaufende Nummer pro Projekt** für alle Kategorien. Der Buchstabe zeigt nur den aktuellen Zustand:
  Aus 💡 I7 wird bei Zusage A7, die Nummer bleibt. „7“ meint dann immer denselben Punkt.
  Nachteil: Die Nummern wachsen schneller und haben je Kategorie Lücken (A1, I2, W3, A4 …).

## 8. Anforderung: mehrere Sessions, wenige Tokens

Mehrere Unterhaltungen arbeiten am selben Projekt. Jede Session muss den Stand kennen, ohne viel Kontext zu verbrauchen.
Grundsätze:
1. **Session-Start:** nur die Fußzeile laden (eine Zeile, ca. 100 Tokens), bei Bedarf die Kurzliste
   (`?format=text`, eine Zeile pro Punkt, ohne Beschreibungen).
2. **Details nur auf Anfrage:** Beschreibung eines einzelnen Punkts gezielt abrufen.
3. **Nur Änderungen nachladen:** seit dem letzten bekannten Stand (`/events?after=<id>`).
4. **Schreiben ist billig:** Eine Änderung ist ein kurzer Aufruf mit Kennung, z. B. „A4 erledigt“.
5. Der spätere MCP-Server (A2) gibt standardmäßig dieselben kompakten Textformate zurück, kein ausführliches JSON.

## 9. Entscheidung: Methodik v2 (4. November)

| Kürzel | Bedeutung | Fußzeile |
|---|---|---|
| **A** | Aufgabe – für dich oder die KI | unter „Du:“ bzw. „KI:“ |
| **D** | Entscheidung – triffst du, die KI bereitet vor | unter „Du:“, vor den Aufgaben |
| **I** | Idee | 💡 |
| **W** | Warnung/Risiko | ⚠ |

- Jede Kategorie zählt für sich (keine fortlaufende Projektnummer).
- Kein eigenes P (Problem) und kein L (Erkenntnis) in der Fußzeile.
- Bestehende T-Kennungen bleiben gültig; offene T-Punkte wurden in cotrack zu A/D umgewandelt.
- Neuer Prompt-Text: [PROMPT.md](PROMPT.md).
