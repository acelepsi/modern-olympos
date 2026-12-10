# Courtroom reading experience

Based on main `45bcd5d` (PR #24). This is a client presentation change, not a migration or a new trial workflow. No production Firebase data was read or changed.

## What readers see

- The public argument columns and toolbar are centered at up to 1460px; the existing architectural dossier remains full width with its independently positioned roster handle. Titles, portrait containment/Ω fallback and simultaneous trial-period indicators remain.
- Body text is 1.075rem with 1.7 line height and a maximum measure of 70ch. Alias, public school label, local country flag, UTC submission date (when valid), citation chip and argument text have separate, readable hierarchy. Burgundy and navy surfaces have restrained 4px accents and opaque sticky side headings.
- Blank lines create safe paragraph elements, CRLF/CR become LF for display, and meaningful single line breaks, indentation and lists remain literal text. No student text is interpreted as HTML and nothing is rewritten in Firestore.
- Long arguments and case briefs initially show a real text excerpt sized to about eight rendered lines. The full text is hidden with an accessible disclosure button, rather than visually clipping an accessible block. Short arguments have no unnecessary control. Resizing and font loading recalculate previews; toggles expose `aria-expanded`/`aria-controls`. Full text stays available through Read full / Show less and printing.
- The toolbar searches public text and aliases, filters by currently permitted school labels, sorts oldest/newest, provides Both Sides / Prosecution / Defense, and expands/collapses the loaded record. Missing/malformed dates sort last; equal/unknown dates use stable submission IDs. No timestamps are invented or modified. IDs are not displayed as argument reference numbers.
- Counts distinguish arguments visible in the current view from the total public record, with per-side matching totals. On mobile, Both Sides retains the existing accessible tabs. Secondary controls use a native keyboard-accessible disclosure to keep the toolbar compact. Single-side modes center the selected column. There are no independent column scrollbars.

## Public data and live updates

`court-reading.js` has no Firebase client, private collection access, external metadata fetch, storage or persistence. It receives the existing published-submissions listener and the existing protected two-field school attribution copies. It does not use student profiles, directory assignments, roster consent or ballots for filtering. School options contain only labels already approved for public argument display; Without displayed school makes no assertion about a student's private affiliation or permission.

`school-attribution.js` adds an optional backward-compatible callback and per-card disposer. Cached/pending/unpermitted/removed labels are suppressed and removed from the filter; delayed callbacks after disposal or trial changes are ignored. Identical approved snapshots do not reset filters. Ordinary source updates retain card nodes, expanded state and existing attribution subscriptions. New/removed posts start/stop only the needed public attribution listener. Search, sorting and expansion create no new Firestore queries or indexes. The original public-submission schema already exposes `authorUid` in its network documents; removing that pre-existing limitation requires a separate public projection. This change does not add it to rendered cards, search, dates or school labels.

Reading controls are page-memory state, reset when the active trial changes. Reloading loses that state intentionally. There is no jury reading-progress collection, permanent argument numbering or new local/session storage. Existing session generations, argument drafts, editing, authorization, PR #24 voting periods, private editable ballots and final tally logic are unchanged. Selecting a student's submission for editing can still reveal the correct side even from a single-side focus mode.

## Moderation advisory

The existing administrator review query already reads the selected trial's submissions. The advisory compares pending and published records with the same private author UID and side after whitespace/line-ending normalization. It reports identical-text peers without rewriting content or altering, blocking, merging, rejecting or deleting submissions. Different authors/sides/trials and draft/returned records are not counted. It is exact normalized matching, not plagiarism detection or semantic similarity. Existing moderation permissions and stale-request guards remain.

## Printing and archives

Courtroom printing expands the complete loaded public record on both sides, including arguments hidden by reading filters. It omits previews, reading controls, private composers/My Submissions and private jury fields. Sticky headings become static. The native Chrome PDF path is tested. Completed-trial archive rendering and its print stylesheet are unchanged and remain untruncated.

## Release

Run `npm.cmd test` / `npm.cmd run test:all`, the five existing browser scripts and `node tests/court-reading.browser.cjs`, then `npm.cmd run prepare:site`. The static build/local server include the new module. Release the reviewed website using the existing owner-controlled hosting-only process and refresh browser tabs. CSS cache versions are updated where needed. No Firestore rules, indexes, schemas, credentials, Console settings, dependencies or backend services change. Keep the current PR #24 rules; do not deploy a rule template or recreate/modify the active Medusa trial for this release. Nothing has been deployed or merged automatically.

## Synthetic visual verification

The new HTTP Chrome fixture loads the actual reading, attribution and tab modules with 24 synthetic published arguments: near-5000-character bodies, short/medium text, paragraphs/lists, literal hostile markup, long aliases/school names, missing dates/labels and historical HTTP/current HTTPS citations. It exercises search, school revocation, deterministic sorting, single-side views, disclosures, keyboard navigation, focus restoration, sticky headers, live additions/removals, identical submission IDs across trial switches and full-text native PDF printing. Browser connections outside the loopback fixture are blocked.

Layouts are checked at 320, 375, 768, 1024, 1440, 1920 and 2560px. Before/after screenshots use the same synthetic data and viewport: baseline `court.html`, `style.css` and original `renderPost` from the PR base, versus the updated components. The baseline removes its empty placeholders exactly as the original listener did. Screenshots include 1440px desktop and 375px mobile dossier and court-record views. They show larger/clearer metadata, shorter initial text blocks, useful reading controls and a compact mobile toolbar; no real student content or portraits are captured.

CI uploads `courtroom-reading-experience` with `before/` and `after/` PNGs (7-day retention). Locally the same artifact is in `/workspace/work/court-reading`. Reproduce with `READING_BASELINE_DIR` pointing at baseline HTML/CSS/app files and `READING_SCREENSHOT_DIR` selecting an output folder; omit the baseline variable for the final view. See the PR for executed local and CI test totals and environment limitations.

Known limits: search is literal normalized text, school filters depend on currently authorized snapshots, duplicate advice is exact matching, and reading preferences do not survive reloads. Previously read/printed public labels cannot be recalled. Tests are synthetic; no live student session, production Medusa data or physical printer was accessed. Current browsers with native details, ResizeObserver and the project's existing dialog support are recommended.
