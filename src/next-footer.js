/*
 * Footer layout "changes" (decision D38): what this session changed and what comes next for the human – short, with links –
 * instead of an overview of everything open, which lives on the board. At most three lines:
 *
 *   neu: [A9 Export](…) · erledigt: [A7 Fußzeile](…) · [3 aus anderen Sessions](…)
 *   Als Nächstes für dich: [D9 Lizenz](…) · [A2 Texte](…) · [A4 Logo](…) (+11)
 *   ☑ Zur Abnahme: [9 Punkte](…)
 *
 * Markdown links, because every chat the footer appears in renders them; unrendered they still read as "[A7 Fußzeile]".
 *
 * Several projects (decision D51, whatever the layout set in the web app): never the full lists. One line per project the session
 * changed, with its name, then the next steps in these projects – projectsFooter, reference and name are one link only in this layout, over MCP the reference alone in the others:
 *
 *   cotrack – neu: D53 Titelkurz · zur Abnahme: A176 Filterleiste · erledigt: A177, A178
 *   Timetracker – neu: I26 Stundensatz · erledigt: W7
 *   Als Nächstes für dich: cotrack D27 Routinen? · Timetracker A18 Abnahme Handy
 */
import { isOpenItem, isProvisional, itemKey, keyLabel, labelFilter, labelList, refLink, sessionKey, shortLabel, sinceVersion, waitKeys, SIZED_KINDS } from "./worker.js";

const TEXT = {
  de: {
    groups: { created: "neu", review: "zur Abnahme", done: "erledigt", dropped: "verworfen", changed: "geändert" },
    more: (n) => `+${n} weitere`,
    moreYours: (n, yours) => (n === yours ? `+${n} weitere für dich` : `+${n} weitere, davon ${yours} für dich`),
    others: (n) => `${n} aus anderen Sessions`,
    next: "Als Nächstes für dich",
    review: "☑ Zur Abnahme",
    reviewCount: (n) => `${n} Punkte`,
    nothing: "Nichts offen für dich",
    board: "Board",
    counts: { user: (n) => `${n} für dich`, ai: (n) => `${n} KI`, review: (n) => `${n} zur Abnahme` },
    idle: "nichts zu tun",
  },
  en: {
    groups: { created: "new", review: "for review", done: "done", dropped: "dropped", changed: "changed" },
    more: (n) => `+${n} more`,
    moreYours: (n, yours) => (n === yours ? `+${n} more for you` : `+${n} more, ${yours} of them for you`),
    others: (n) => `${n} from other sessions`,
    next: "Next for you",
    review: "☑ For review",
    reviewCount: (n) => `${n} items`,
    nothing: "Nothing open for you",
    board: "Board",
    counts: { user: (n) => `${n} for you`, ai: (n) => `${n} AI`, review: (n) => `${n} for review` },
    idle: "nothing to do",
  },
};
const CHANGES_MAX = 5; // own changes named (per project); since usually reaches back to the start of the session, so the latest count
const NEXT_MAX = 3;

/* ------------------------------------------------------------ next steps */

// The order of Next in the web app (nextQueue in src/ui.html, without "Später" and the time filter) – keep both in sync:
// the constants are compared in test/sync.test.mjs, the order itself in test/footer-ui.test.mjs.
const BENEFIT_PTS = { low: 1, medium: 2, high: 3 };
const EFFORT_COST = { XS: 1, S: 2, M: 3, L: 5, XL: 8 };
const DUE_SOON = 2;
const isSizable = (it) => SIZED_KINDS.includes(it.kind);

