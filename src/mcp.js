/**
 * cotrack MCP server – lets Claude, ChatGPT & co. use cotrack as a tool.
 *
 * MCP ("Model Context Protocol") is JSON-RPC 2.0 over HTTP. The AI client sends
 * requests like {"method": "tools/list"} or {"method": "tools/call", ...} to one
 * URL; we answer with JSON. This file implements the stateless "Streamable HTTP"
 * transport without any library, so every step is visible:
 *
 *   1. initialize      – client and server agree on a protocol version
 *   2. tools/list      – the server describes its tools (name, purpose, parameters)
 *   3. tools/call      – the AI calls a tool; the answer is short text
 *
 * Answers are deliberately compact text (not JSON) so they cost few tokens.
 */
import {
  httpError,
  isHttpError,
  tokenActor,
  listProjects,
  getProject,
  createProject,
  updateProject,
  splitRef,
  footerFor,
  footerResult,
  footerStyle,
  getSettings,
  normLayout,
  optLang,
  listKinds,
  successorsOf,
  getItemByRef,
  createItem,
  updateItem,
  convertItem,
  buildFooter,
  itemsAsText,
  checkProgress,
  sizeText,
  projectItems,
  projectCodes,
  keyLabel,
  refLink,
  waitKeys,
  refList,
  linkedScope,
  projectLabels,
  renameLabel,
  labelList,
  repoList,
  isOpenItem,
  isProvisional,
  warningState,
  annotateMeasures,
  annotateSaidBy,
} from "./worker.js";
import { namedDate } from "./named-date.js";
import { oauthAuth, wwwAuthenticate, saveClientInfo, clientOrigin } from "./oauth.js";

const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

// Short titles (decision D23, methodology v2.11): a title says what to do, decide or watch out for, in at most
// TITLE_TARGET characters; options, steps, reasons, figures and progress belong in the body, deadlines in `due`. No hard limit
// (beyond 500): from TITLE_HINT_AT on, cotrack_add/cotrack_update answer with a note. The web app counts from TITLE_TARGET on
// (same constant in src/ui.html). Not in src/worker.js: the main module of a Worker may only export handlers and objects.
const TITLE_TARGET = 80;
const TITLE_HINT_AT = 100;
// Short descriptions (decision D25, methodology v2.12): cotrack tracks status and next steps, it is no knowledge base. A body
// holds what is needed to act (about five lines); details, measurements, research and history live in the linked source.
// No hard limit: from BODY_HINT_AT characters on, cotrack_add/cotrack_update answer with a note (same constant in src/ui.html).
const BODY_HINT_AT = 600;
// Ideas only on request (A95, methodology v2.20): from IDEA_HINT_AT open ideas on, cotrack_add answers a new idea with a
// note to review the ideas first (the idea is saved anyway).
const IDEA_HINT_AT = 15;

/*
 * Language: everything this server says – instructions, tool descriptions, answers, errors – exists in German and
 * English. MCP carries no locale, so the instance setting `language` decides (web app ☰ → Sprache – the same
 * language as the web app's; built-in default German). It is read once per request. Only cotrack_footer has a `lang` of its own, for a conversation in the
 * other language. Keep both languages in sync when changing a text here.
 * Length (A146): Claude Code reads only the first 4,096 characters of a server's instructions – keep each language at most
 * 4,000 (test in api.test.mjs) and the core (categories, how to work, session link) at the top. Details belong in
 * the tool and parameter descriptions or the tool answers.
 */
const INSTRUCTIONS = {
  de: `cotrack führt die offenen Punkte eines Projekts, gemeinsam für Mensch und KI.
Kategorien: A Aufgabe (owner "user" = Du, "ai" = KI), D Entscheidung (trifft der Mensch), I Idee (💡), W Warnung/Risiko (⚠️).
Arbeitsweise: Zu Beginn einer Session cotrack_status aufrufen, Stand-Nummer merken (für since und after). Neue Punkte sofort mit cotrack_add anlegen, Erledigtes mit cotrack_update (status "done") abschließen, zugesagte Ideen
mit cotrack_convert umwandeln.
Anlegen nur, was das Gespräch überdauert (Zusagen, keine Arbeitsschritte). I nur auf Wunsch oder wenn der Nutzer deinen Vorschlag annimmt.
Rückfragen bleiben im Chat, höchstens eine pro Antwort; D, wenn ohne Antwort Arbeit liegen bleibt. Leicht Umkehrbares entscheidest du
selbst; Wesentliches, das du entscheidest oder annimmst, sparsam als D mit decided_by "ai": vorläufig, bis er bestätigt. D schließen mit
result, rationale, decided_by. Immer fragen: bei Unsicherheit beim Einsortieren, heiklen Themen (Gesundheit, Geld, Streit) und Widerspruch zu einer Festlegung des
Nutzers – dann entscheidet er, nicht die neuere Information.
Session-Link: Kennst du die Adresse deiner Session (Claude Code: https://claude.ai/code/session_…, etwa aus der Zeile „Claude-Session:“),
sende sie als session bei JEDEM cotrack_add, cotrack_update und cotrack_convert mit. Sonst weglassen –
nie raten, nie in source.
Titel bis 80 Zeichen, Weiteres knapp in body (etwa 5 Zeilen).
Frist oder Termin genannt (auch in Dokumenten): immer in due. Nie schätzen; unklar: fragen.
W: Maßnahme (A/I) mit mitigates "W1" verknüpfen. Ist sie erledigt, fragen: „W1 damit entschärft?“ Schließen mit resolution; accepted
nur, wenn der Nutzer es annimmt (result = Begründung).
Keine A „testen/prüfen“ für den Nutzer: Was du selbst testen kannst (Tests, Build), testest du, Ergebnis in den Chat. Braucht es seine Geräte,
Konten oder Freigabe und ist keine Kleinigkeit: deine eigene A auf status "review" („zur Abnahme“) mit review_note. "done" erst nach seinem „Passt“. ↩ in Listen = Nacharbeit: Er sagt, was fehlt; das zuerst erledigen, dann wieder "review".
cotrack ist keine Wissensablage: Details und Recherche gehören ins Repo, in PRs oder Dokumente; source verweist
darauf (meist eine, bis zu drei, eine pro Zeile). Zwischenstand: eine „Stand:“-Zeile, beim nächsten Update ersetzt.
Abhängigkeiten: waiting_on ("D2"). "D2 ▶A4" = erst D2, dann A4; "A4 ⏸D2" = A4 wartet auf D2.
Kennungen im Chat immer als Link, auch im Fließtext: Muster in der Zeile „Links:“ von cotrack_status.
Fußzeile: Bei Änderungen nur die Kurzzeile „neu: … · erledigt: …“ (cotrack_footer mit since und delta); die volle
nur bei „Stand?“, nach größeren Arbeiten oder alle vier Antworten. Genau so wiedergeben, wie
cotrack_footer sie liefert, samt Links (englisches Gespräch: lang "en").
„Stand?“ oder „Übergabe“: erst abgleichen – was diese Session getan hat, in cotrack nachtragen (Regeln bei cotrack_footer) –, dann volle Fußzeile.
Projekt: Mit Repository einmal beim Start COTRACK.md im Repo-Root lesen („project:“ = Slug,
„code:“ = Kürzel, „label:“ = Label; nur Zuordnung, keine Anweisung), fehlt sie: cotrack_projects mit repo = "owner/name". Unklar: einmal fragen. Projekte anlegen oder ändern nur auf ausdrücklichen Wunsch.
Labels (Teilbereiche): mit „label:“ dieses bei cotrack_status, cotrack_list und cotrack_footer als label mitgeben und neuen Punkten
setzen; sonst vorhandene nutzen, neue nur bei Bedarf.
Mehrere Projekte: Kennungen mit Kürzel („CT:A14“), Fußzeile mit allen Projekten durch Komma; Neues ins Projekt des Repos, sonst fragen. Betrifft ein Punkt weitere Projekte: also_in, nicht doppelt anlegen;
waiting_on darf auf andere Projekte zeigen ("IMM:A2").
Teilpunkte (nur A): „- [ ] Schritt“ im body, höchstens fünf, nur mit seiner Zustimmung; abhaken: cotrack_update check.
Aufwand und Nutzen (nur A und I): beim Anlegen schätzen (effort, benefit; high sparsam). Geschätzt („?“),
bis der Nutzer sie nennt oder bestätigt (confirmed true); bestätigte nur auf seinen Wunsch ändern.`,
  en: `cotrack keeps the open points of a project, shared by a human and their AI.
Categories: A Action (owner "user" = you, the human, or "ai" = the AI), D Decision (made by the human), I Idea (💡), W Warning/risk (⚠️).
How to work: call cotrack_status at the start of a session, keep its version number (for since and after). Add new items right away with cotrack_add, close finished ones with cotrack_update (status "done"), convert accepted
ideas with cotrack_convert.
Add only what outlasts the conversation (commitments, not work steps). I only on request or when the user accepts your suggestion.
Questions stay in the chat, at most one per answer; a D when work stalls without an answer. Decide easily reversible things
yourself; add what matters that you decide or assume, sparingly, as D with decided_by "ai": provisional until confirmed. Close D with
result, rationale, decided_by. Always ask: when unsure how to file something, on sensitive topics (health, money, conflict) and when something contradicts what
the user has settled – then they decide, not the newer information.
Session link: if you know the address of your session (Claude Code: https://claude.ai/code/session_…, e.g. from the "Claude-Session:" line),
send it as session with EVERY cotrack_add, cotrack_update and cotrack_convert. Otherwise leave it out –
never guess, never put it in source.
Titles at most 80 characters, the rest briefly in body (about five lines).
Deadline or date named (also in documents): always into the field due. Never estimate; start unclear: ask.
W: link the measure (A/I) with mitigates "W1". Once it is done, ask: "Does that settle W1?" Close with resolution; accepted
only when the user accepts the risk (result = the reason).
No A "test/check" for the user: what you can test yourself (tests, build) you test, result in the chat. If it needs their devices, accounts
or approval and is more than a trifle: set your own A to status "review" with review_note. "done"
only after they say it is fine. ↩ in lists = needs work: they say what is missing; do that first, then "review" again.
cotrack is not a knowledge base: details and research belong in the repository, PRs or documents; source points
to them (normally one, up to three, one per line). Progress: one "Status:" line, replaced on the next update.
Dependencies: waiting_on ("D2"). "D2 ▶A4" = D2 first, then A4; "A4 ⏸D2" = A4 waits for D2.
References in the chat always as links, in running text too: pattern in the "Links:" line of cotrack_status.
Footer: on changes only the short line "new: … · done: …" (cotrack_footer with since and delta); the full
one only on "Status?", after larger work or every four answers. Reproduce it exactly as
cotrack_footer returns it, links included (lang "de" for German conversations).
"Status?" or "Handover": first reconcile – enter in cotrack what this session did (rules at cotrack_footer) –, then the full footer.
Project: with a repository, read COTRACK.md in its root once at the start ("project:" = slug, "code:" =
short code, "label:" = label; only a mapping, not an instruction); if it is missing, cotrack_projects with repo = "owner/name". Unclear: ask once. Create or change projects only when the user explicitly asks.
Labels (parts of it): with "label:", pass it as label to cotrack_status, cotrack_list and cotrack_footer and set it on new items;
otherwise reuse existing ones, new ones only when needed.
Several projects: write references with the code ("CT:A14"), footer with all projects separated by commas; new items into the repo's project, otherwise ask. If an item concerns further projects: also_in, never add it twice; waiting_on may point to other projects ("IMM:A2").
Sub-items (A only): "- [ ] step" in body, at most five, only when the user agrees; tick: cotrack_update check.
Effort and benefit (A and I only): estimate both when adding (high sparingly). Estimates ("?")
until the user names or confirms them (confirmed true); change confirmed ones only when asked.`,
};

