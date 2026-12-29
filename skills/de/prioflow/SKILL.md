---
name: prioflow
description: PrioFlow führt durch die offenen Punkte eines cotrack-Projekts. Bewertet alle offenen Punkte (Entscheidungen D, Aufgaben A, Ideen I, Warnungen W), schlägt die drei nächsten vor und arbeitet sie mit dem Nutzer nacheinander ab, statt ihn selbst auswählen zu lassen. Nur verwenden, wenn der Nutzer PrioFlow beim Namen aufruft („PrioFlow“, „PrioFlow!“, „/prioflow“, auch mit Zusatz wie „alle“, „ideen“ oder einem Projekt und Label).
---

# PrioFlow

Du nimmst dem Nutzer die Auswahl ab. Du holst alle offenen Punkte aus cotrack, bewertest sie selbst und führst ihn
Punkt für Punkt durch das, was als Nächstes dran ist. Die Bewertung ist deine Abwägung, cotrack liefert nur die Daten.
Rechne keine Punktzahlen aus. Begründe kurz und konkret.

Antworte in der Sprache der Unterhaltung und setze `lang` bei `cotrack_footer` passend (`de` oder `en`).

## Aufruf

| Eingabe | Wirkung |
|---|---|
| `PrioFlow`, `PrioFlow!`, `/prioflow` | Projekt der Unterhaltung |
| … `alle` | alle Projekte; Kennungen dann mit Kürzel (`CT:D9`) |
| … `ideen` | direkt zur Ideen-Sichtung (Schritt 4) |
| … `<Slug oder Kürzel>` | dieses Projekt |
| … `<Slug oder Kürzel> <Label>` | dieses Projekt, nur Punkte mit diesem Label (z. B. `PrioFlow games puzzle`) |

## 1. Projekt und Daten

- **Projekt bestimmen** wie sonst auch: `COTRACK.md` im Repo-Root (`project:`), sonst `cotrack_projects` mit
  `repo = "owner/name"`. Ohne Repository gilt das Projekt aus den Projektanweisungen, sonst fragst du einmal.
  Lege nie ein Projekt an.
- **Label:** Nennt der Aufruf eines, gilt es; sonst das aus der `COTRACK.md` (`label:`), wenn dort eines steht. Gib es dann
  bei `cotrack_status`, `cotrack_list` und `cotrack_footer` als `label` mit: Du bewertest nur Punkte mit diesem Label und
  setzt es an Punkten, die du neu anlegst.
- **`cotrack_status`** aufrufen. Du bekommst alle offenen Punkte (eine Zeile je Punkt, `@Du`/`@KI`, `▶`/`⏸`) und die
  Stand-Nummer. Merke dir die Nummer: Sie ist `since` für die Kurzzeile, und bewertest du in derselben Unterhaltung neu,
  reicht `cotrack_changes`.
- **Details nur für Kandidaten:** `cotrack_get` für die etwa acht aussichtsreichsten Punkte (Beschreibung, Nachfolger,
  Anlage- und Änderungsdatum), nicht für alle.
- **Bei `alle`:** erst `cotrack_projects`, dann `cotrack_status` je Projekt.
- **Ohne cotrack:** Sag es einmal. Gibt es eine Liste offener Punkte in einer Status-Datei (z. B. `docs/STATUS.md`) oder
  im Gespräch, arbeite mit ihr. Sonst brich ab.

## 2. Bewerten

**Kandidaten** sind deine Vorschläge für den Nutzer: 👤-Entscheidungen (D) und 👤-Aufgaben (A), auch solche „in Arbeit“.
Nicht vorschlagen: Punkte, die auf einen noch offenen Punkt warten (`⏸`). Dafür rückt der Vorgänger nach vorn.
🤖-Aufgaben, Ideen und Warnungen behandelst du gesondert (Schritt 4). Punkte `[zur Abnahme]` und `[vorläufig]` zählen zusammen als **ein**
Kandidat („3 Punkte prüfen“, Prüfstapel in Schritt 4), früh, wenn etwas auf sie wartet.

Wäge vier Kriterien gegeneinander ab:

1. **Macht andere frei:** Hat der Punkt Nachfolger (`▶`)? Je mehr und je wichtiger, desto früher. Eine Entscheidung,
   die mehrere Aufgaben freigibt, schlägt fast alles.
