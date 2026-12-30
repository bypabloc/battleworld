# ADR-003: Languages with i18next and locked translations

**Status:** accepted, not published · **Date:** 2026/12/30 · **Decision:** D-0039, D-0040

## Context
The site was written in Spanish inside the code: HTML, scripts, domain data and the 42 research sheets. It now speaks Spanish, English and Brazilian Portuguese, and more languages or sheets may come. The texts must live in one place, and a translation must not go stale in silence when the research changes.

## Options considered
| Option | Pros | Cons | Outcome |
|---|---|---|---|
| Own dictionary with `Intl` | No dependency | Plurals, placeholders and namespaces to maintain by hand | Rejected |
| i18next | Standard JSON that translation tools read, plurals by `Intl.PluralRules`, no framework needed | One more dependency in the first load | Chosen |
| Paraglide | Typed, only the used texts travel | Compiler and generated code; little gain for long sheets loaded by file | Rejected |
| intl-messageformat | ICU messages | Only formats; loading and switching would be ours | Rejected |

## Decision
- `src/web/locales/<language>/` holds every text: `ui.json` (interface), `domains.json` (short text of each domain and names of the cast) and `zones/<slug>.json` (long sheets).
- `src/web/src/i18n/` is the only code that knows about languages. `langs.ts` lists them; `index.ts` loads one, fills the page and formats dates with `Intl`.
- The code holds keys and codes, never a word that is shown: a claim is `unconfirmed`, not "por confirmar"; the cast is named by its English name.
- Only the chosen language is downloaded. It comes from `?lang=`, then the saved choice, then the browser, then Spanish. Changing it does not reload the map.
- Spanish stays the source. `npm run research` takes it from `research/domains/`, and stops if a translation is missing, has other placeholders, or was made from a Spanish text that has since changed (`locales/lock.json` keeps a hash of each). `npm run i18n:lock` accepts the current translations.

## How to
- **Change a text:** edit it in the three languages, run `npm run i18n:lock`. Sheets in Spanish are edited in `research/domains/`, not in `locales/es/zones/`, which is generated.
- **Add a language:** add it to `langs.ts`, create `locales/<code>/` with the same files, add its `hreflang` line in `index.html`, run `npm run i18n:lock`.

## Consequences
- Every new sheet or correction now has to be written three times before it can be published.
- The lock proves that a translation was accepted, not that it is good. English and Portuguese were translated by the agent and no native speaker has reviewed them.
- The page is one HTML file in Spanish that changes language in the browser: search engines that do not run scripts, and link previews, only see Spanish.
