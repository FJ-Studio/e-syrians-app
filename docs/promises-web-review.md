# Promise Tracker local web review

## Merge-readiness follow-up

Public server reads can sign a per-visitor identity using the dedicated,
server-only `PROMISE_READ_PROXY_SECRET`, matched to the API value. On
Vercel, the identity comes only from its `x-vercel-forwarded-for` address;
neither a browser-provided reader ID nor a generic forwarding header is
trusted. The raw address and secret are never forwarded. Signatures are
short-lived and bound to the target path/query, and outgoing reads refuse
redirects. The API retains the 60/minute quota for each reader and normal
IP limiting for direct/invalid requests. This setting is intentionally
unconfigured in this checkpoint; rollout requires configuring both sides
and applying the API's documented cache/worker reload procedure. No
production environment, Didit flag, or live AI setting is changed here.

Reopened promise forms consume the API's private `responsibility_labels`
metadata for office-term references, including person, role and
institution. Labels match exact saved references rather than row indexes
and remain display-only: editing or resubmitting retains the original IDs
and never adds label metadata to the write payload. Older responses and
unresolved/unapproved labels retain a safe generic fallback. Arabic,
English and Kurdish labels render as escaped text with automatic bidi
direction.

This checkpoint is local-only on `promises-tracker`. It does not enable live AI or change Didit, production, or mobile.

## Review data

The API's opt-in `PromiseReviewSeeder` is restricted to `local`/`testing`, uses the real editorial services, and never runs from the default database seeder. It is additive and repeatable within a calendar month; it does not overwrite existing accounts or promises. Sources use `https://example.org/fictional-promises/…`.

The local directory contains a fictional library service, a fictional director and an institutional role, with reviewed Arabic/English/Kurmanji names. The nine public promises cover an exact day, a range, a month-only deadline, a relative deadline with wording and anchor, a past deadline, no deadline, a published extension, a formal assessment, and an approved community update. A private person-and-role draft and a changes-requested example are available to the fictional review member in My submissions.

Seed dates use the current Damascus month. For the December 2026 review:

- `/en/promises?month=2026-12&day=2026-12-09`: exact-day, range and month-only groups; independent selected-day count; date token and actions.
- `/en/promises?month=2026-10`: empty month and next-deadline jump.
- `/en/promises?view=list`: month groups, relative wording/cutoff/anchor, undated group, distinct deadline and assessment chips.
- `/en/promises/directory`: search, official and institution profiles, role dates and related promises.
- `/en/promises/record`: one form surface, required markers, language selects, Save draft and Submit for review.
- `/en/promises/directory/propose/official`: app-language defaults and optional role fields shown directly.
- `/en/promises/submissions?kind=official`: private draft and requested-change examples; reviewed submissions remain read-only.

The fixture member is `promises-review-member@example.test` and uses the existing local `DemoDataSeeder` password. Do not use these fixture accounts outside local development.

## Semantics and limits

- The selected day is fetched independently of the month preview and uses its own API total and pagination.
- Calendar dots indicate exact days/relative cutoffs. Ranges use bars, today uses a small number ring, and month-only deadlines have a separate month row, not a fabricated day.
- The grid reserves six week rows. Elsewhere this month opens at desktop width and collapses on narrow screens; its note explicitly describes the loaded-month scope.
- The next-deadline shortcut includes range endpoints; month/year precision navigates without assigning an exact day. Empty-month lookahead is bounded to 366 inclusive days and only uses a complete response. It does not guess a global nearest deadline from a truncated page.
- Deadline sorting/grouping uses the complete API result only. If it exceeds the bounded read, server pagination and publication ordering are retained.
- Filters are staged in a HeroUI dialog. Cancel/Escape discard un-applied selections; Apply preserves the active view, search and selected day, and resets pagination. Officials and institutions each have one searchable, paginated control.
- Live AI is not needed for review. Pending summaries fall back to the preserved original text.

## Verification

Run `npm test`, `npm run types`, and ESLint on the changed Promise Tracker files. API fixture regressions run in the isolated SQLite test database with `APP_ENV=testing DB_CONNECTION=sqlite DB_DATABASE=:memory:`. Never run `migrate:fresh` against the local review database.

Visual checks should cover 1440px and 390px, Arabic RTL, English and Kurdish, light/dark, public detail/history/update states, directory profiles, signed-out contribution gates and signed-in forms. Local review is not evidence of a deployment or a store release.

Completed browser checks for this checkpoint: desktop calendar, narrow Arabic light/dark calendar without horizontal overflow, populated list, searchable official filter and Apply, Escape dismissal, empty-month next-deadline navigation, published extension/history, approved community update, Kurdish directory and both profile types, signed-out contribution gate, signed-in record/official forms, and private draft/requested-change/approved submission states. Draft editing/resubmission is also covered by mocked regressions; the requested-change fixture is left unmodified for review.

The calendar follow-up uses fixed circular day targets, a continuous soft range band with rounded week edges (not individual outlined boxes), compact navigation, and a neutral month-precision count row. Today remains a small number ring, and the six-row geometry and URL/API date semantics are unchanged.