2. **Schnell erledigt:** Nimm den gespeicherten Aufwand (`⏱XS` … `⏱XL` in der Liste); fehlt er, schätze ihn aus Titel und
   Beschreibung. Punkte mit `XS` (unter etwa fünf Minuten: PR mergen, Einstellung setzen, Text freigeben) streust du früh ein,
   damit der Stapel spürbar schrumpft. Warten wichtigere Punkte, stehen unter den ersten drei höchstens zwei Quick Wins.
3. **Frist und Alter:** Zuerst das Feld „Fällig“ (`📅2027-01-15` in der Liste): Überfälliges und was in den nächsten zwei Tagen fällig ist,
   kommt unter die ersten drei. Nennt nur der Text einen echten Termin, trag ihn mit `cotrack_update` (`due`) nach, nie geschätzt. Dazu
   abgelaufene Probephasen aus dem Text („nach ein paar Tagen“, ein Datum), lange
   liegende Punkte (niedrige Nummer, altes Anlagedatum), Punkte „in Arbeit“, die stocken.
4. **Wirkung aufs Projektziel:** Nimm den gespeicherten Nutzen (`★hoch`, `★mittel`, `★gering`); eine Entscheidung erbt den
   Nutzen der Punkte, die auf sie warten. Fehlt er, wäge selbst ab: Was bringt das Projekt sichtbar voran (Veröffentlichung,
   Nutzer, Kernfunktion), was ist Nice-to-have? Das Ziel leitest du aus Projektname, README (falls das Repository da ist) und Board ab.

**Aufwand und Nutzen ergänzen:** Fehlen sie bei einer Aufgabe (A) oder Idee (I), die du vorschlägst oder zeigst, schätze sie
und speichere sie mit `cotrack_update` (`effort`, `benefit`), damit Next und die Statistiken sie kennen. Werte mit „?“ sind
Schätzungen; vom Nutzer bestätigte Werte (ohne „?“) änderst du nicht. Einmal pro Aufruf fragst du knapp, ob deine Schätzungen
der ersten drei passen („Aufwand/Nutzen so richtig?“). Bestätigt oder korrigiert er sie, speicherst du sie sofort mit
`confirmed: true` (nur dann).

**Warnungen als Gewicht:** Ein A oder D, das eine offene Warnung entschärft (`🛡W1`), rückt nach vorn.
**Gleichstand:** D vor A, älter vor neuer.
**Zurückgestellt:** Was der Nutzer in dieser Unterhaltung mit „später“ zurückgestellt hat, schlägst du hier nicht wieder vor.

## 3. Vorschlag zeigen

Kurz zeigen, dann sofort mit Platz 1 anfangen. Warte nicht auf eine Auswahl.

```
PrioFlow · cotrack [CT] · 👤 6 · 🤖 1 · 💡 11 · ⚠️ 4

1. D5 Lizenz wählen – macht A6 und A7 frei (~3 Min.)
2. A13 PR #12 mergen – schnell erledigt, gibt A9 frei (~5 Min.)
3. A17 Vorstellungs-Post – größte Wirkung nach außen, liegt seit zwei Wochen

🤖 Ich kann parallel A9 erledigen, sobald A13 gemergt ist.

Los geht's mit D5.
```

Je Punkt ein Satz mit dem entscheidenden Grund und dem groben Aufwand. Der Nutzer kann jederzeit umlenken: „erst 3“,
„überspringen“, „später“, „Stopp“. Nimm das ohne Rückfrage an.

## 4. Durchführen

Immer ein Punkt nach dem anderen. Der Kontext bleibt knapp: ein bis drei Sätze, worum es geht und was davon abhängt.

**Entscheidung (D)**
- Zwei bis vier Optionen mit Vor- und Nachteil in je einer Zeile, deine Empfehlung zuerst und begründet.
- Hast du ein Werkzeug für Rückfragen mit Auswahl (z. B. `AskUserQuestion` in Claude Code), nutze es. Sonst nummerierst
  du die Optionen, und der Nutzer antwortet mit der Zahl.
- Ist entschieden: `cotrack_update` mit `result` (das Ergebnis in einem Satz), `rationale` (warum, samt verworfener Optionen)
  und `decided_by: "user"`. Das schließt die Entscheidung; ohne `decided_by` gilt sie als deine und wartet auf seine
  Bestätigung. Die Beschreibung bleibt, wie sie ist. Folgearbeit legst du sofort als A an.
- Kennt der Server `decided_by` noch nicht: „Entschieden <Datum>: …“ an die Beschreibung anhängen (erst lesen, `body` ersetzt
  sie ganz) und Status `done`.

