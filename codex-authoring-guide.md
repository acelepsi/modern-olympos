# Mythology Content Studio — authoring guide

This is a local JSON authoring format, not an AI service. The platform sends no content to an AI provider. Only the designated administrator can import. Never include student data.

## Format and workflow

Use {"schemaVersion":1,"characters":[...]} with 1–20 characters; maximum UTF-8 file size 12 MiB. Download codex-import.schema.json for the machine-readable structural schema. Runtime checks also verify URL parsing, answer-index relationships, related trial existence and duplicates. Length limits use JavaScript UTF-16 code units (some emoji count as two); generic JSON Schema tools may count Unicode code points differently.

1. Download the blank, batch or complete Athena example. Blank templates intentionally need name, tradition and introduction filled before validation. Omit dilemma until it is complete.
2. Upload a local file or paste JSON. Source remains editable. Validate the COMPLETE package before writes. Fix every error, including those in unselected characters. No invalid fields are discarded or truncated. Outer whitespace and HTTPS URL serialization use the existing manual-editor normalizations; paragraph breaks inside text are preserved.
3. Review names, traditions, sections, questions and duplicate status. Select All / Deselect All only affect eligible new records. Explicit Private preview uses the public Codex components without writes. All external images are omitted from this preview; original validated URLs remain in the draft. No image is fetched during file loading, validation or import.
4. Import selected entries. EVERY entry is forced to draft, even if status says published. Writes are sequential. One character and its discovery documents are atomic; the complete batch is NOT atomic.
5. Inspect imported, skipped and failed/unconfirmed results. Retry failed rows using the same source and review. Stable IDs and create-only transactions prevent duplicate retries and overwrite. A successful but unacknowledged save is verified against the complete intended draft on retry. Revalidating the source skips existing matches.
6. Open a draft in Manual Character Editor. Review facts, sources, imagery and interactions. Only then explicitly choose Published and Save entry. Existing publication requirements still apply.

Existing matches (normalized name plus tradition, ignoring case, accents, repeated whitespace and supported tradition aliases such as Greece/Greek) are always skipped. Update existing characters in the manual editor. This is potential-duplicate detection, not scholarly identity resolution: Athena and Athene may need human comparison. Different unknown tradition labels stay distinct. Concurrent manual-editor creation cannot enforce global name uniqueness without a new unique index; refresh before importing. Import transactions protect deterministic import IDs.

Signing out or switching accounts clears the source, file selection, preview and pending UI. An operation already committed on the server cannot be undone by signing out; any such record remains a private draft. No further characters are scheduled after the context changes. Source editing invalidates the review. Never put passwords, tokens or private personal data in a package.

## Core fields

All core keys below are required strings. Optional-content keys must still be present as an empty string when unknown. name, tradition and introduction must contain non-whitespace text. Other core fields may be empty in a draft; biography, actions, perspectives and sources must be nonempty before manual publication.

| Field | Maximum | Meaning |
| --- | ---: | --- |
| name | 100 | Character name |
| tradition | 80 | Teacher-defined mythology tradition; distinguish Greek and Roman accounts |
| introduction | 500 | Short B1 summary |
| biography | 8000 | Birth, family and background; blank lines separate paragraphs |
| actions | 8000 | Major myths and actions; distinguish versions |
| perspectives | 8000 | Ancient accounts and clearly marked modern interpretations |
| portraitUrl | 2000 | Optional-content HTTPS image URL, no credentials; empty when rights unknown |
| sources | 4000 | Reliable primary and secondary references, one per line; no invented quotations or citations |
| relatedTrialId | 80 | Optional-content existing trial document ID: lowercase letters, numbers, hyphens; empty if none |

status is optional, draft or published only. It never controls import publication: imports are always draft. Unknown keys anywhere are rejected. No dates, IDs, HTML wrappers or student identifiers belong in a character. Text renders literally rather than as HTML.

## Optional structured fields

Omit optional groups or use empty arrays when unavailable. Do not use null. Optional strings inside a supplied group may be omitted or empty; all other group strings are required and non-whitespace.

- epithet: Character title or epithet, optional string, 0–120 characters.
- classification: Classification, optional string, 0–80 characters.
- keywords: optional array, 0–10 nonempty strings, maximum 40 characters each.

### quickFacts

Optional array, 0–6 objects, in supplied display order. No extra keys.

- label: Label; required string, 1–60 characters.
- value: Value; required string, 1–180 characters.

### symbols

Optional array, 0–4 objects, in supplied display order. No extra keys.

- name: Name; required string, 1–80 characters.
- explanation: Meaning; required string, 1–700 characters.
- imageUrl: Image URL (optional HTTPS); optional string, 0–2000 characters. Empty or valid HTTPS URL with no embedded credentials; verify suitability and reuse rights.
- source: Image credit / source (optional); optional string, 0–300 characters.

