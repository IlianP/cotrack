// Finds the deadline or coming date an item's text names (A183), in German and English. No imports: the tests load it directly.
const MONTHS = ["jan", "feb", "mär", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"];
const MONTHS_EN = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(?:januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|january|february|march|may|june|july|october|december)";
const WEEKDAY = "(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|monday|tuesday|wednesday|thursday|friday|saturday|sunday)";
const UNTIL = "(?:bis|spätestens|by|until|before|no later than)";
const FILLER = `(?:(?:spätestens|zum|am|den|dem|the|${WEEKDAY},?)\\s+)*`;
// Words that name a deadline by themselves ("Zahlungsfrist", "innerhalb von zwei Wochen") – not "keine Frist", "kurzfristig".
const DEADLINE_RES = [
  /(?<!(?<!\p{L})(?:keine?|ohne|no|without)\s)(?<!\p{L})\p{L}*(?:frist|deadline)(?:gerecht)?(?!\p{L})/iu,
  /(?<!\p{L})(?:fällig (?:am|bis|zum|in)|due (?:on|by|in))(?!\p{L})/iu,
  /(?<!\p{L})(?:innerhalb|binnen|within)\s+(?:von\s+)?[\p{L}\d]+\s+(?:tagen?|wochen?|monaten?|days?|weeks?|months?)(?!\p{L})/iu,
  new RegExp(`(?<!\\p{L})${UNTIL}\\s+${FILLER}(?:(?:ende|anfang|mitte|(?:the )?end of)\\s+(?:${MONTH}|des monats|des jahres|(?:the )?month|(?:the )?year)|${WEEKDAY})(?!\\p{L})`, "iu"),
];
// Dates: 2027-01-15, 15.1.2027, "bis 15.1.", 15. Januar (2027), January 15(, 2027).
const TEXT_DATE_RE = new RegExp(
  `(?<![\\p{L}\\d.-])(?:(?<lead>${UNTIL}|am|zum|on)\\s+${FILLER})?(?:(?<iso>\\d{4}-\\d{2}-\\d{2})|(?<d>\\d{1,2})\\.\\s?(?<m>\\d{1,2})\\.(?<y>\\d{4}|\\d{2})?|(?<d2>\\d{1,2})\\.?\\s(?<mon>${MONTH})(?:\\s(?<y2>\\d{4}))?|(?<mon3>${MONTH})\\s(?<d3>\\d{1,2})(?:,?\\s(?<y3>\\d{4}))?)(?![\\p{L}\\d])`,
  "giu",
);
const DAY_MS = 86400000;
const monthOf = (name) => Math.max(MONTHS.indexOf(name.slice(0, 3).toLowerCase()), MONTHS_EN.indexOf(name.slice(0, 3).toLowerCase())) + 1;
// Milliseconds of a date in the text, null when there is no such day. Without a year: the one closest to today.
function textDate({ iso, d, m, y, d2, mon, y2, d3, mon3, y3 }, todayMs) {
  const [yy, mm, dd] = iso ? iso.split("-").map(Number)
    : [y ?? y2 ?? y3, m ?? monthOf(mon ?? mon3), d ?? d2 ?? d3].map((v) => (v === undefined ? null : Number(v)));
  const at = (year) => {
    const t = new Date(Date.UTC(year, mm - 1, dd));
    return t.getUTCMonth() === mm - 1 && t.getUTCDate() === dd ? t.getTime() : null;
  };
  if (yy !== null) return at(yy < 100 ? 2000 + yy : yy);
  const year = new Date(todayMs).getUTCFullYear();
  return [year - 1, year, year + 1].map(at).filter((t) => t !== null)
    .sort((a, b) => Math.abs(a - todayMs) - Math.abs(b - todayMs))[0] ?? null;
}
// The passage of an item's text that names its deadline or a coming date, null without one. Links and ticked sub-items do not count.
export function namedDate(text, today = new Date().toISOString().slice(0, 10)) {
  const plain = String(text || "").replace(/https?:\/\/\S+/g, " ").split("\n").filter((l) => !/^\s*[-*] \[x\]/i.test(l)).join("\n");
  const todayMs = Date.parse(today);
  for (const hit of plain.matchAll(TEXT_DATE_RE)) {
    const { lead, d, y } = hit.groups;
    if (d && !y && !lead) continue; // "Abschnitt 2.1." is no date
    const t = textDate(hit.groups, todayMs);
    // Today counts only as a deadline ("bis 29.12."), not as the day of a note ("Stand 29.12.2026").
    if (t !== null && (t >= todayMs + DAY_MS || (t === todayMs && lead && !/^(am|zum|on)$/i.test(lead)))) return hit[0].trim();
  }
  for (const re of DEADLINE_RES) {
    const hit = re.exec(plain);
    if (hit) return hit[0].trim();
  }
  return null;
}