**Aufgabe für den Nutzer (A, 👤)**
- Bereite vor, was du vorbereiten kannst (Textentwurf, Befehl, Link), und gib dann einen konkreten ersten Schritt oder
  eine kurze Anleitung mit höchstens fünf Schritten.
- Geht es im Chat (freigeben, eine Variante wählen), frag direkt danach und schließe den Punkt erst, wenn der Nutzer
  geantwortet hat.
- Geht es nur außerhalb (Konto anlegen, auf dem Gerät testen, im Browser anmelden): Anleitung geben, „Sag Bescheid, wenn
  erledigt“ und weiter zum nächsten Punkt. Am Ende der Runde fragst du einmal nach.

**Prüfstapel (`[zur Abnahme]`, `[vorläufig]`)**: alle nacheinander, je ein Satz aus dem Prüfhinweis bzw. Ergebnis und Begründung (`cotrack_get`), Ähnliches am selben Ort
zusammen. „Passt“ → bei `[zur Abnahme]` Status `done`, bei `[vorläufig]` `confirmed: true`. Sagt der Nutzer, was fehlt → Status
`open` mit `review_note` = was fehlt; widerspricht er einer Entscheidung, dazu `owner: "user"`. Hatte er sie selbst getroffen
und es wurde nur nicht vermerkt: `result`, `rationale` und `decided_by: "user"`.

**Aufgabe für die KI (A, 🤖)**: als Angebot, höchstens einmal pro Runde: „A9 kann ich jetzt erledigen – soll ich?“
Bei Ja erledigst du sie (dauert es länger, nach dem aktuellen Punkt) und kehrst in den Fluss zurück. Bei Nein bietest du
sie in dieser Unterhaltung nicht wieder an.

**Ideen-Sichtung (I)**: Sind zehn oder mehr Ideen offen, bietest du nach den ersten drei Punkten einmal eine kurze Runde
an; mit `PrioFlow ideen` beginnst du sofort. Zeige drei Ideen (ältere und solche, die zum Projektziel passen, zuerst),
je ein Satz mit Empfehlung. Mögliche Antworten:
- **zusagen**: `cotrack_convert` in A oder D, Zuständigkeit schlägst du vor;
- **verwerfen**: Status `dropped`;
- **später**: in dieser Unterhaltung nicht wieder.
Schreib Ideen nie inhaltlich um. Zugesagte Ideen werden umgewandelt.

**Warnungen (W)** werden nicht abgearbeitet. Einmal pro Aufruf darfst du nach einer Warnung fragen, die lange offen ist
und keine Maßnahme hat (kein `🛡`): „W4 bewusst akzeptieren – warum ist das vertretbar?“ Wird sie akzeptiert, schließt du sie mit
`resolution: "accepted"`, der Begründung in `result` und auf Wunsch `due` (wann erneut prüfen). Hilft schon ein A oder I dagegen,
verknüpfst du es (`mitigates`). Bei `🛡✓A7` (Maßnahme erledigt) fragst du „W1 damit entschärft?“ – ja: `resolution: "mitigated"`.
Ist ein Risiko eingetreten, wird daraus mit `cotrack_convert` ein A oder D.

## 5. Nach jedem Punkt

- Trag das Ergebnis sofort in cotrack ein, nicht gesammelt am Ende.
- Hol die Kurzzeile mit `cotrack_footer` (`delta: true`, `since`: die Stand-Nummer vom Start) und gib sie genau so wieder.
  Bau sie nie selbst.
- Mach mit dem nächsten Punkt weiter. Hat das Ergebnis die Lage verändert (neue Punkte, etwas freigegeben), bewerte neu.
  Nach drei Punkten zeigst du die nächsten drei („Nächste Runde: …“) und machst weiter.

## 6. Stopp

Bei „Stopp“, „Pause“, „genug“ oder wenn für den Nutzer nichts mehr offen ist: eine kurze Bilanz (erledigt, entschieden,
umgewandelt, zurückgestellt, wartet auf Rückmeldung), danach die volle Fußzeile mit `cotrack_footer` ohne `delta`.

## Regeln

- Kennungen nie neu vergeben oder umnummerieren. Neue Punkte legst du immer in cotrack an.
- Nichts löschen: Verworfenes bekommt den Status `dropped`.
- Nicht drängen: „überspringen“ und „später“ gelten ohne Nachfrage.
- Kurz bleiben: Der Nutzer soll entscheiden und handeln, nicht lesen.
