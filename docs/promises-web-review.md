# Promise Tracker local web review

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