// The human's open A and D that nothing holds up, best first. today: YYYY-MM-DD (UTC here; the browser uses its own day).
export function nextItems(items, kinds, today = new Date().toISOString().slice(0, 10)) {
  const kindBy = new Map(kinds.map((k) => [k.code, k]));
  const open = items.filter(isOpenItem);
  const byKey = new Map(open.map((i) => [itemKey(i), i]));
  const waiters = new Map(); // key -> keys of the open items waiting for it (also from other projects, ext_next)
  const wait = (k, w) => waiters.get(k)?.includes(w) || waiters.set(k, [...(waiters.get(k) || []), w]);
  for (const i of open) for (const k of waitKeys(i)) wait(k, itemKey(i));
  for (const i of open) for (const w of i.ext_next || []) wait(itemKey(i), w);
  const heldUp = (i) => i.status === "blocked" || waitKeys(i).some((k) => byKey.has(k) || (i.ext_open || []).includes(k));
  const mine = open.filter((i) => {
    const k = kindBy.get(i.kind);
    return k?.actionable && i.status !== "review" && (i.owner || k.default_owner) === "user" && !heldUp(i);
  });
  // benefit along the chain: [points, known] – the item's own, or the best of what waits for it
  const memo = new Map();
  const chainBenefit = (i, seen = new Set()) => {
    const key = itemKey(i);
    if (memo.has(key)) return memo.get(key);
    const known = Boolean(i.benefit && isSizable(i));
    let best = [known ? BENEFIT_PTS[i.benefit] : isSizable(i) ? BENEFIT_PTS.medium : 0, known];
    if (seen.has(key)) return best; // cycle
    seen.add(key);
    for (const r of waiters.get(key) || []) {
      const w = byKey.get(r);
      const [pts, k] = w ? chainBenefit(w, seen) : [0, false];
      if (pts > best[0] || (pts === best[0] && k && !best[1])) best = [pts, k];
    }
    memo.set(key, best);
    return best;
  };
  const cost = (i) => (i.kind === "D" ? EFFORT_COST.S : EFFORT_COST[isSizable(i) && i.effort] || EFFORT_COST.M);
  const score = (i) => {
    const holds = Math.min((waiters.get(itemKey(i)) || []).length, 3) * 0.5;
    return Math.round(((chainBenefit(i)[0] || BENEFIT_PTS.medium) + holds) / cost(i) * 1000) / 1000;
  };
  const urgent = (i) => Boolean(i.due) && Math.round((Date.parse(i.due) - Date.parse(today)) / 864e5) <= DUE_SOON;
  const rank = (i) => [i.status === "doing" ? 0 : 1, urgent(i) ? 0 : 1, urgent(i) ? i.due : "", -score(i), kindBy.get(i.kind)?.sort_order ?? 99, i.created_at || ""];
  const ranked = mine.map((i) => [i, rank(i)]);
  ranked.sort(([, x], [, y]) => {
    for (let n = 0; n < x.length; n++) if (x[n] !== y[n]) return x[n] < y[n] ? -1 : 1;
    return 0;
  });
  return ranked.map(([i]) => i);
}

/* ---------------------------------------------------------------- changes */

// Who a client is, for comparing (D47): its name and the app it registered as; the version may change in between.
function clientKey(c) {
  let v = c;
  if (typeof v === "string") try { v = JSON.parse(v); } catch { return v; } // "unknown"
  return v && (v.name || v.app) ? `${v.name || ""}|${v.app || ""}` : "unknown";
}

// What happened to the items since then: { own: [{ item, group, last }] newest first, others: [item] }.
// Own = by this session: the same session link, or – where one side has none, as in the claude.ai chat – the same client; what
// cannot be told apart counts as own, so the AI never hides its work. Others = the AI in other sessions; what the
// human did on the board is in neither, they know it.
async function changesSince(db, since, items, { session, client }) {
  const byKey = new Map(items.map((i) => [itemKey(i), i]));
  const slugs = [...new Set(items.map((i) => i.project_slug))];
  if (!slugs.length) return { own: [], others: [] };
  const version = sinceVersion(since);
  const { results } = await db
    .prepare(
      `SELECT id, project_slug || ':' || item_ref AS key, action, actor, json_extract(data, '$.status') AS status,
         COALESCE(json_type(data, '$.confirmed_by'), json_type(data, '$.decided_by')) AS decided,
         json_extract(data, '$.session') AS session, json_extract(data, '$.client') AS client
       FROM events WHERE ${version === null ? "at >= ?" : "id > ?"} AND item_ref IS NOT NULL
         AND project_slug IN (SELECT value FROM json_each(?)) ORDER BY id`,
    )
    .bind(version === null ? String(since) : version, JSON.stringify(slugs))
    .all();
  const mine = sessionKey(session);
  const isOwn = (e) => {
    if (mine && e.session) return sessionKey(e.session) === mine;
    return client === undefined || !e.client || clientKey(e.client) === clientKey(client);
  };
  const seen = new Map();
  for (const e of results) {
    if (!byKey.has(e.key)) continue; // deleted since, or not in view
    if (!seen.has(e.key)) seen.set(e.key, { own: 0, others: false, did: new Set() });
    const s = seen.get(e.key);
    s.did.add(e.action === "converted" ? "done" : e.action);
    if (e.status) s.did.add(e.status); // created as done or in review, handed over
    if (e.decided) s.did.add("done"); // a decision (A92) was confirmed, lost its confirmation (null in the data) or changed hands – see its state
    if (e.actor === "ai") {
      if (isOwn(e)) s.own = e.id;
      else s.others = true;
    }
  }
  const own = [], others = [];
  for (const [key, s] of seen) {
    const it = byKey.get(key);
    if (!s.own) {
      if (s.others) others.push(it);
      continue;
    }
    // an idea accepted here is named by what it became (a decision the AI closed that way still waits for a yes)
    if (it.converted_to && !isProvisional(it) && seen.get(`${it.project_slug}:${it.converted_to}`)?.own) continue;
    const group = isProvisional(it) && s.did.has("done") ? "review" // a decision of the AI (A92) waits for a yes
      : ["review", "done", "dropped"].includes(it.status) && s.did.has(it.status) ? it.status
      : isOpenItem(it) && it.status !== "review" && s.did.has("created") ? "created" : "changed";
    own.push({ item: it, group, last: s.own });
  }
  return { own: own.sort((a, b) => b.last - a.last), others };
}

