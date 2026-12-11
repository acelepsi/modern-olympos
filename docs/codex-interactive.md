# Codex Package B — authoring, validation and deployment

All new fields are optional. Identity, keywords and quick facts stay on `encyclopedia/{characterId}`; six larger discovery groups use `encyclopedia/{characterId}/discovery/{section}` documents containing `{value: ...}`. No records are migrated or populated automatically. The existing required identity/research fields, draft/published status, designated administrator and published-only public reads are unchanged.

## Optional data contract

| Field | Shape and limit |
| --- | --- |
| `epithet`, `classification` | Text, 120 / 80 characters |
| `keywords` | Up to 10 strings, 40 characters each |
| `quickFacts` | Up to 6 `{label, value}` pairs, 60 / 180 characters |
| `symbols` | Up to 4 `{name, explanation, imageUrl?, source?}`, 80 / 700 / 2000 / 300 characters |
| `timeline` | Up to 6 `{title, description, imageUrl?, source?}`, 100 / 1200 / 2000 / 300 characters, kept in administrator order |
| `discoveryFacts` | Up to 4 `{teaser?, fact, source?}`, 180 / 700 / 300 characters |
| `misconceptions` | Up to 4 `{statement, clarification, source?}`, 220 / 1000 / 300 characters |
| `questions` | Up to 4 `{question, options, correctIndex, explanation, source?}`; 220-character question, 2–4 options of 180 characters, zero-based integer answer index, 700-character explanation, 300-character source |
| `dilemma` | `{scenario, question, positions, reflection?}`; 1200 / 250 / 2–4 strings of 220 / 500 characters |

Images require validated HTTPS URLs without credentials. Source references can be plain citations; complete safe HTTP/HTTPS references become external links. All content is rendered through DOM text APIs. Array and nested-map validation is enforced in both the client and rules. The six child section IDs are `symbols`, `timeline`, `discoveryFacts`, `misconceptions`, `questions` and `dilemma`. Their contents are publicly readable only while the parent character is published. These paths must never contain private profiles or classroom data. Bounded rule functions explicitly check every permitted row, including the final row. Tests cover a single atomic batch containing the parent and all maximum-size discovery collections. Firestore rejected combined validation in a single document because it exceeded the 1,000-expression budget; validating bounded sections independently preserves full validation without a backend service.

## Administrator use

Open Encyclopedia in the existing dashboard. Basic Identity remains open; the other authoring groups expand as needed. Add/remove collection rows and use Move up / Move down to order them. Answer numbers in the editor are 1–4; the stored answer index is zero-based. Enter keywords, quiz options and dilemma positions one per line. Empty optional groups are omitted when saved.

Preview privately validates the current draft and uses the same public components without writing or publishing. A preview may load validated public image URLs; do not use confidential image endpoints. Changing entries or signing out clears the preview and optional drafts. Save entry remains the only save/publication action. When discovery groups change, one atomic batch saves the parent and all six sections; a failed batch cannot publish partial content. Legacy-only edits keep their existing single-document save. Existing research and related-trial IDs are preserved when optional content changes. No identities, votes, answers or reflection text are collected.

Overview appears only when quick facts or discovery facts exist; otherwise a legacy entry opens on its first research tab. The summary appears once in the hero. Quiz state, selected dilemmas and reveals last only while that character view is mounted and are reset when switching characters or refreshing.

## Tests (local synthetic data only)

```powershell
npm ci
npm test
npm run test:security
npm run test:local:integration
node tests/codex-interactive.browser.cjs
```

Use the existing Windows emulator setup documentation for Java/Chrome prerequisites. `CHROME_BIN` may point to the installed Chrome executable. CI runs the full existing regression, emulator and browser suites. Its `codex-interactive-mythology` artifact contains enriched public profiles and administrator editor screenshots at desktop and mobile widths; the existing Codex artifact compares legacy layouts with main. Fixtures never access production services.

## Deployment — project owner only, after review and merge

The new rules must be deployed before the new website so optional data can be saved. The old website's legacy documents remain valid under the new rules. No Firebase Console settings or existing records need changing. Discovery subcollection documents are created only when the administrator explicitly saves optional content.

Replace the two placeholders below locally with the **existing** project ID and designated administrator Auth UID. Keep the checked-in rules template unchanged; never deploy its placeholder directly.

```powershell
$projectId = "YOUR_EXISTING_PRODUCTION_PROJECT_ID"
$adminUid = "YOUR_EXISTING_ADMIN_AUTH_UID"
npm ci
npm run prepare:launch -- --admin-uid $adminUid
if ($LASTEXITCODE -ne 0) { throw "Launch preparation failed" }
npx firebase deploy --only firestore:rules --project $projectId
if ($LASTEXITCODE -ne 0) { throw "Rules deployment failed; do not deploy the website" }
npx firebase deploy --only hosting --project $projectId
```

The existing hosting predeploy prepares `dist`; it includes `encyclopedia-structure.js`, `encyclopedia-interactive.js` and `encyclopedia-editor.js`. No new dependencies or backend are needed. Reload/close older administrator tabs after deployment before editing enriched entries: an already-loaded legacy editor does not know the new fields. Browser responses and externally hosted images/fonts still depend on network availability. No deployment is performed by this change or its CI.