## Promise Detail follow-up (review section 7)

- Deadline state uses a bordered chip, distinct from the editorial assessment pill. Both explain that time passing does not itself decide whether a promise was fulfilled.
- Detail reuses the shared date token, including readable ranges; numeric endpoints stay in chronological order in RTL. Calendar links preserve precision: exact/relative deadlines select their real day, ranges/month-only deadlines open a month, and year-only/unknown deadlines do not invent a month or day.
- The statement date belongs to the title header. Subject/area chips are labeled, and responsible officials/institutions link to their localized directory profiles.
- Original-language labels appear only when the language differs from the reader's language. Latin titles retain their text direction but align to the Arabic page start. Publication timestamps use the same written Syrian months and Western digits as civil dates.
- No dashed summary surface is rendered for pending/empty/original-fallback summaries. Saved current/stale summaries and actual previews retain their labels and coverage information.
- Sources identify the publisher and actual URL domain. The API does not supply an article title, so the interface does not invent one. Unsafe URL schemes remain unlinked.
- History omits credits identical to the canonical Publication credits record, but preserves different actors and timestamps. Timeline update attribution is unchanged.
- Tab/Open Graph/Twitter metadata uses the public original title and an original-text excerpt. Reads remain guest-only, no-store, with request-scoped deduplication; missing/unavailable results use a no-index fallback instead of retaining an old title.

The section-7 browser review covered the fictional range fixture in English and Arabic at 1440px and 390px: layout/order, no horizontal overflow, missing-summary suppression, source domains, profile links, written dates, and real document/sharing metadata. Tests additionally cover deadline precision, language variants, summary variants, event-credit differences, safe sources and metadata after takedown. This follow-up does not repeat the full earlier contribution workflow or enable live AI.

## Calendar, List and Detail polish

The shared soft-indigo masthead uses the site's existing palette, typography and HeroUI 2 tokens. The design-taste pass emphasizes spacing and content hierarchy, without adding decorative imagery, invented statistics, new packages or a theme upgrade.

- Calendar and agenda are independently sized surfaces; a long agenda no longer stretches a blank calendar column. Six-week geometry, dots/range bands, selected-day results, precision and URL behaviour are unchanged. The selected date has a solid indigo token.
- List remains a flat, divided list, with subdued month headings, clearer date tokens and more comfortable row spacing. Assessment colour comes only from the editorial finding; a passed deadline never becomes a failure assessment.
- Detail gives the original statement a larger, quoted reading treatment. Deadline and assessment share one context panel; audit history and credits use a quieter, unboxed rail. The phone reading order is unchanged.
- The header supports narrow controls below the description, logical RTL alignment and dark-mode tinting. Source/back links use the existing lighter indigo token in dark mode.

Automated checks include the masthead and layouts in English/Arabic/Kurdish, flat list grouping and return links, accessible date-token precision, named deadline/assessment regions, semantic findings and dark-mode link classes. Full web suite: 504 passing tests, plus TypeScript, scoped ESLint, translation parity and whitespace checks.

Browser checks for the polish covered desktop Calendar/List/Detail in English, phone-width Calendar/List/Detail in Arabic, the English phone list, and the Kurdish desktop list. Dark-mode checks covered the assessed detail and Arabic phone calendar; the original light theme was restored and temporary viewport overrides were removed. No horizontal overflow was observed. Keyboard Enter opened Filters and selected a calendar date; Escape dismissed the dialog, restored trigger focus and preserved the query. The footer's localized Promises link remains in Explore between Polls and Feature requests.

An intermittent local filter-read failure was also observed during the walkthrough. API logs at `2026-12-24 19:13:51 UTC` identify a MySQL deadlock in the database-backed rate limiter's `cache` insert, before the controller read. The three filter endpoints returned successfully afterwards and the reloaded dialog showed its options. This is a separate local runtime issue, not a visual fix: API code, cache configuration, rate limits and data were left unchanged.

## Cache recovery and flat-surface follow-up

The subsequent API checkpoint handles the observed transient deadlock with a Promise-public-read-only cache-store wrapper. It retries individual database-cache operations, not controllers or event listeners, and retains the quota, TTL, keys and selected store. Thirteen deterministic regressions cover recovery, exact counter mutation, the shared 60/minute quota and expiry, exhaustion, unrelated failures, and isolation from other stores/route limiters. All 190 Promise API tests passed; a local 12-request filter burst (six concurrent) returned HTTP 200 for every request. No production, environment, cache-driver, data or Didit settings were changed.

Promise Tracker surfaces and view switches are now consistently flat across Calendar, List, Detail, the directory and contribution panels. List/filter select triggers also disable HeroUI's small default shadow. Subtle borders and background tints provide structure; keyboard focus outlines and the Today ring remain. Shadow regressions are included in the 505-test passing web suite. Browser checks confirmed loaded filter options and no decorative shadows on the detail and list panels.