/* ----------------------------------------------------------------- footer */

const labelMatch = (label) => {
  const wanted = labelFilter(label);
  return (i) => !wanted.length || labelList(i.labels).some((l) => wanted.includes(l));
};
const linker = (origin) => (text, hash) => `[${text}](${origin}/#${hash})`;
const itemHash = (i) => `${encodeURIComponent(i.project_slug)}/${i.ref}`;
const oneLine = (s) => s.replace(/\s+/g, " ");
// brackets in a short label would end the link text early
const linkText = (s) => oneLine(s).replace(/[[\]\\]/g, (c) => ({ "[": "(", "]": ")" })[c] || "/");

// "neu: … · erledigt: … · +2 weitere · 3 aus anderen Sessions" – named: the changes to name; name(item, group) writes one of them;
// yours: how many of the rest the human has to react to.
function changesLine({ named, own, others, yours = 0 }, { T, order, name, link }) {
  const parts = Object.entries(T.groups).flatMap(([group, word]) => {
    const list = named.filter((c) => c.group === group).map((c) => c.item).sort((a, b) => order.get(a) - order.get(b));
    return list.length ? [`${word}: ${list.map((i) => name(i, group)).join(", ")}`] : [];
  });
  const rest = own.length - named.length;
  if (rest > 0) parts.push(yours ? T.moreYours(rest, yours) : T.more(rest));
  if (others.length) parts.push(link ? link(T.others(others.length), "/home") : T.others(others.length));
  return parts.join(" · ");
}

// One project, layout "changes" (D38).
// delta: "" when nothing changed since then, as the short line of the other layouts; otherwise there is always an answer.
export async function changesFooter(db, { project, items, kinds, codes, since, delta, lang, label, origin, session, client }) {
  const T = TEXT[lang] || TEXT.de;
  const inLabel = labelMatch(label);
  const link = linker(origin);
  const name = (i) => link(`${keyLabel(itemKey(i), project.slug, codes)} ${linkText(shortLabel(i))}`, itemHash(i));
  const place = encodeURIComponent(project.slug);

  const { own, others } = since ? await changesSince(db, since, items.filter(inLabel), { session, client }) : { own: [], others: [] };
  if (delta && !own.length && !others.length) return "";
  const named = own.slice(0, CHANGES_MAX);
  const lines = [changesLine({ named, own, others }, { T, order: new Map(items.map((i, n) => [i, n])), name, link })].filter(Boolean);

  const next = nextItems(items, kinds).filter(inLabel);
  if (next.length) {
    const rest = next.length - NEXT_MAX;
    lines.push(`${T.next}: ${next.slice(0, NEXT_MAX).map(name).join(" · ")}${rest > 0 ? ` (${link(`+${rest}`, `${place}/next`)})` : ""}`);
  }
  const review = items.filter((i) => (i.status === "review" || isProvisional(i)) && inLabel(i));
  // nothing to add when the first line has just named them
  if (review.some((i) => !named.some((c) => c.item === i))) {
    lines.push(`${T.review}: ${review.length === 1 ? name(review[0]) : link(T.reviewCount(review.length), `${place}/review`)}`);
  }
  return lines.join("\n") || `${T.nothing} · ${link(T.board, place)}`;
}

// "24 für dich · 4 KI · 6 zur Abnahme" – the numbers behind the groups of the full footer (buildFooter), without ideas and warnings.
function countsLine(items, kinds, T) {
  const actionable = new Set(kinds.filter((k) => k.actionable).map((k) => k.code));
  const count = new Map([["user", 0], ["ai", 0]]); // then other people, by name
  let review = 0;
  for (const i of items) {
    if (i.status === "review" || isProvisional(i)) review++;
    else if (isOpenItem(i) && actionable.has(i.kind)) count.set(i.owner || "user", (count.get(i.owner || "user") || 0) + 1);
  }
  const parts = [...count].filter(([, n]) => n).map(([owner, n]) => (T.counts[owner] ? T.counts[owner](n) : `${n} ${oneLine(owner)}`));
  if (review) parts.push(T.counts.review(review));
  return parts.join(" · ") || T.idle;
}