### timeline

Optional array, 0–6 objects, in supplied display order. No extra keys.

- title: Event title; required string, 1–100 characters.
- description: Description; required string, 1–1200 characters.
- imageUrl: Image URL (optional HTTPS); optional string, 0–2000 characters. Empty or valid HTTPS URL with no embedded credentials; verify suitability and reuse rights.
- source: Source reference (optional); optional string, 0–300 characters.

### discoveryFacts

Optional array, 0–4 objects, in supplied display order. No extra keys.

- teaser: Question or teaser (optional); optional string, 0–180 characters.
- fact: Fact or explanation; required string, 1–700 characters.
- source: Source reference (optional); optional string, 0–300 characters.

### misconceptions

Optional array, 0–4 objects, in supplied display order. No extra keys.

- statement: Common belief or statement; required string, 1–220 characters.
- clarification: Clarification / alternative interpretation; required string, 1–1000 characters.
- source: Source reference (optional); optional string, 0–300 characters.

### questions

Optional array, 0–4 objects, in supplied display order. No extra keys.

- question: Question; required string, 1–220 characters.
- options: required array, 2–4 nonempty answer strings, maximum 180 characters each.
- correctIndex: required INTEGER, ZERO-BASED (0 is first option); 0–3 and less than options.length. The manual editor shows answer numbers starting at 1.
- explanation: Explanation; required string, 1–700 characters.
- source: Source reference (optional); optional string, 0–300 characters.

### dilemma

Optional single object, not an array. Omit it if uncertain; do not supply {} or null. No correct answer, scoring or saved student response.

- scenario: Scenario; required string, 1–1200 characters.
- question: Ethical question; required string, 1–250 characters.
- positions: required array, 2–4 nonempty strings, maximum 220 characters each.
- reflection: Reflection prompt (optional); optional string, 0–500 characters.

## Research responsibility

STRUCTURAL VALIDATION IS NOT FACTUAL VERIFICATION. Teachers must check every claim, reference and image right. The synthetic Athena example is an original educational development fixture, not an authoritative historical edition; it is never automatically inserted. It distinguishes Greek sources from Ovid’s later Roman literary account of Minerva. Images are deliberately empty. Narrative timeline order does not claim a universal ancient chronology.

## External AI prompt (English)

Copy the downloaded schema and complete example into your external assistant, then use:

> Prepare a Modern Olympos schemaVersion 1 JSON package for [CHARACTER(S)] with 1–20 characters. Follow the supplied exact field names, types and all string/collection limits. Return valid JSON ONLY, with no Markdown fences or surrounding commentary. Write at B1 English level for students aged 14–18. Use clear, engaging, respectful language. Include identity, research, quick facts, symbols, a narrative timeline, discovery facts, misconceptions, meaningful knowledge questions and an ethical dilemma where evidence supports them. Distinguish ancient sources from modern interpretations and significant differences between myth versions. In particular distinguish Greek traditions from later Roman literary accounts. Use reliable primary and secondary sources; give checkable author/work/book or section references. Do not invent quotations, citations, dates or historical claims. Paraphrase in original language; do not copy copyrighted prose. Leave uncertain optional strings empty, arrays empty, or omit incomplete optional objects rather than inventing information. Never use null. Include image URLs only when suitability and reuse permissions are verified; otherwise use empty strings. Use zero-based correctIndex pointing to an existing option. No real student data or authentication identifiers. Set status to draft and relatedTrialId to an empty string unless an existing ID has been supplied. Do not claim that schema validity proves historical accuracy.

## Local checks and Windows PowerShell deployment (owner only)

No Firebase rules, indexes, schema migration, student permissions, AI keys or new services are required. Imported parent/discovery records use the existing model and existing designated-administrator rules. Deploy website files together so imports resolve correctly. Existing production records are not modified by deployment. Do not import the Athena example into production unless deliberately reviewed and selected.

After the draft PR has been reviewed and merged, run from your existing project folder:

```powershell
git switch main
git pull --ff-only origin main
npm ci
npm run test:all
node tests/content-studio.browser.cjs
npm run prepare:site
# Only when you intentionally authorize a production website deployment:
npx firebase deploy --only hosting --project YOUR_EXISTING_FIREBASE_PROJECT_ID
```

Replace YOUR_EXISTING_FIREBASE_PROJECT_ID with your existing project ID; do not choose a new project or deploy rules. Node.js 24 and Java 21 are required by the existing tests. Use the existing Windows emulator setup guide for Java and dependency installation. Refresh the administrator page after deploying. Deployment is never run automatically by this feature.