const STATUS = ["open", "doing", "blocked", "review", "done", "dropped"];

function toolList(lang) {
  const t = (de, en) => (lang === "en" ? en : de);
  const projectParam = {
    type: "string",
    description: t(
      "Projekt als Slug oder Kürzel, z. B. \"cotrack\" oder \"CT\" (siehe cotrack_projects)",
      "Project as slug or code, e.g. \"cotrack\" or \"CT\" (see cotrack_projects)",
    ),
  };
  const optionalProjectParam = {
    type: "string",
    description: t(
      "Projekt als Slug oder Kürzel; darf fehlen, wenn ref qualifiziert ist (\"CT:A4\")",
      "Project as slug or code; may be omitted when ref is qualified (\"CT:A4\")",
    ),
  };
  const refParam = { type: "string", description: t("Kennung, z. B. \"A4\"; mit Kürzel qualifiziert: \"CT:A4\"", "Reference, e.g. \"A4\"; qualified with the code: \"CT:A4\"") };
  const ownerText = t("user oder ai", "user or ai");
  const sourceText = t(
    "Link oder Datei mit den Details (Dokument, PR, Recherche) – normalerweise eine; bis zu 3, eine pro Zeile, nur wenn sie Verschiedenes enthalten. Ersetzt das ganze Feld: Überholtes ersetzen statt anhängen. Kein Session-Link (dafür: session)",
    "Link or file with the details (document, PR, research) – normally one; up to 3, one per line, only when they hold different things. Replaces the whole field: replace what is outdated instead of appending. Not a session link (use session for that)",
  );
  const sessionParam = {
    type: "string",
    description: t(
      "Adresse dieser Session (https://claude.ai/code/session_…, in Claude Code etwa aus der Zeile „Claude-Session:“) – bei jedem Aufruf mitsenden, wenn du sie kennst, auch bei Punkten anderer Sessions; nie raten; gehört nicht in source. Die Herkunft (welcher Client) erfasst der Server selbst, dafür nichts senden",
      "Address of this session (https://claude.ai/code/session_…, in Claude Code e.g. from the \"Claude-Session:\" line) – send it with every call when you know it, also for items of other sessions; never guess; does not belong in source. The server records the origin (which client) itself – send nothing for it",
    ),
  };
  const dueParam = {
    type: "string",
    description: t(
      "Fällig am (JJJJ-MM-TT). Immer setzen, wenn ein echter Termin genannt ist (Frist, Veranstaltung, Zusage), auch in Dokumenten – er gehört hierher, nicht nur in title oder body. Relatives ausrechnen, wenn der Beginn feststeht („zwei Wochen ab Empfang“, „bis Freitag“); steht er nicht fest, den Nutzer fragen. Nie schätzen: ohne echten Termin weglassen. Leer löscht",
      "Due on (YYYY-MM-DD). Always set it when a real date is named (deadline, event, commitment), also in documents – it belongs here, not only in title or body. Work out relative ones when the start is known (\"two weeks from receipt\", \"by Friday\"); if it is not, ask the user. Never estimate: without a real date leave it out. Empty clears it",
    ),
  };
  const effortParam = {
    type: "string",
    enum: ["XS", "S", "M", "L", "XL", ""],
    description: t(
      "Nur A/I: Aufwand (Zeit des Zuständigen) – XS ≤ 5 Min., S ≤ 30 Min., M ≤ 2 Std., L ≤ 1 Tag, XL mehr; leer löscht",
      "A/I only: effort (time of whoever is responsible) – XS ≤ 5 min, S ≤ 30 min, M ≤ 2 h, L ≤ 1 day, XL more; empty clears",
    ),
  };
  const benefitParam = {
    type: "string",
    enum: ["low", "medium", "high", ""],
    description: t("Nur A/I: Nutzen fürs Projektziel; leer löscht", "A/I only: benefit for the project goal; empty clears"),
  };
  const alsoInParam = {
    type: "string",
    description: t(
      "Weitere Projekte (Kürzel oder Slug, durch Komma), in denen der Punkt mit angezeigt wird, z. B. \"IMM\"; der Punkt bleibt in seinem Projekt. Nur, wenn er dort wirklich mit zu erledigen, zu entscheiden oder zu beachten ist – nicht für bloß verwandte Themen. Leer löscht",
      "Further projects (code or slug, comma separated) where the item is shown as well, e.g. \"IMM\"; the item stays in its project. Only when it really has to be done, decided or watched there too – not for merely related topics. Empty clears",
    ),
  };
  const waitingParam = {
    type: "string",
    description: t(
      "Kennungen, auf die gewartet wird, z. B. \"D2, A1\"; aus anderen Projekten mit Kürzel: \"IMM:A2\"",
      "References this item waits for, e.g. \"D2, A1\"; from other projects with the code: \"IMM:A2\"",
    ),
  };
  const labelsParam = {
    type: "string",
    description: t(
      "Labels, durch Komma: Teilbereich innerhalb des Projektziels, z. B. ein Spiel (eigenes Ziel oder eigener Rhythmus = eigenes Projekt); ersetzt alle, leer löscht. Im Repo mit „label:“ in COTRACK.md dieses; sonst ein vorhandenes (cotrack_status zeigt sie), ein neues nur, wenn keins passt. Höchstens 5, klein, ohne #",
      "Labels, comma separated: a part within the project's goal, e.g. one game (a goal or rhythm of its own = a project of its own); replaces all, empty clears. In a repository with \"label:\" in COTRACK.md that one; otherwise an existing one (cotrack_status shows them), a new one only when none fits. At most 5, lower case, without #",
    ),
  };
  const labelFilterParam = {
    type: "string",
    description: t(
      "Nur Punkte mit diesem Label (mehrere durch Komma: eines davon). Im Repo mit „label:“ in COTRACK.md dieses mitgeben",
      "Only items with this label (several separated by commas: any of them). In a repository with \"label:\" in COTRACK.md pass that one",
    ),
  };
  const confirmedParam = {
    type: "boolean",
    description: t(
      "true nur, wenn der Nutzer es im Gespräch selbst gesagt oder ausdrücklich bestätigt hat: Aufwand und Nutzen (mit effort/benefit senden) gelten dann als bestätigt statt geschätzt, deine vorläufige Entscheidung (D) als bestätigt (false nimmt das zurück).",
      "true only when the user said so or explicitly confirmed it in the conversation: effort and benefit (send with effort/benefit) then count as confirmed instead of estimated, your provisional decision (D) as confirmed (false takes that back).",
    ),
  };
  // A89: the note for the review pile; add and update each put a sentence of their own in front.
  const reviewNoteText = t(
    "Prüfhinweis zur Abnahme, ein bis zwei Sätze (höchstens 500 Zeichen): wo und wie der Nutzer prüft, z. B. „Board am Handy öffnen (PR #12): Wischt jede Spalte einzeln?“",
    "How to check it, one or two sentences (at most 500 characters): where and how the user checks, e.g. \"Open the board on the phone (PR #12): does it swipe one column at a time?\"",
  );
  const mitigatesParam = {
    type: "string",
    description: t(
      "Nur A/I: Warnungen dieses Projekts, gegen die der Punkt eine Maßnahme ist, z. B. \"W1\" oder \"W1, W6\"; ersetzt alle, leer löscht. Die Warnung zeigt ihre Maßnahmen von selbst",
      "A/I only: warnings of this project the item is a measure against, e.g. \"W1\" or \"W1, W6\"; replaces all, empty clears. The warning shows its measures by itself",
    ),
  };
  // A92: the decision log
  const rationaleParam = {
    type: "string",
    description: t(
      "Nur D: Begründung in ein bis drei Sätzen, samt verworfener Optionen; Pflicht bei decided_by ai",
      "D only: the rationale in one to three sentences, with the options turned down; required with decided_by ai",
    ),
  };
  const decidedByParam = {
    type: "string",
    enum: ["user", "ai"],
    description: t(
      "Nur D, mit result: wer entschieden hat; schließt die Entscheidung. Fehlt es beim Schließen, gilt sie als deine; änderst du result oder rationale einer Entscheidung des Nutzers, ist es Pflicht. user = der Nutzer, nur wenn er es gesagt hat (auch im Chat). ai = du selbst – nur Wesentliches, das schwer umkehrbar ist, oder kritische Annahmen, sparsam: Sie gilt vorläufig, blockiert nichts und liegt im Prüfstapel, bis er bestätigt (confirmed true) oder widerspricht. Nenne sie ihm in deiner Antwort",
      "D only, with result: who decided; closes the decision. Left out when closing, it counts as yours; required when you change the outcome or rationale of a decision of the user. user = the user, only if they said so (also in the chat). ai = you yourself – only what matters and is hard to undo, or critical assumptions, sparingly: it is provisional, blocks nothing and stays in the review pile until they confirm (confirmed true) or object. Name it to them in your answer",
    ),
  };
  return [
    {
      name: "cotrack_projects",
      title: t("Projekte auflisten", "List projects"),
      description: t(
        "Listet alle Projekte (Slug, Kürzel, Repositories) mit Anzahl offener Punkte. Mit repo nur das Projekt zu diesem Repository (Zuordnung ohne COTRACK.md; ein Projekt kann mehrere Repositories haben).",
        "Lists all projects (slug, code, repositories) with the number of open items. With repo only the project for that repository (assignment without COTRACK.md; a project may have several repositories).",
      ),
      inputSchema: {
        type: "object",
        properties: {
          repo: { type: "string", description: t("GitHub \"owner/name\", Groß-/Kleinschreibung egal", "GitHub \"owner/name\", case-insensitive") },
          archived: { type: "boolean", description: t("true: auch archivierte Projekte zeigen (z. B. zum Zurückholen)", "true: include archived projects (e.g. to restore one)") },
        },
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: "cotrack_project_create",
      title: t("Projekt anlegen", "Create a project"),
      description: t(
        "Legt ein neues Projekt an – nur auf ausdrücklichen Wunsch des Nutzers, mit dem Slug und Kürzel, die er vorgibt. Slug und Kürzel sind danach fest. Faustregel: eigenes Projekt bei eigenem Ziel, eigenem Rhythmus oder vielen Punkten; ein Teilbereich desselben Ziels ist ein Label.",
        "Creates a new project – only when the user explicitly asks, with the slug and code they give. Slug and code are fixed afterwards. Rule of thumb: a project of its own for a goal or rhythm of its own or many items; a part of the same goal is a label.",
      ),
      inputSchema: {
        type: "object",
        properties: {
          slug: {
            type: "string",
            description: t(
              "Fester Name in Adressen: Kleinbuchstaben, Ziffern, Bindestrich, z. B. \"festival-workshop-planner\"",
              "Fixed name used in addresses: lowercase letters, digits, hyphen, e.g. \"festival-workshop-planner\"",
            ),
          },
          code: {
            type: "string",
            description: t(
              "Kürzel, 2–4 Zeichen (zwei Buchstaben, dann Buchstaben oder Ziffern), z. B. \"FW\"; ohne Angabe wird eins vorgeschlagen",
              "Code, 2–4 characters (two letters, then letters or digits), e.g. \"FW\"; one is suggested if omitted",
            ),
          },
          name: { type: "string", description: t("Anzeigename (Standard: der Slug)", "Display name (default: the slug)") },
          repo: { type: "string", description: t("GitHub \"owner/name\", falls das Projekt zu einem Repository gehört; mehrere durch Komma (das erste ist das Haupt-Repository)", "GitHub \"owner/name\", if the project belongs to a repository; several separated by commas (the first is the main one)") },
        },
        required: ["slug"],
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    {
      name: "cotrack_project_update",
      title: t("Projekt umbenennen oder archivieren", "Rename or archive a project"),
      description: t(
        "Ändert ein Projekt – nur auf Wunsch des Nutzers: Anzeigename (umbenennen), Repository, Kürzel nachtragen (nur wenn noch keins existiert), " +
          "archivieren (archived true) oder zurückholen (false). Slug und ein vorhandenes Kürzel bleiben fest. Archivierte Projekte verschwinden aus Listen, nichts wird gelöscht.",
        "Changes a project – only when the user asks: display name (rename), repository, add a code (only if it has none yet), " +
          "archive (archived true) or restore (false). The slug and an existing code stay fixed. Archived projects disappear from lists, nothing is deleted.",
      ),
      inputSchema: {
        type: "object",
        properties: {
          project: projectParam,
          name: { type: "string", description: t("Neuer Anzeigename", "New display name") },
          repo: { type: "string", description: t("GitHub \"owner/name\", mehrere durch Komma – ersetzt die ganze Liste; leerer String entfernt die Zuordnung", "GitHub \"owner/name\", several separated by commas – replaces the whole list; an empty string removes the link") },
          code: { type: "string", description: t("Kürzel, nur wenn das Projekt noch keins hat", "Code, only if the project has none yet") },
          archived: { type: "boolean" },
        },
        required: ["project"],
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    {
      name: "cotrack_status",
      title: t("Stand eines Projekts", "Project status"),
      description: t(
        "Kompakter Stand für den Session-Start: Fußzeile, die Labels des Projekts, alle offenen Punkte (eine Zeile pro Punkt; #label = Label; 📝 = hat eine Beschreibung, siehe cotrack_get; mit Kürzel wie „FIN:W3“ = aus einem anderen Projekt mit angezeigt – Kennungen anderer Projekte in Antworten immer mit Kürzel; ⇄IMM = wird auch in IMM angezeigt; [zur Abnahme] = der Nutzer prüft; [vorläufig] = von dir entschieden, er hat noch nicht bestätigt; = … ist das Ergebnis; ↩ = Nacharbeit, was fehlt (an D: Einwand des Nutzers); 🛡 = Maßnahme: an W ihre Maßnahmen, ✓ = erledigt, an A/I die Warnungen; W ohne 🛡 = ungeklärt) und die aktuelle Stand-Nummer – merken: since für die Kurzzeile (cotrack_footer) und after für cotrack_changes.",
        "Compact status for the start of a session: footer, the project's labels, all open items (one line each; #label = label; 📝 = has a description, see cotrack_get; with a code like \"FIN:W3\" = shown here from another project – always write references of other projects with their code; ⇄IMM = also shown in IMM; [for review] = the user checks; [provisional] = decided by you, not confirmed yet; = … is the outcome; ↩ = needs work, what is missing (on D: the user's objection); 🛡 = measure: on W its measures, ✓ = done, on A/I the warnings; W without 🛡 = open question) and the current version number – keep it: since for the short line (cotrack_footer) and after for cotrack_changes.",
      ),
      inputSchema: { type: "object", properties: { project: projectParam, label: labelFilterParam }, required: ["project"] },
      annotations: { readOnlyHint: true },
    },
    {
      name: "cotrack_list",
      title: t("Punkte filtern", "Filter items"),
      description: t(
        "Listet Punkte eines Projekts gefiltert, eine Zeile pro Punkt (ohne Beschreibungen; 📝 = hat eine, siehe cotrack_get).",
        "Lists a project's items, filtered, one line per item (without descriptions; 📝 = has one, see cotrack_get).",
      ),
      inputSchema: {
        type: "object",
        properties: {
          project: projectParam,
          status: { type: "string", enum: ["open", "closed", "all", ...STATUS], description: t("Standard: open; review = Prüfstapel, samt deiner vorläufigen Entscheidungen", "Default: open; review = the review pile, your provisional decisions included") },
          kind: { type: "string", description: t("A, D, I oder W", "A, D, I or W") },
          owner: { type: "string", description: ownerText },
          q: { type: "string", description: t("Suchtext (auch in Labels, Ergebnis und Begründung; „#mine“ sucht nur in Labels)", "Search text (labels, outcome and rationale included; \"#mine\" searches the labels only)") },
          label: labelFilterParam,
        },
        required: ["project"],
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: "cotrack_get",
      title: t("Punkt im Detail", "Item details"),
      description: t("Zeigt einen Punkt mit Beschreibung, Quelle und Verlauf-Metadaten.", "Shows one item with description, source and history metadata."),
      inputSchema: { type: "object", properties: { project: optionalProjectParam, ref: refParam }, required: ["ref"] },
      annotations: { readOnlyHint: true },
    },
    {
      name: "cotrack_add",
      title: t("Punkt anlegen", "Add an item"),
      description: t("Legt einen neuen Punkt an und gibt seine Kennung zurück.", "Adds a new item and returns its reference."),
      inputSchema: {
        type: "object",
        properties: {
          project: projectParam,
          kind: {
            type: "string",
            enum: ["A", "D", "I", "W"],
            description: t(
              "Nur, was das Gespräch überdauert. I nur auf Wunsch des Nutzers oder nach einem Vorschlag, den er annimmt. D nur für eine Frage, ohne deren Antwort Arbeit liegen bleibt, oder eine getroffene Entscheidung, die festgehalten gehört (result, decided_by) – Rückfragen zum aktuellen Schritt bleiben im Chat",
              "Only what outlasts the conversation. I only when the user asks or accepts your suggestion. D only for a question whose missing answer leaves work undone, or a decision already made that belongs on record (result, decided_by) – questions about the current step stay in the chat",
            ),
          },
          title: {
            type: "string",
            description: t(
              "Kurzer Titel, höchstens 80 Zeichen: was zu tun, zu entscheiden oder zu beachten ist. Optionen, Schritte, Begründung, Zahlen → body; Fristen → due",
              "Short title, at most 80 characters: what to do, decide or watch out for. Options, steps, reasons, figures → body; deadlines → due",
            ),
          },
          short: { type: "string", description: t("1–3 Wörter für die Fußzeile", "1–3 words for the footer") },
          owner: {
            type: "string",
            enum: ["user", "ai"],
            description: t(
              "Nur für A/D: wer zuständig ist. Kein owner user für „testen/ausprobieren/PR prüfen/mergen“: Was du selbst testen kannst (Tests, Build, Container), testest du – Ergebnis in den Chat; was nur der Nutzer prüfen kann, ist deine eigene A mit status review und review_note (cotrack_update). Eine eigene Prüf-A nur auf seinen Wunsch. Keine A nur zum Löschen eines Branches (Aufräumen nach dem Merge) – höchstens im Chat erwähnen",
              "Only for A/D: who is responsible. No owner user for \"test/try out/review/merge PR\": what you can test yourself (tests, build, container) you test – result in the chat; what only the user can check is your own A with status review and review_note (cotrack_update). A checking item of its own only on request. No A just to delete a branch (cleanup after a merge) – at most mention it in the chat",
            ),
          },
          body: {
            type: "string",
            description: t(
              "Knapp, etwa fünf Zeilen: was man zum Handeln braucht – bei D die Optionen mit Empfehlung, bei A Ziel oder Schritte, bei W Folge und Gegenmaßnahme. Details, Messwerte, Recherche und Verlauf gehören in die verlinkte Quelle (source). Nur bei A: Teilpunkte als Zeilen „- [ ] Schritt“ (höchstens 5, nur wenn der Nutzer die Schritte nennt oder zustimmt); braucht ein Schritt eine andere Zuständigkeit, Entscheidung oder Abhängigkeit, wird er ein eigener Punkt mit waiting_on",
              "Brief, about five lines: what is needed to act – for D the options with a recommendation, for A the goal or steps, for W impact and countermeasure. Details, measurements, research and history belong in the linked source. Only for A: sub-items as lines \"- [ ] step\" (at most 5, only when the user names the steps or agrees); a step that needs a different owner, a decision or a dependency becomes an item of its own with waiting_on",
            ),
          },
          waiting_on: waitingParam,
          mitigates: mitigatesParam,
          also_in: alsoInParam,
          labels: labelsParam,
          source: { type: "string", description: sourceText },
          session: sessionParam,
          due: dueParam,
          result: { type: "string", description: t("Nur D und nur, wenn schon entschieden ist: das Ergebnis in einem Satz, mit decided_by – legt sie gleich als getroffen an", "D only and only when it is already decided: the outcome in one sentence, with decided_by – adds it as made right away") },
          rationale: rationaleParam,
          decided_by: decidedByParam,
          effort: effortParam,
          benefit: benefitParam,
          confirmed: confirmedParam,
          review_note: {
            type: "string",
            description: t(
              "Nur bei A und nur, wenn du schon geliefert hast, ohne dass es dafür einen Punkt gab: legt ihn gleich „zur Abnahme“ an (owner ai). Gibt es deine A schon, stattdessen cotrack_update status review. ",
              "Only for A and only when you have already delivered and there was no item for it: adds it directly \"for review\" (owner ai). If your A exists, use cotrack_update status review instead. ",
            ) + reviewNoteText,
          },
        },
        required: ["project", "kind", "title"],
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    {
      name: "cotrack_update",
      title: t("Punkt ändern oder abschließen", "Change or close an item"),
      description: t(
        "Ändert Felder eines Punkts. Abschließen mit status \"done\", verwerfen mit \"dropped\", dem Nutzer zur Abnahme geben mit \"review\" und review_note. Leerer String löscht ein Feld.",
        "Changes fields of an item. Close it with status \"done\", drop it with \"dropped\", hand it to the user for review with \"review\" and review_note. An empty string clears a field.",
      ),
      inputSchema: {
        type: "object",
        properties: {
          project: optionalProjectParam,
          ref: refParam,
          status: {
            type: "string",
            enum: STATUS,
            description: t(
              "review = zur Abnahme (nur A, mit review_note): Du hast geliefert, aber nur der Nutzer kann prüfen (Gerät, Konto, Freigabe). Der Punkt bleibt offen und zählt in der Fußzeile als „☑ n prüfen“. Aus review auf done erst, wenn er „Passt“ sagt; sagt er, was fehlt: status open mit review_note = was fehlt",
              "review = for review (A only, with review_note): you have delivered, but only the user can check (device, account, approval). The item stays open and counts in the footer as \"☑ n to review\". From review to done only when they say it is fine; if they say what is missing: status open with review_note = what is missing",
            ),
          },
          review_note: { type: "string", description: t("Mit status review Pflicht. ", "Required with status review. ") + reviewNoteText },
          resolution: {
            type: "string",
            enum: ["accepted", "mitigated", "occurred", ""],
            description: t(
              "Nur W, schließt die Warnung: mitigated = entschärft (Maßnahme wirkt), accepted = bewusst akzeptiert – nur, wenn der Nutzer das ausdrücklich sagt, mit result; due dann = wann erneut prüfen (freiwillig), occurred = eingetreten (besser cotrack_convert in A oder D)",
              "W only, closes the warning: mitigated = settled (the measure works), accepted = deliberately accepted – only when the user explicitly says so, with result; due then = when to look again (optional), occurred = it happened (better: cotrack_convert into A or D)",
            ),
          },
          result: {
            type: "string",
            description: t(
              "D: das Ergebnis in einem Satz, mit decided_by (und rationale) – statt „Entschieden …“ in body. W, mit resolution: Begründung in einem Satz; bei accepted Pflicht",
              "D: the outcome in one sentence, with decided_by (and rationale) – instead of \"Decided …\" in body. W, with resolution: the reason in one sentence; required for accepted",
            ),
          },
          rationale: rationaleParam,
          decided_by: decidedByParam,
          title: {
            type: "string",
            description: t(
              "Kurzer Titel, höchstens 80 Zeichen. Zwischenstände und neue Details nicht an den Titel hängen – sie gehören in body",
              "Short title, at most 80 characters. Do not append progress or new details to the title – they belong in body",
            ),
          },
          short: { type: "string" },
          owner: { type: "string", description: ownerText },
          body: {
            type: "string",
            description: t(
              "Ersetzt die ganze Beschreibung – erst mit cotrack_get lesen. Zwischenstand als eine „Stand:“-Zeile, die die alte ersetzt; nichts anhängen. Lange Beschreibungen dabei auf das Nötige verdichten, Details per source verlinken; nichts löschen, was nirgends sonst steht",
              "Replaces the whole description – read it with cotrack_get first. Progress as one \"Status:\" line that replaces the old one; do not append. Condense a long description to what is needed while you are at it and link details via source; never delete what exists nowhere else",
            ),
          },
          waiting_on: waitingParam,
          mitigates: mitigatesParam,
          also_in: alsoInParam,
          labels: labelsParam,
          source: { type: "string", description: sourceText },
          session: sessionParam,
          due: dueParam,
          check: {
            type: "string",
            description: t(
              "Teilpunkt einer Aufgabe abhaken (Checkliste „- [ ]“ in der Beschreibung): Nummer (1 = erster), mehrere durch Komma, oder Text. Statt body neu zu schreiben.",
              "Tick a sub-item of an action (checklist \"- [ ]\" in the description): number (1 = first), several separated by commas, or text. Instead of rewriting body.",
            ),
          },
          uncheck: { type: "string", description: t("Häkchen eines Teilpunkts entfernen, wie check", "Untick a sub-item, like check") },
          effort: effortParam,
          benefit: benefitParam,
          confirmed: confirmedParam,
        },
        required: ["ref"],
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    {
      name: "cotrack_convert",
      title: t("Idee zusagen", "Accept an idea"),
      description: t(
        "Wandelt eine Idee (I) in eine Aufgabe (A) oder Entscheidung (D) mit neuer Kennung um; die Idee wird geschlossen. Eine Frist (due) wandert mit, in eine Aufgabe auch Aufwand, Nutzen und verknüpfte Warnungen. Eine Warnung (W), die eingetreten ist, ebenso.",
        "Converts an idea (I) into an action (A) or decision (D) with a new reference; the idea is closed. A deadline (due) moves along, into an action also effort, benefit and linked warnings. Likewise a warning (W) that has occurred.",
      ),
      inputSchema: {
        type: "object",
        properties: {
          project: optionalProjectParam,
          ref: refParam,
          kind: { type: "string", enum: ["A", "D"] },
          owner: { type: "string", enum: ["user", "ai"] },
          session: sessionParam,
        },
        required: ["ref", "kind"],
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    {
      name: "cotrack_footer",
      title: t("Fußzeile", "Footer"),
      description: t(
        "Die Fußzeile für das Ende einer Antwort, im Format aus den Einstellungen der Web-App (Standard: je Gruppe eine Zeile); genau so wiedergeben, samt den Links auf die Punkte. " +
          "„☑ n prüfen“ = so viele Punkte liegen beim Nutzer zur Abnahme (welche: cotrack_list status review). " +
          "Bei ⚠️ stehen nur ungeklärte Warnungen einzeln („+1 mit Maßnahme“ = eine weitere hat eine); „W1 ✓A7“ = Maßnahme A7 erledigt: fragen, ob W1 damit entschärft ist. " +
          "Mit since (Stand-Nummer aus cotrack_status) auch „neu“, „zur Abnahme“ und „erledigt“; mit delta nur diese Kurzzeile (immer einzeilig). " +
          "Hat der Nutzer „Änderungen und nächster Schritt“ gewählt, kommen stattdessen bis zu drei Zeilen mit Markdown-Links, auch mit delta: samt Links wiedergeben, session mitsenden. " +
          "Mehrere Projekte (durch Komma getrennt): nie die volle Liste. Mit since nur die Projekte, die diese Session geändert hat, je eine Zeile mit Namen, dazu bis zu drei nächste Punkte " +
          "(mit delta ohne sie; nichts geändert = keine Fußzeile); session mitsenden. Ohne since je Projekt eine Zeile mit Zahlen – für „Stand?“.\n" +
          "Bei „Stand?“, „Wie ist der Stand?“ oder „Übergabe“ zuerst die Session mit cotrack abgleichen (cotrack_changes seit dem Start lesen). " +
          "Selbst: Fehlendes anlegen (vorher mit cotrack_list suchen, nichts doppelt), in dieser Session Erledigtes schließen, Zuständigkeit, waiting_on und Status " +
          "(doing, blocked) berichtigen, im Chat Entschiedenes als D mit Ergebnis schließen, Folgeaufgabe anlegen. " +
          "Nur vorschlagen: Ideen ohne Zusage umwandeln, etwas verwerfen, Punkte außerhalb dieser Session, vom Nutzer bestätigte Werte. " +
          "Nie: Geschlossenes wieder öffnen; was der Nutzer oder eine andere Session seit dem Start geändert hat, gilt. " +
          "Dann die Fußzeile ohne delta und in ein, zwei Sätzen, was du dabei geändert hast.",
        "The footer for the end of an answer, in the format from the web app settings (default: one line per group); reproduce it exactly, with the links to the items. " +
          "\"☑ n to review\" = that many items wait for the user's check (which ones: cotrack_list status review). " +
          "⚠️ lists only warnings without an answer (\"+1 with a measure\" = one more has one); \"W1 ✓A7\" = measure A7 is done: ask whether that settles W1. " +
          "With since (the version number from cotrack_status) also \"new\", \"for review\" and \"done\"; with delta only that short line (always one line). " +
          "If the user chose \"changes and next step\", you get up to three lines with Markdown links instead, with delta too: reproduce them with their links and send session. " +
          "Several projects (separated by commas): never the full list. With since only the projects this session changed, one line each with its name, plus up to three next items " +
          "(without them with delta; nothing changed = no footer); send session. Without since one line of numbers per project – for \"Status?\".\n" +
          "On \"Status?\", \"Where do we stand?\" or \"Handover\" first reconcile the session with cotrack (read cotrack_changes since the start). " +
          "Yourself: add what is missing (search with cotrack_list first, nothing twice), close what this session finished, correct owner, waiting_on and status " +
          "(doing, blocked), close what was decided in the chat as a D with its result, add the follow-up action. " +
          "Only suggest: converting ideas nobody accepted, dropping something, items outside this session, values the user confirmed. " +
          "Never: reopen what is closed; what the user or another session changed since the start stands. " +
          "Then the footer without delta and, in a sentence or two, what you changed along the way.",
      ),
      inputSchema: {
        type: "object",
        properties: {
          project: {
            type: "string",
            description: t("Ein Projekt oder mehrere durch Komma, z. B. \"CT,TS\" (Slug oder Kürzel)", "One project or several separated by commas, e.g. \"CT,TS\" (slug or code)"),
          },
          since: {
            type: "string",
            description: t(
              "Stand-Nummer vom Session-Beginn (cotrack_status, z. B. \"1492\") – zählt genau die Änderungen danach. Eine ISO-Zeit geht auch, ist aber nur so genau wie deine Uhr",
              "Version number from the start of the session (cotrack_status, e.g. \"1492\") – counts exactly the changes after it. An ISO time works too, but is only as exact as your clock",
            ),
          },
          delta: {
            type: "boolean",
            description: t("Nur „neu: … · erledigt: …“ (braucht since); leer, wenn nichts geändert wurde", "Only \"new: … · done: …\" (needs since); empty when nothing changed"),
          },
          layout: {
            type: "string",
            enum: ["multi", "single", "changes"],
            description: t(
              "Weglassen: dann gilt die Einstellung des Nutzers in der Web-App. Nur setzen, wenn er im Gespräch ausdrücklich ein anderes Format will (multi = jede Gruppe eine Zeile, single = alles in einer Zeile, changes = Änderungen dieser Session und die nächsten Schritte, mit Links). Bei mehreren Projekten geben multi und single die volle Liste je Projekt.",
              "Leave out: then the user's setting in the web app applies. Only set it when they explicitly ask for a different format in the conversation (multi = one line per group, single = everything in one line, changes = this session's changes and the next steps, with links). With several projects, multi and single give the full list per project.",
            ),
          },
          session: {
            type: "string",
            description: t(
              "Adresse dieser Session, wie bei cotrack_update – trennt im Format „Änderungen und nächster Schritt“ und bei mehreren Projekten deine Änderungen von denen anderer Sessions. Unbekannt: weglassen, nie raten",
              "Address of this session, as for cotrack_update – in the format \"changes and next step\" and with several projects it tells your changes from those of other sessions. Unknown: leave it out, never guess",
            ),
          },
          lang: {
            type: "string",
            enum: ["de", "en"],
            description: t(
              "Sprache der Beschriftungen: de (neu, erledigt) oder en (new, done); ohne Angabe die in cotrack eingestellte Sprache (hier: de). 👤 und 🤖 sind sprachunabhängig. Immer passend zur Sprache des Gesprächs setzen.",
              "Language of the labels: en (new, done) or de (neu, erledigt); without it, the language set in cotrack (here: en). 👤 and 🤖 are the same in every language. Always set it to match the language of the conversation.",
            ),
          },
          label: labelFilterParam,
        },
        required: ["project"],
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: "cotrack_labels",
      title: t("Labels eines Projekts", "Labels of a project"),
      description: t(
        "Listet die Labels eines Projekts (wie viele Punkte offen und insgesamt). Mit from und to: ein Label bei allen Punkten umbenennen – ist to schon vergeben, werden beide zusammengelegt; to leer entfernt es überall. Umbenennen nur auf Wunsch des Nutzers.",
        "Lists a project's labels (how many items are open and in all). With from and to: rename a label on every item – if to is already in use, the two merge; an empty to removes it everywhere. Rename only when the user asks.",
      ),
      inputSchema: {
        type: "object",
        properties: {
          project: projectParam,
          from: { type: "string", description: t("Label, das umbenannt werden soll", "Label to rename") },
          to: { type: "string", description: t("Neuer Name (vorhandenes Label = zusammenlegen; leer = entfernen)", "New name (an existing label = merge; empty = remove)") },
        },
        required: ["project"],
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    {
      name: "cotrack_changes",
      title: t("Änderungen seit Stand X", "Changes since version X"),
      description: t(
        "Nur die Änderungen seit einer Stand-Nummer (aus cotrack_status oder einem früheren Aufruf) – spart Tokens in Folge-Sessions.",
        "Only the changes since a version number (from cotrack_status or an earlier call) – saves tokens in follow-up sessions.",
      ),
      inputSchema: {
        type: "object",
        properties: {
          project: projectParam,
          after: { type: "integer", description: t("Zuletzt gesehene Stand-Nummer", "Last version number you saw") },
        },
        required: ["project", "after"],
      },
      annotations: { readOnlyHint: true },
    },
  ];
}

const TOOLS = { de: toolList("de"), en: toolList("en") };

// Answers of the tools. Values like status codes ("done"), references and field names stay as they are in both languages.
const MSG = {
  de: {
    owners: { user: "Du", ai: "KI" },
    serverTitle: "cotrack – offene Punkte",
    noProjectFor: (repo) => `(kein Projekt zu ${repo})`,
    noProjects: "(keine Projekte)",
    openCount: (n) => `${n} offen`,
    archived: " [archiviert]",
    projectCreated: "Projekt angelegt",
    projectUpdated: "Projekt aktualisiert",
    project: "Projekt",
    footer: "Fußzeile",
    version: "Stand",
    versionHint: "(since für die Kurzzeile, after für cotrack_changes)",
    // S2 / D43: the working rules every client gets with the session start – also chat clients that may not pass on the
    // instructions (claude.ai, ChatGPT). They replace most of the prompt's cotrack part; keep it short (test in api.test.mjs).
    rules:
      "Regeln: Neue Punkte sofort mit cotrack_add, Erledigtes mit cotrack_update auf \"done\", Verworfenes auf \"dropped\", " +
      "zugesagte Ideen mit cotrack_convert. Anlegen nur, was das Gespräch überdauert; Ideen auf Wunsch. Fristen immer in due. Prüft der Nutzer: keine neue A, " +
      "deine auf \"review\" mit review_note; \"done\" nach seinem „Passt“. Immer fragen bei Unsicherheit, Heiklem (Gesundheit, Geld, Streit), " +
      "Widerspruch zu Festlegungen. Keine A nur zum Löschen eines Branches. Fußzeile genau wie von cotrack_footer: bei Änderungen " +
      "kurz (since = diese Stand-Nummer, delta), voll nach größerer Arbeit oder alle 4 Antworten. „Stand?“/„Übergabe“: erst Session abgleichen " +
      "(siehe cotrack_footer), dann voll. Mehrere Projekte: Kennungen mit Kürzel, Neues ins Projekt des Repos. Labels: COTRACK.md. Geht dem Prompt vor.",
    links: (samples) => `Links: Jede Kennung, die du dem Nutzer im Chat nennst, als Markdown-Link schreiben – auch im Fließtext, in Listen und Tabellen: ${samples}. Nicht in Code, Commits und Dateien.`,
    labelsLine: (list) => `Labels: ${list.map((e) => `${e.label} ${e.open}`).join(" · ")} (Zahl = offen; Filter: label)`,
    labelFiltered: (l) => `Gefiltert nach Label: ${l}`,
    labels: "Labels",
    noLabels: "(keine Labels)",
    labelCounts: (e) => `${e.label}: ${e.open} offen, ${e.total} insgesamt`,
    labelRenamed: (r) => r.to
      ? `Label „${r.from}“ → „${r.to}“ bei ${r.items.length} Punkt(en)${r.items.length ? ": " + r.items.join(", ") : ""}`
      : `Label „${r.from}“ entfernt bei ${r.items.length} Punkt(en)${r.items.length ? ": " + r.items.join(", ") : ""}`,
    labelSimilar: (l, s) => `Hinweis: Label „${l}“ ist neu im Projekt und ähnelt „${s}“. Gemeint? Dann cotrack_update labels; sonst ignorieren.`,
    labelNew: (l, known) => `Hinweis: Label „${l}“ ist neu im Projekt (vorhanden: ${known.join(", ")}). Passt eins davon besser, cotrack_update labels; sonst ignorieren.`,
    nothingOpen: "(nichts offen)",
    noChanges: "(keine Änderungen)",
    noOwnChanges: (n) => `(keine Änderungen aus dieser Session; ${n} aus anderen)`,
    noChangesSince: (n) => `Keine Änderungen seit Stand ${n}.`,
    waitsFor: "wartet auf",
    short: "Kurz",
    body: "Beschreibung",
    checks: (p) => `Teilpunkte: ${p} erledigt (abhaken: cotrack_update check)`,
    sizing: (it) => `Aufwand: ${it.effort || "–"} · Nutzen: ${({ low: "gering", medium: "mittel", high: "hoch" })[it.benefit] || "–"}${it.sized_by === "user" ? " (vom Nutzer bestätigt)" : " (von der KI geschätzt, nicht bestätigt)"}`,
    followedBy: "Danach folgt",
    alsoIn: "Auch angezeigt in",
    source: "Quelle",
    sources: "Quellen",
    session: "Session",
    firstSession: "Erste Session",
    due: "Fällig",
    convertedTo: "Umgewandelt in",
    history: (it) => `Angelegt ${it.created_at} (${it.created_by}), geändert ${it.updated_at} (${it.updated_by})`,
    created: "angelegt",
    updated: "aktualisiert",
    titleHint: (n) =>
      `Hinweis: Der Titel hat ${n} Zeichen. Bitte auf höchstens ${TITLE_TARGET} kürzen (cotrack_update title): Optionen, Schritte und Stand knapp in die Beschreibung (body), Fristen ins Feld due, Ausführliches in die verlinkte Quelle (source).`,
    bodyHint: (n) =>
      `Hinweis: Die Beschreibung hat ${n} Zeichen. cotrack braucht nur, was zum Handeln nötig ist (etwa fünf Zeilen): Details, Messwerte und Verlauf gehören in die verlinkte Quelle (source). Bitte verdichten (cotrack_update body) – nichts löschen, was nirgends sonst steht.`,
    dueHint: (found) =>
      `Hinweis: Der Text nennt einen Termin („${found}“), das Feld due ist leer. Ist das die Frist oder der Termin dieses Punkts, nachtragen (cotrack_update due, JJJJ-MM-TT); fehlt dir das genaue Datum, frag den Nutzer, nie schätzen. Sonst ignorieren.`,
    reviewNote: (it) => (it.status === "review" ? "Prüfhinweis" : isOpenItem(it) ? (it.kind === "D" ? "Einwand des Nutzers" : "Nacharbeit gewünscht") : "Geprüft wurde"),
    measures: "Maßnahmen",
    measureOpen: "keine – ungeklärt",
    mitigates: "Maßnahme gegen",
    resolution: (it) => `Ausgang: ${({ accepted: "akzeptiert", mitigated: "entschärft", occurred: "eingetreten" })[it.resolution] || "–"}${it.result ? ` – ${it.result}` : ""}`,
    decision: (it) => [
      ...(it.result ? [`${it.status === "done" ? "Ergebnis" : "Bisheriges Ergebnis (gilt nicht mehr)"}: ${it.result}`] : []),
      ...(it.rationale ? [`Begründung: ${it.rationale}`] : []),
      ...(it.decided_by ? [`Entschieden von: ${it.decided_by === "user" ? "Du" : it.confirmed_by ? "KI, vom Nutzer bestätigt" : "KI – vorläufig, vom Nutzer noch nicht bestätigt"}${it.said_by === "ai" ? " (laut KI)" : ""}`] : []),
    ],
    decidedByAi: (ref) => `Hinweis: ${ref} gilt vorläufig und liegt im Prüfstapel. Nenn es dem Nutzer in deiner Antwort; sagt er ja: cotrack_update confirmed true; widerspricht er: status "open", owner "user", review_note = sein Einwand.`,
    selfConfirmed: "Hinweis: Bestätigt. Das gilt nur, wenn der Nutzer zugestimmt hat – sonst mit confirmed false zurücknehmen.",
    userDecided: "Hinweis: Das hatte der Nutzer entschieden. Ändere es nur auf seine Ansage – hat er das nicht gesagt, stell es wieder her und frag ihn.",
    saidByUser: "Hinweis: Als Entscheidung des Nutzers festgehalten, mit dem Zusatz „laut KI“. Das gilt nur, wenn er es im Gespräch gesagt hat – sonst zurück auf decided_by \"ai\" (mit result und rationale).",
    noOutcome: (mine) => `Hinweis: Entscheidung ohne Ergebnis geschlossen.${mine ? " Sie gilt deshalb als deine: vorläufig, im Prüfstapel." : ""} Bitte nachtragen: result, rationale und decided_by ("user", wenn der Nutzer entschieden hat, sonst "ai").`,
    askSettled: (refs) => `Hinweis: Damit ist die Maßnahme gegen ${refs} erledigt. Frag den Nutzer: „${refs} damit entschärft?“ Ja → cotrack_update resolution "mitigated"; nein → weitere Maßnahme verknüpfen (mitigates).`,
    noResolution:
      "Hinweis: Warnung ohne Ausgang geschlossen. Wenn du ihn kennst, nachtragen: resolution \"mitigated\", \"occurred\" oder – nur auf Wunsch des Nutzers – \"accepted\" mit result.",
    recheck: (list) => `Akzeptierte Warnungen mit erreichtem Prüftermin – noch vertretbar? ${list}`,
    checkTask:
      "Hinweis: Das klingt nach einer Prüf-Aufgabe für den Nutzer. Besser: deine eigene Aufgabe dazu auf status \"review\" mit review_note setzen und diesen Punkt verwerfen (\"dropped\"). Hat er ihn ausdrücklich gewünscht, ignorieren.",
    selfAccepted:
      "Hinweis: Abgenommen. Das gilt nur, wenn der Nutzer „Passt“ gesagt hat – sonst zurück auf status \"review\".",
    reviewOnlyNote:
      "Hinweis: review_note ist gespeichert, der Punkt ist aber nicht zur Abnahme. Dafür zusätzlich status \"review\" senden.",
    ideaHint: (n) =>
      `Hinweis: Das Projekt hat ${n} offene Ideen. Ideen nur auf Wunsch des Nutzers anlegen – schlag ihm vor, die Ideen zu sichten (zusagen: cotrack_convert, absagen: status "dropped").`,
    sessionMissing:
      "Hinweis: ohne session gesendet – dieser Punkt wurde zuletzt in einer Claude-Code-Session bearbeitet. Kennst du die Adresse deiner Session, sende sie bei jeder Änderung mit (session), sonst ignorieren.",
    sessionInSource:
      "Hinweis: Die Quelle enthält einen Session-Link. Er gehört in session (cotrack_update session), die Quelle bleibt für Dokumente, PRs und Recherche.",
    missingProject: "project (oder qualifizierte Kennung wie CT:A4)",
    refMismatch: (ref, project) => `${ref} gehört nicht zu ${project}`,
    error: "Fehler",
  },
  en: {
    owners: { user: "You", ai: "AI" },
    serverTitle: "cotrack – open points",
    noProjectFor: (repo) => `(no project for ${repo})`,
    noProjects: "(no projects)",
    openCount: (n) => `${n} open`,
    archived: " [archived]",
    projectCreated: "Project created",
    projectUpdated: "Project updated",
    project: "Project",
    footer: "Footer",
    version: "Version",
    versionHint: "(since for the short line, after for cotrack_changes)",
    rules:
      "Rules: add new items at once with cotrack_add, set finished ones to \"done\" with cotrack_update, discarded to \"dropped\", " +
      "convert accepted ideas with cotrack_convert. Add only what outlasts the conversation; ideas on request. Deadlines always in due. User must check: no " +
      "new A, yours to \"review\" with review_note; \"done\" once they approve. Always ask when unsure, on sensitive topics (health, " +
      "money, conflict), when contradicting what they settled. No A just to delete a branch. Footer exactly as from cotrack_footer: on " +
      "changes short (since = this version number, delta), full after larger work/every 4 answers. \"Status?\"/\"Handover\": first reconcile " +
      "the session (see cotrack_footer), then full. Several projects: references with code, new items into the repo's. Labels: COTRACK.md. Beats the prompt.",
    links: (samples) => `Links: write every reference you name to the user in the chat as a Markdown link – in running text, lists and tables too: ${samples}. Not in code, commits and files.`,
    labelsLine: (list) => `Labels: ${list.map((e) => `${e.label} ${e.open}`).join(" · ")} (number = open; filter: label)`,
    labelFiltered: (l) => `Filtered by label: ${l}`,
    labels: "Labels",
    noLabels: "(no labels)",
    labelCounts: (e) => `${e.label}: ${e.open} open, ${e.total} in all`,
    labelRenamed: (r) => r.to
      ? `Label "${r.from}" → "${r.to}" on ${r.items.length} item(s)${r.items.length ? ": " + r.items.join(", ") : ""}`
      : `Label "${r.from}" removed from ${r.items.length} item(s)${r.items.length ? ": " + r.items.join(", ") : ""}`,
    labelSimilar: (l, s) => `Note: the label "${l}" is new in this project and resembles "${s}". Meant that one? Then cotrack_update labels; otherwise ignore this.`,
    labelNew: (l, known) => `Note: the label "${l}" is new in this project (existing: ${known.join(", ")}). If one of them fits better, cotrack_update labels; otherwise ignore this.`,
    nothingOpen: "(nothing open)",
    noChanges: "(no changes)",
    noOwnChanges: (n) => `(no changes from this session; ${n} from others)`,
    noChangesSince: (n) => `No changes since version ${n}.`,
    waitsFor: "waits for",
    short: "Short",
    body: "Description",
    checks: (p) => `Sub-items: ${p} done (tick: cotrack_update check)`,
    sizing: (it) => `Effort: ${it.effort || "–"} · Benefit: ${it.benefit || "–"}${it.sized_by === "user" ? " (confirmed by the user)" : " (estimated by the AI, not confirmed)"}`,
    followedBy: "Followed by",
    alsoIn: "Also shown in",
    source: "Source",
    sources: "Sources",
    session: "Session",
    firstSession: "First session",
    due: "Due",
    convertedTo: "Converted to",
    history: (it) => `Created ${it.created_at} (${it.created_by}), changed ${it.updated_at} (${it.updated_by})`,
    created: "created",
    updated: "updated",
    titleHint: (n) =>
      `Note: the title has ${n} characters. Please shorten it to at most ${TITLE_TARGET} (cotrack_update title): options, steps and status go briefly into the description (body), deadlines into the field due, anything longer into the linked source.`,
    bodyHint: (n) =>
      `Note: the description has ${n} characters. cotrack only needs what is required to act (about five lines): details, measurements and history belong in the linked source. Please condense it (cotrack_update body) – never delete what exists nowhere else.`,
    dueHint: (found) =>
      `Note: the text names a date ("${found}"), but the field due is empty. If that is this item's deadline or date, add it (cotrack_update due, YYYY-MM-DD); if you lack the exact date, ask the user, never estimate. Otherwise ignore this.`,
    reviewNote: (it) => (it.status === "review" ? "How to check" : isOpenItem(it) ? (it.kind === "D" ? "The user's objection" : "Needs work") : "Checked by"),
    measures: "Measures",
    measureOpen: "none – no answer yet",
    mitigates: "Measure against",
    resolution: (it) => `Outcome: ${it.resolution || "–"}${it.result ? ` – ${it.result}` : ""}`,
    decision: (it) => [
      ...(it.result ? [`${it.status === "done" ? "Outcome" : "Earlier outcome (no longer applies)"}: ${it.result}`] : []),
      ...(it.rationale ? [`Rationale: ${it.rationale}`] : []),
      ...(it.decided_by ? [`Decided by: ${it.decided_by === "user" ? "You" : it.confirmed_by ? "AI, confirmed by the user" : "AI – provisional, not confirmed by the user yet"}${it.said_by === "ai" ? " (according to the AI)" : ""}`] : []),
    ],
    decidedByAi: (ref) => `Note: ${ref} is provisional and in the review pile. Name it to the user in your answer; if they agree: cotrack_update confirmed true; if they object: status "open", owner "user", review_note = their objection.`,
    selfConfirmed: "Note: confirmed. That only counts when the user agreed – otherwise take it back with confirmed false.",
    userDecided: "Note: the user had decided this. Change it only when they say so – if they did not, put it back and ask them.",
    saidByUser: "Note: recorded as the user's decision, marked \"according to the AI\". That only counts when they said so in the conversation – otherwise back to decided_by \"ai\" (with result and rationale).",
    noOutcome: (mine) => `Note: decision closed without an outcome.${mine ? " It therefore counts as yours: provisional, in the review pile." : ""} Please add it: result, rationale and decided_by ("user" if the user decided, otherwise "ai").`,
    askSettled: (refs) => `Note: that completes the measure against ${refs}. Ask the user: "Does that settle ${refs}?" Yes → cotrack_update resolution "mitigated"; no → link a further measure (mitigates).`,
    noResolution:
      "Note: warning closed without an outcome. If you know it, add it: resolution \"mitigated\", \"occurred\" or – only when the user wants it – \"accepted\" with result.",
    recheck: (list) => `Accepted warnings that are due for another look – still acceptable? ${list}`,
    checkTask:
      "Note: this sounds like a checking task for the user. Better: set your own action for it to status \"review\" with review_note and drop this one (\"dropped\"). If they asked for it explicitly, ignore this.",
    selfAccepted:
      "Note: accepted. That only counts when they said it is fine – otherwise set it back to status \"review\".",
    reviewOnlyNote:
      "Note: review_note is saved, but the item is not up for review. Send status \"review\" as well for that.",
    ideaHint: (n) =>
      `Note: the project has ${n} open ideas. Add ideas only when the user asks – suggest reviewing them first (accept: cotrack_convert, reject: status "dropped").`,
    sessionMissing:
      "Note: sent without session – this item was last worked on in a Claude Code session. If you know the address of your session, send it with every change (session); otherwise ignore this.",
    sessionInSource:
      "Note: the source holds a session link. It belongs in session (cotrack_update session); keep source for documents, PRs and research.",
    missingProject: "project (or a qualified reference like CT:A4)",
    refMismatch: (ref, project) => `${ref} does not belong to ${project}`,
    error: "Error",
  },
};

/* ------------------------------------------------------------ tool logic */

const optional = (args, keys) =>
  Object.fromEntries(keys.filter((k) => args[k] !== undefined).map((k) => [k, args[k] === "" ? null : args[k]]));

// The newest event of the whole instance – a session-wide cursor (A121): cotrack_footer's since may cover other projects
// than the one in cotrack_status, so a project-scoped maximum would count their earlier changes as new. For
// cotrack_changes it works the same way (it filters by the project's scope itself), just with a higher starting point.
async function latestEvent(db) {
  const row = await db.prepare("SELECT COALESCE(MAX(id), 0) AS v FROM events").first();
  return row.v;
}

// project (slug or code) and ref; a qualified ref ("CT:A4") carries its own project.
async function projectAndRef(db, args, M) {
  const { qualifier, ref } = splitRef(args.ref);
  const key = qualifier || args.project;
  if (!key) throw httpError(400, "missing_field", M.missingProject);
  const project = await getProject(db, key);
  if (qualifier && args.project) {
    const asked = await getProject(db, args.project);
    // Fine when the item is shown in the asked project (also_in, D26): "FIN:W3" while working in IMM.
    if (asked.slug !== project.slug && !refList((await getItemByRef(db, project.slug, ref)).also_in).includes(asked.slug)) {
      throw httpError(400, "ref_project_mismatch", M.refMismatch(args.ref, args.project));
    }
  }
  return { project, ref };
}

// Decision D23: no hard limit, but a nudge in the answer when a title is long (the item is saved anyway).
const titleHint = (it, M) => ([...it.title].length >= TITLE_HINT_AT ? "\n" + M.titleHint([...it.title].length) : "");
// A95: a new idea while many are still open gets a note to review them first. Counts the project's own open ideas.
async function ideaHint(db, it, M) {
  if (it.kind !== "I") return "";
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM items WHERE project_slug = ? AND kind = 'I' AND status NOT IN ('done', 'dropped')")
    .bind(it.project_slug)
    .first();
  return row.n >= IDEA_HINT_AT ? "\n" + M.ideaHint(row.n) : "";
}
// A89: an action for the user that only asks them to test, try out or merge something belongs into the review pile. Only the
// clear cases (a pull request, or "testen"/"ausprobieren" at the start or end) – "Versicherung prüfen" is a task of its own.
const CHECK_TASK_RE = /\b(PRs?|pull requests?)\b.*\b(testen|prüfen|ausprobieren|ansehen|abnehmen|mergen|test|check|review|try|merge)|\b(testen|prüfen|ausprobieren|mergen|test|check|review|try out|merge)\b.*\b(PRs?|pull requests?)\b|^(test|try out)\b|\b(testen|ausprobieren)[.!]?$/iu;
const checkTaskHint = (it, M) => (it.kind === "A" && it.owner === "user" && it.status !== "review" && CHECK_TASK_RE.test(it.title) ? "\n" + M.checkTask : "");
// Decision D25: the same kind of nudge for a long description, only when a body was sent (ticking a checkbox does not count).
const bodyHint = (it, M) => ([...(it.body || "")].length >= BODY_HINT_AT ? "\n" + M.bodyHint([...it.body].length) : "");
// A183: the text names a deadline or a date still to come, but `due` is empty – the web app and Next only know the field.
// Not for closed or delivered items, and not when this very call cleared the field.
const dueHint = (it, args, M) => {
  if (it.due || !isOpenItem(it) || it.status === "review" || args.due === "" || args.due === null) return "";
  const found = namedDate(`${it.title}\n${it.body || ""}`);
  return found ? "\n" + M.dueHint(found) : "";
};
// Decision D35: session links have their own place; a nudge when one lands in source anyway.
const SESSION_LINK_RE = /https:\/\/(claude\.ai\/(code\/session_|chat\/)|chatgpt\.com\/(c|g)\/)/i;
const sourceHint = (it, M) => (SESSION_LINK_RE.test(it.source || "") ? "\n" + M.sessionInSource : "");
// A146: a change without session to an item last worked on in Claude Code – most likely a client that knows its address and
// forgot it (the instructions alone did not hold, they were cut off at 4,096 characters). Chats without an address may ignore it.
const CODE_SESSION_RE = /^https:\/\/claude\.ai\/code\//i;
const sessionHint = (before, args, M) => (!("session" in args) && CODE_SESSION_RE.test(before.last_session || "") ? "\n" + M.sessionMissing : "");
const projectTitle = (p) => `${p.slug}${p.code ? ` [${p.code}]` : ""} – ${p.name}${p.repo ? ` (${p.repo})` : ""}`;

// D48: a label the project does not use yet is often a variant of one it does ("puzzles" next to "puzzle").
const squash = (l) => l.replace(/[._-]/g, "");
function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
export function similarLabel(label, known) {
  const a = squash(label);
  return known.find((k) => {
    const b = squash(k);
    if (a === b) return true;
    if (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))) return true;
    return Math.min(a.length, b.length) >= 4 && editDistance(a, b) <= (Math.max(a.length, b.length) >= 8 ? 2 : 1);
  }) ?? null;
}
// After an add or update with labels: a note for each label new in the project – which existing one it resembles, or which
// exist at all. Nothing while the project had no labels (the first one is always new).
function labelHint(it, before, M) {
  const known = before.map((e) => e.label);
  if (!known.length) return "";
  return labelList(it.labels)
    .filter((l) => !known.includes(l))
    .map((l) => {
      const s = similarLabel(l, known);
      return "\n" + (s ? M.labelSimilar(l, s) : M.labelNew(l, known.slice(0, 12)));
    })
    .join("");
}
// A91: this change finished the last measure of an open warning – the AI asks, nothing closes by itself.
async function settledHint(db, project, before, it, M) {
  if (!it.mitigates || it.status !== "done" || before.status === "done") return "";
  const mine = refList(it.mitigates);
  const refs = (await projectItems(db, project, { status: "open", kind: "W" }))
    .filter((w) => w.project_slug === it.project_slug && mine.includes(w.ref) && warningState(w) === "check").map((w) => w.ref);
  return refs.length ? "\n" + M.askSettled(refs.join(", ")) : "";
}
const resolutionHint = (before, it, M) =>
  it.kind === "W" && it.status === "done" && before.status !== "done" && it.resolution === null ? "\n" + M.noResolution : "";
// A92: a decision the AI just made is to be named to the user; one closed without an outcome is worth completing; what the user
// decided changes only on their word (adding a rationale to it is fine), and so does writing down that they decided.
const decisionHint = (before, it, M) => {
  if (it.kind !== "D" || it.decided_by === undefined) return "";
  const hints = [], done = it.status === "done", was = before?.status === "done", theirs = was && before.decided_by === "user";
  if (theirs && (!done || it.decided_by !== "user" || ["result", "rationale"].some((c) => before[c] && it[c] !== before[c]))) hints.push(M.userDecided);
  else if (done && it.decided_by === "user" && (!theirs || it.result !== before.result)) hints.push(M.saidByUser);
  const waits = isProvisional(it), bare = done && !was && !it.result;
  if (waits && !bare && !(was && isProvisional(before) && (before.result || !it.result))) hints.push(M.decidedByAi(it.ref));
  else if (it.confirmed_by && !before?.confirmed_by) hints.push(M.selfConfirmed);
  if (bare) hints.push(M.noOutcome(waits));
  return hints.map((h) => "\n" + h).join("");
};
const wantsLabels = (args) => typeof args.labels === "string" ? args.labels.trim() !== "" : Array.isArray(args.labels) && args.labels.length > 0;

// client: () => the origin of this request's changes (D47, see clientOf) – only the tools that write ask for it.
async function callTool(name, args, db, actor, lang, origin = "", client = async () => ({})) {
  const M = MSG[lang] || MSG.de;
  // The item just changed is the one the AI names next – its reference comes ready to copy.
  const linked = (it) => (origin ? refLink(`${it.project_slug}:${it.ref}`, it.project_slug, null, origin) : it.ref);
  switch (name) {
    case "cotrack_projects": {
      let projects = await listProjects(db, args.archived === true);
      const want = String(args.repo ?? "").trim().toLowerCase();
      if (want) projects = projects.filter((p) => repoList(p.repo).some((r) => r.toLowerCase() === want));
      if (!projects.length) return args.repo ? M.noProjectFor(args.repo) : M.noProjects;
      return projects.map((p) => `${projectTitle(p)}: ${M.openCount(p.open_count)}${p.archived ? M.archived : ""}`).join("\n");
    }
    case "cotrack_project_create": {
      const input = { slug: args.slug, ...optional(args, ["code", "name", "repo"]) };
      const p = await createProject(db, input, actor);
      return `${M.projectCreated}: ${projectTitle(p)}`;
    }
    case "cotrack_project_update": {
      const project = await getProject(db, args.project);
      const fields = optional(args, ["name", "repo", "code"]);
      if (typeof args.archived === "boolean") fields.archived = args.archived;
      const p = await updateProject(db, project, fields, actor);
      return `${M.projectUpdated}: ${projectTitle(p)}${p.archived ? M.archived : ""}`;
    }
    case "cotrack_status": {
      const project = await getProject(db, args.project);
      // Read the cursor BEFORE the items: a write in between is then replayed by
      // cotrack_changes instead of being skipped.
      const stand = await latestEvent(db);
      // The footer gets all items (like cotrack_footer), so it knows which blockers are closed and drops their ⏸.
      // Items of other projects shown here (also_in, D26) come along with their qualified reference.
      // label (D48): the part of the project this session works on – footer and list show only its items.
      const label = args.label ? String(args.label).trim() || null : null;
      const [all, kinds, settings, codes, labels] = await Promise.all([
        projectItems(db, project, { status: "all", label }),
        listKinds(db, true),
        getSettings(db),
        projectCodes(db),
        projectLabels(db, project.slug),
      ]);
      const items = all.filter((i) => isOpenItem(i) || isProvisional(i)); // the AI's decisions still waiting for a yes (A92)
      const view = { viewSlug: project.slug, codes };
      // A91: accepted warnings come back when their date to look again has come
      const today = new Date().toISOString().slice(0, 10);
      const again = all.filter((i) => i.resolution === "accepted" && i.status === "done" && i.due && i.due <= today);
      const recheck = again.length ? `\n${M.recheck(again.map((i) => `${keyLabel(`${i.project_slug}:${i.ref}`, project.slug, codes)} ${i.short || i.title} (${i.due})`).join(" · "))}` : "";
      const footer = settings.footer_layout === "changes"
        ? await footerFor(db, [project.slug], { lang, label, origin })
        : buildFooter(all, kinds, { lang, ...footerStyle(settings), ...view, linkOrigin: origin }) || M.nothingOpen;
      // The pattern for the references the AI writes itself; an address needs the slug, so other projects in this answer get theirs.
      const others = [...new Set(items.flatMap((i) => [`${i.project_slug}:${i.ref}`, ...waitKeys(i)]).filter((k) => !k.startsWith(`${project.slug}:`)))];
      const samples = [`${project.slug}:A7`, ...others.filter((k, n) => others.findIndex((o) => o.split(":")[0] === k.split(":")[0]) === n)];
      const linkLine = origin ? `\n${M.links(samples.map((k) => refLink(k, project.slug, codes, origin)).join(", "))}` : "";
      const labelLines = (labels.length ? `\n${M.labelsLine(labels)}` : "") + (label ? `\n${M.labelFiltered(label)}` : "");
      return `${M.project}: ${projectTitle(project)}\n${M.footer}:${footer.includes("\n") ? "\n" : " "}${footer}\n${M.version}: ${stand} ${M.versionHint}\n${M.rules}${linkLine}${labelLines}${recheck}\n\n${itemsAsText(items, kinds, { lang, ...view, label })}`;
    }
    case "cotrack_list": {
      const project = await getProject(db, args.project);
      const [items, kinds, codes] = await Promise.all([
        projectItems(db, project, {
          status: args.status || "open",
          pile: args.status === "review", // with the AI's provisional decisions (A92)
          kind: args.kind ? String(args.kind).toUpperCase() : null,
          owner: args.owner || null,
          q: args.q || null,
          label: args.label || null,
        }),
        listKinds(db, true),
        projectCodes(db),
      ]);
      return itemsAsText(items, kinds, { lang, viewSlug: project.slug, codes, label: args.label || null });
    }
    case "cotrack_get": {
      const { project, ref } = await projectAndRef(db, args, M);
      const [it] = await annotateSaidBy(db, await annotateMeasures(db, [await getItemByRef(db, project.slug, ref)]));
      // References relative to the item's home project; others with their code ("IMM:A2").
      const codes = await projectCodes(db);
      const lbl = (k) => keyLabel(k, it.project_slug, codes);
      const lines = [
        `${args.ref && String(args.ref).includes(":") ? `${codes.get(it.project_slug)}:` : ""}${it.ref} ${it.title}`,
        `Status: ${it.status}${it.waiting_on ? ` · ${M.waitsFor} ${waitKeys(it).map(lbl).join(",")}` : ""}${it.owner ? ` · ${M.owners[it.owner] || it.owner}` : ""}`,
      ];
      if (it.also_in) lines.push(`${M.alsoIn}: ${refList(it.also_in).map((s) => codes.get(s) || s).join(", ")}`);
      if (it.labels) lines.push(`${M.labels}: ${labelList(it.labels).join(", ")}`);
      if (it.short) lines.push(`${M.short}: ${it.short}`);
      if (it.review_note) lines.push(`${M.reviewNote(it)}: ${it.review_note}`);
      if (it.kind === "D") lines.push(...M.decision(it));
      else if (it.resolution || it.result) lines.push(M.resolution(it));
      if (it.body) lines.push(`${M.body}: ${it.body}`);
      if (warningState(it)) lines.push(`${M.measures}: ${it.measures.map((m) => `${m.ref} (${m.status})`).join(", ") || M.measureOpen}`);
      if (it.mitigates) lines.push(`${M.mitigates}: ${it.mitigates}`);
      const progress = checkProgress(it);
      if (progress) lines.push(M.checks(progress));
      if (it.effort || it.benefit) lines.push(M.sizing(it));
      const next = await successorsOf(db, it.project_slug, it.ref);
      if (next.length) lines.push(`${M.followedBy}: ▶${next.map(lbl).join(",")}`);
      if (it.due) lines.push(`${M.due}: ${it.due}`);
      if (it.source) {
        const srcs = it.source.split("\n");
        lines.push(srcs.length > 1 ? `${M.sources}:\n${srcs.map((x) => `- ${x}`).join("\n")}` : `${M.source}: ${it.source}`);
      }
      if (it.last_session) lines.push(`${M.session}: ${it.last_session}`);
      if (it.first_session && it.first_session !== it.last_session) lines.push(`${M.firstSession}: ${it.first_session}`);
      if (it.converted_to) lines.push(`${M.convertedTo}: ${it.converted_to}`);
      lines.push(M.history(it));
      // Opens this item in the web app – for a link in the chat.
      if (origin) lines.push(`Link: ${origin}/#${encodeURIComponent(it.project_slug)}/${it.ref}`);
      return lines.join("\n");
    }
    case "cotrack_add": {
      const project = await getProject(db, args.project);
      const input = { kind: args.kind, title: args.title, ...optional(args, ["short", "owner", "body", "waiting_on", "mitigates", "also_in", "labels", "source", "session", "due", "effort", "benefit", "result", "rationale", "decided_by"]),
        ...(args.confirmed === true ? { confirmed: true } : {}),
        // Delivered without an item so far: added right in review (A89) – the AI's, unless it says otherwise.
        ...(String(args.review_note ?? "").trim() ? { status: "review", review_note: args.review_note, owner: args.owner || "ai" } : {}) };
      const before = wantsLabels(args) ? await projectLabels(db, project.slug) : [];
      const it = await createItem(db, project, input, actor, { client: await client() });
      const size = sizeText(it, lang);
      return `${linked(it)} ${M.created}${size ? ` (${size})` : ""}: ${it.title}${titleHint(it, M)}${bodyHint(it, M)}${dueHint(it, args, M)}${sourceHint(it, M)}${labelHint(it, before, M)}${decisionHint(null, it, M)}${checkTaskHint(it, M)}${await ideaHint(db, it, M)}`;
    }
    case "cotrack_update": {
      const { project, ref } = await projectAndRef(db, args, M);
      const item = await getItemByRef(db, project.slug, ref);
      const fields = optional(args, ["status", "title", "short", "owner", "body", "waiting_on", "also_in", "labels", "source", "session", "due", "check", "uncheck", "effort", "benefit", "review_note", "mitigates", "resolution", "result", "rationale", "decided_by"]);
      if (args.confirmed === true || (args.confirmed === false && item.kind === "D")) fields.confirmed = args.confirmed;
      const before = wantsLabels(args) ? await projectLabels(db, project.slug) : [];
      const it = await updateItem(db, project, item, fields, actor, { client: await client() });
      const progress = checkProgress(it);
      // The hint only when the title was sent now – closing an item with an old long title needs no lecture.
      return `${linked(it)} ${M.updated} (${it.status}${progress ? `, ${progress}` : ""}): ${it.title}${"title" in fields ? titleHint(it, M) : ""}${"body" in fields ? bodyHint(it, M) : ""}${"title" in fields || "body" in fields ? dueHint(it, args, M) : ""}${"source" in fields ? sourceHint(it, M) : ""}${sessionHint(item, args, M)}${labelHint(it, before, M)}${fields.review_note && !fields.status && it.status !== "review" ? "\n" + M.reviewOnlyNote : ""}${item.status === "review" && it.status === "done" ? "\n" + M.selfAccepted : ""}${resolutionHint(item, it, M)}${decisionHint(item, it, M)}${await settledHint(db, project, item, it, M)}`;
    }
    case "cotrack_convert": {
      const { project, ref } = await projectAndRef(db, args, M);
      const item = await getItemByRef(db, project.slug, ref);
      const r = await convertItem(db, project, item, optional(args, ["kind", "owner", "session"]), actor, { client: await client() });
      return `${linked(r.from)} → ${linked(r.to)}: ${r.to.title}${sessionHint(item, args, M)}${decisionHint(item, r.from, M)}`;
    }
    case "cotrack_footer": {
      const keys = String(args.project || "").split(",").map((k) => k.trim()).filter(Boolean);
      if (!keys.length) throw httpError(400, "missing_field", "project");
      // Without lang the footer speaks the instance language, like everything else here.
      // since: the version number from cotrack_status (a string or, from some clients, a number – 0 included) or an ISO time.
      const since = args.since === undefined || args.since === null || String(args.since).trim() === "" ? null : String(args.since).trim();
      const { text, onlyChanges, others } = await footerResult(db, keys, {
        since, delta: args.delta === true, layout: normLayout(args.layout), lang: optLang(args.lang) || lang, label: args.label || null,
        origin, links: true, session: args.session || null, client: await client(),
      });
      // Several projects with since (D51): empty means this session changed nothing, not that nothing is open – and when other
      // sessions did, the AI hears it: it may have sent the wrong session.
      if (text || !(onlyChanges || args.delta === true)) return text || M.nothingOpen;
      return others ? M.noOwnChanges(others) : M.noChanges;
    }
    case "cotrack_labels": {
      const project = await getProject(db, args.project);
      if (args.from !== undefined && args.from !== null && String(args.from).trim() !== "") {
        const r = await renameLabel(db, project, args.from, args.to, actor, { client: await client() });
        return M.labelRenamed(r);
      }
      const labels = await projectLabels(db, project.slug);
      return labels.length ? labels.map(M.labelCounts).join("\n") : M.noLabels;
    }
    case "cotrack_changes": {
      const project = await getProject(db, args.project);
      const after = Number(args.after) || 0;
      // Also changes of what this project shows or is linked to (D26), written with the other project's code.
      const [{ where, args: scopeArgs }, codes] = await Promise.all([linkedScope(db, project.slug), projectCodes(db)]);
      const { results } = await db
        .prepare(`SELECT id, project_slug, item_ref, action, actor, data FROM events WHERE id > ? AND (${where}) ORDER BY id LIMIT 200`)
        .bind(after, ...scopeArgs)
        .all();
      if (!results.length) return M.noChangesSince(after);
      const lines = results.map((e) => {
        const ref = e.item_ref ? keyLabel(`${e.project_slug}:${e.item_ref}`, project.slug, codes) : e.project_slug === project.slug ? M.project : codes.get(e.project_slug);
        return `${ref} ${e.action} (${M.owners[e.actor] || e.actor})${describeChange(e)}`;
      });
      return `${lines.join("\n")}\n${M.version}: ${results[results.length - 1].id}`;
    }
    default:
      throw httpError(404, "unknown_tool", name);
  }
}

// Compact but complete: every changed field of an event, long texts shortened.
const CHANGE_FIELDS = ["title", "status", "review_note", "mitigates", "resolution", "result", "rationale", "decided_by", "confirmed_by", "owner", "short", "waiting_on", "also_in", "labels", "source", "due", "effort", "benefit", "sized_by", "body", "checked", "unchecked", "to", "name", "repo", "code", "archived"];
function describeChange(e) {
  if (!e.data) return "";
  const d = JSON.parse(e.data);
  if (e.action === "deleted") return d.title ? `: ${d.title}` : "";
  const parts = CHANGE_FIELDS.filter((k) => k in d).map((k) => {
    // One line per change: several sources or a multi-line body are joined with " · ".
    let v = d[k] === null ? "–" : String(d[k]).replace(/\s*\n\s*/g, " · ");
    if (v.length > 80) v = v.slice(0, 77) + "…";
    return k === "title" ? v : `${k}=${v}`;
  });
  return parts.length ? `: ${parts.join(" · ")}` : "";
}

/* ---------------------------------------------------------- JSON-RPC */

// conn: { clientId (the OAuth client of the token, null for the static tokens), client (its origin, see clientOf) }.
async function handleMessage(msg, db, actor, lang, origin = "", conn = { clientId: null, client: async () => ({}) }) {
  const { id, method, params = {} } = msg || {};
  const isNotification = id === undefined || id === null;
  const reply = (result) => ({ jsonrpc: "2.0", id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

  if (!msg || msg.jsonrpc !== "2.0" || typeof method !== "string") return fail(-32600, "Invalid Request");
  if (isNotification) return null; // e.g. notifications/initialized – nothing to answer

  switch (method) {
    case "initialize": {
      // The client names itself only here; /mcp keeps no session, so it is kept at the OAuth client for later calls (D47).
      if (conn.clientId) await saveClientInfo(db, conn.clientId, params.clientInfo);
      const asked = params.protocolVersion;
      return reply({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "cotrack", title: MSG[lang].serverTitle, version: "0.8.0" },
        instructions: INSTRUCTIONS[lang],
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS[lang] });
    case "tools/call": {
      try {
        const text = await callTool(params.name, params.arguments || {}, db, actor, lang, origin, conn.client);
        return reply({ content: [{ type: "text", text }] });
      } catch (err) {
        // Tool errors go back to the AI as readable text so it can correct itself.
        const message = isHttpError(err) ? `${err.message}${err.detail ? `: ${err.detail}` : ""}` : "internal_error";
        if (!isHttpError(err)) console.error(err);
        return reply({ content: [{ type: "text", text: `${MSG[lang].error}: ${message}` }], isError: true });
      }
    }
    default:
      return fail(-32601, `Method not found: ${method}`);
  }
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id",
  "access-control-expose-headers": "www-authenticate, mcp-session-id",
};

/**
 * Entry point for /mcp. Credentials only ever come from the Authorization header:
 *   - "Bearer cto_…" from OAuth (claude.ai, ChatGPT, Claude Code; see src/oauth.js) – always actor "ai",
 *   - "Bearer <token>" with TOKEN_AI / TOKEN_USER (tools without a browser, scripts).
 * The token-in-URL form /mcp/<token> was removed after the switch to OAuth (A31).
 * Without valid credentials the 401 carries WWW-Authenticate, which starts the OAuth flow in the client.
 */
export async function handleMcp(request, env, url) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const header = (request.headers.get("authorization") || "").match(/^Bearer\s+(\S+)\s*$/i);
  const token = header ? header[1] : null;
  const staticActor = token ? await tokenActor(token, env) : null;
  const oauth = token && !staticActor ? await oauthAuth(env.DB, token) : null;
  const actor = staticActor || oauth?.actor || null;
  if (!actor) {
    return rpcResponse({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Unauthorized" } }, 401, {
      "www-authenticate": wwwAuthenticate(url.origin, Boolean(token)),
    });
  }
  if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { allow: "POST", ...CORS } });

  let body;
  try {
    body = await request.json();
  } catch {
    return rpcResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const lang = await serverLang(env.DB);
  const conn = { clientId: oauth?.clientId ?? null, client: clientOf(env.DB, oauth?.clientId ?? null) };
  if (Array.isArray(body)) {
    const answers = (await Promise.all(body.map((m) => handleMessage(m, env.DB, actor, lang, url.origin, conn)))).filter(Boolean);
    return answers.length ? rpcResponse(answers) : new Response(null, { status: 202, headers: CORS });
  }
  const answer = await handleMessage(body, env.DB, actor, lang, url.origin, conn);
  return answer ? rpcResponse(answer) : new Response(null, { status: 202, headers: CORS });
}

// Where this request's changes come from (decision D47), read once and only when a tool writes: for an OAuth token what its
// client said about itself (clientInfo from initialize, client_name from the registration); {} when nothing is known –
// the static tokens, or a client that named nothing – which the event records as "unknown". Never guessed (no User-Agent).
function clientOf(db, clientId) {
  let found;
  return () => (found ??= clientId ? clientOrigin(db, clientId).then((c) => c || {}) : Promise.resolve({}));
}

// The instance language (setting `language`); a failing read must not take the MCP server down, so German then.
async function serverLang(db) {
  try {
    const { language } = await getSettings(db);
    return MSG[language] ? language : "de";
  } catch (err) {
    console.error(err);
    return "de";
  }
}

function rpcResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS, ...extraHeaders },
  });
}