// Which changes are named first when there are more than CHANGES_MAX: what waits for the human's check, then new items they have to
// react to (a question, an action of theirs), then new warnings, then the rest – the latest first within each.
const REACT = 1; // up to here it is theirs to react to
function changeRank({ item, group }) {
  if (group === "review") return 0;
  if (group !== "created") return 3;
  if (item.kind === "D" || (item.kind === "A" && (item.owner || "user") === "user")) return REACT;
  return item.kind === "W" ? 2 : 3;
}

// The name of a project: at most NAME_MAX characters; at the start of a line, Markdown must not turn "# x", "1. x" or "- x" into a
// heading or a list.
const NAME_MAX = 40;
function projectName(p) {
  const chars = [...oneLine(p.name)];
  return chars.length > NAME_MAX ? `${chars.slice(0, NAME_MAX - 1).join("").trimEnd()}…` : chars.join("");
}
const atLineStart = (s) => s.replace(/^(?=(#{1,6}|[-+*])\s|>)/, "\\").replace(/^\d+(?=[.)]\s)/, "$&\\");

// Several projects (D51), for every layout set in the web app: one line per project, by name, then up to three next steps.
// With since only the projects this session changed – changes of other sessions are a number there and give no project a line of
// its own; text "" when it changed nothing (others: how many items other sessions changed then). Without since the server cannot know them: every project with its numbers.
// lists: the items of each project, in the same order; linkNames: reference and name as one link (layout "changes"); linkRefs: in the other layouts the reference alone, for the chat (A184).
export async function projectsFooter(db, { projects, lists, kinds, codes, since, delta, lang, label, origin, linkNames, linkRefs, session, client }) {
  if (delta && !since) return { text: "", others: 0 };
  const T = TEXT[lang] || TEXT.de;
  const inLabel = labelMatch(label);
  const link = linkNames ? linker(origin) : null;
  // An item shown in several of the projects (also_in, D26) counts once: at home, or – when that project was not asked for –
  // in the first one that shows it.
  const placed = new Map(), items = [];
  for (const home of [true, false]) {
    projects.forEach((p, n) => {
      for (const i of lists[n]) {
        if ((i.project_slug === p.slug) !== home || placed.has(itemKey(i))) continue;
        placed.set(itemKey(i), p);
        items.push(i);
      }
    });
  }
  const placeOf = (i) => placed.get(itemKey(i));
  // The reference as it reads in its project's line; with prefix the name goes in front of it.
  const name = (i, { short = true, prefix = "" } = {}) => {
    const ref = !link && linkRefs ? refLink(itemKey(i), placeOf(i).slug, codes, origin) : keyLabel(itemKey(i), placeOf(i).slug, codes);
    const text = [prefix, ref, short ? shortLabel(i) : ""].filter(Boolean).join(" ");
    return link ? link(linkText(text), itemHash(i)) : oneLine(text);
  };

  const shown = items.filter(inLabel);
  const changes = since ? await changesSince(db, since, shown, { session, client }) : null;
  const order = new Map(items.map((i, n) => [i, n]));
  const lines = [], active = new Set();
  for (const p of projects) {
    const own = changes?.own.filter((c) => placeOf(c.item) === p).sort((a, b) => changeRank(a) - changeRank(b));
    if (changes && !own.length) continue;
    active.add(p);
    const text = changes
      ? changesLine({ named: own.slice(0, CHANGES_MAX), own, others: changes.others.filter((i) => placeOf(i) === p),
        yours: own.slice(CHANGES_MAX).filter((c) => changeRank(c) <= REACT).length },
        // without links only what is new or up for review needs its name – what is finished was named in the conversation
        { T, order, link, name: (i, group) => name(i, { short: Boolean(link) || ["created", "review"].includes(group) }) })
      : countsLine(shown.filter((i) => placeOf(i) === p), kinds, T);
    lines.push(`${atLineStart(projectName(p))} – ${text}`);
  }
  const result = () => ({ text: lines.join("\n"), others: changes?.others.length || 0 });
  if (delta || !lines.length) return result();
  // ranked over all items: the order follows chains, also across projects and labels
  const next = nextItems(items, kinds).filter((i) => active.has(placeOf(i)) && inLabel(i)).slice(0, NEXT_MAX);
  if (next.length) lines.push(`${T.next}: ${next.map((i) => name(i, { prefix: projectName(placeOf(i)) })).join(" · ")}`);
  return result();
}
