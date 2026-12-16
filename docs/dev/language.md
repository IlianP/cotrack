# One language for everything

Developer notes moved out of `CLAUDE.md` (A174): how the language is chosen and stored, and which texts and documents exist in both languages. The guard rails stay in `CLAUDE.md`.

- One language for everything (decision D19): ☰ → Sprache saves the instance setting `language` (de|en) on the server; it applies
  to the web app on every device and to what cotrack tells the AI. Not chosen ("Auto", no settings row): the web app follows the
  browser language (de-* → German, anything else → English), the AI gets German. localStorage `cotrack.lang` only caches it
  (`syncLang` in `src/ui.html`). Every UI text lives in `STRINGS` in `src/ui.html` – add new
  texts in both languages (static markup: `data-t` / `data-t-attr`); built-in category names are translated client-side
  (`KIND_EN`). Code and API are English. What cotrack tells the AI is bilingual too: MCP instructions, tool descriptions and
  answers (`INSTRUCTIONS`, `toolList`, `MSG` in `src/mcp.js`) and the text answers of the API (`TEXT` in `src/worker.js`) follow
  the setting `language` (default de); a `lang` in a request wins –
  change both languages together. The OAuth consent page (`PAGE_TEXT` in `src/oauth.js`) and the app manifest follow the
  browser's Accept-Language (`preferredLang`, same rule as the web app). The README exists in two languages: `README.md` (English, default) and `README.de.md` (German) – **change both together**. Methodology and prompt also exist in both languages: `docs/METHODIK.md` ↔ `docs/METHODOLOGY.md` and `docs/PROMPT.md` ↔ `docs/PROMPT.en.md` (current rules at the top of the methodology) – keep all four in sync. The footer language is selected with `lang=de|en` (`src/worker.js`; without it the `language` setting); the English prompt asks for `en`.
  The MCP guide exists in both languages: `docs/MCP.md` ↔ `docs/MCP.en.md` – keep in sync.
