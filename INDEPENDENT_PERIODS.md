# Independent argument and jury voting periods

Base: main c07d7bb509a9bb03a47062827721d6fbfa89c10f (PR #23). No production records, settings, accounts or services are accessed or modified by this change.

## State and compatibility

The existing `status` values and `verdictSummary` map remain. Three optional administrator-only trial fields are added:

| Field | Purpose | Default when absent |
| --- | --- | --- |
| `argumentsOpen` | Accept prosecutor/defender drafts, pending submissions and allowed revisions | true for `trial`, false otherwise |
| `votingOpen` | Accept the assigned active student's own private jury ballot, including replacements | true for `verdict`, false otherwise |
| `votingClosed` | Permanent voting seal; cannot be cleared | false unless the trial is already `closed` |

`status: closed` and an existing published summary override participation flags. Completed trials stay closed. No migration, recreation, UID changes, new collection or ballot-field changes are required. Legacy `trial` cases keep arguments open; legacy `verdict` cases keep voting open; legacy `closed` cases keep both closed. Existing closed documents are not rewritten simply by deployment. Editing their titles does not add period fields.

The four independent administrator controls update only their own period. Opening voting during a `trial` does not change `status` or close arguments. Arguments can reopen before permanent trial completion. **Closing jury voting is irreversible for that trial**, and it also freezes jury membership: an existing juror cannot be removed/reassigned and another student cannot be assigned as a juror after the seal. Unchanged jury roles, roster-consent operations, and nonjury assignment changes retain their existing permissions. Finish jury assignments before closing voting. Use a new trial for another voting round.

The existing Status editor still works: changing to legacy `verdict` explicitly closes arguments and opens voting (unless already sealed); ordinary metadata saves retain independent flags. Changing to `closed` permanently seals both periods with explicit confirmation and current participation/moderation warnings. Closing voting alone never completes the trial or publishes results. Completing all ballots never closes or publishes anything automatically.

## Ballots, eligibility and publication policy

The same private `trials/{trialId}/votes/{uid}` document stores exactly `choice`, `reason` and `castAt`. Each confirmed save replaces that document; `castAt` is the server time of the latest save. There is no revision history and no new identifying data. Multiple devices use last committed write wins. The UI restores the student's own saved choice and complete reasoning from the server; unsaved edits survive ordinary trial metadata refreshes. Account, role and trial changes retain the existing private-context clearing and generation guards.

Active student profiles with saved `juror` assignments are eligible to vote. The administrator's participation display and final tally use **currently active assigned student jurors**, not school membership. A paused account's existing ballot is retained privately but excluded if the student is still paused at publication. Missing profiles, teachers and other roles are excluded. Resume participation before calculating if that student's ballot should count. Final eligibility is rechecked inside the publication transaction for every assigned juror, including missing/inactive profiles; a change cancels publication and requires recalculation. Jury-role freezing after closure prevents new assignment documents from silently adding eligible members during tallying.

Only each eligible juror's latest well-formed ballot counts. Invalid eligible ballots block publication for administrator review; ineligible ballots are excluded and their number is disclosed to the administrator. At least one valid eligible ballot is required. There is no abstention option, automatic deadline or minimum percentage quorum: nonparticipants are counted as missing, never converted into votes. Closing voting and final publication warn about missing valid ballots and pending/returned arguments, and the administrator may explicitly proceed. Drafts are private work rather than submitted moderation requests.

For final publication, first permanently close the trial, sealing both periods, then use **Publish final counts**. The latest server ballot snapshot is stable after closure; the final transaction rechecks the closed/unpublished trial, current eligibility and the selected administrator context. Published summaries remain immutable. Final publication also ends moderation changes, so pending arguments cannot subsequently become new evidence in a completed published case. Resolve review before publication when possible. Already published arguments, content, timestamps, ballots, aliases, school attribution, roster consent and anonymous reasoning remain unchanged. Reasoning publication still requires closed trial + published tally and explicit individual review.

Firestore rules enforce authorization, independent periods, same-UID ballot paths, valid latest payloads, server save time, permanent voting/trial closure, frozen jury roles, private ballots and nonzero immutable summaries. **Rules cannot aggregate a collection or prove that an administrator-supplied total is mathematically correct.** The trusted administrator client still calculates the aggregate, as before. This change protects the normal UI workflow and races; it does not claim protection against a malicious administrator, Admin SDK/Console bypass or a modified trusted client. A trusted backend would be required to remove that trust boundary; none is introduced here.

## Enable voting for the existing Medusa trial

After an owner-reviewed coordinated release:

1. Reload all administrator and classroom browser tabs to load the new client.
2. In Trial Management, select the existing Medusa trial. Do not recreate it or change its ID.
3. Verify **Arguments: Open**, then click **Open Jury Voting**. This sets only `votingOpen: true`; existing submissions, ballots, assignments and moderation states remain intact. Do not change the legacy Status dropdown to `verdict` if arguments should stay open.
4. Confirm the displayed periods are both open. Assigned jurors can save and revise their own decision; public visitors see only published arguments and no interim results.
5. Finish assignments, encourage jurors to review new evidence and inspect participation. Close arguments and voting independently as appropriate. Read the irreversible voting-closure confirmation carefully; unresolved moderation and missing participants are reported.
6. Finish review before publishing. Permanently close the trial with the existing Status editor, refresh the participation panel, and explicitly publish the verified final tally. Missing participation requires a conscious administrator decision, and zero valid votes cannot be published.

These steps are instructions only; they have not been executed against Medusa or any other production trial.

## Build, tests and release

No new dependencies, indexes, backend service or Console settings are needed. Run `npm.cmd ci`, `npm.cmd run test:all`, and the existing five browser scripts (`portrait-layout`, `platform-polish`, `admin-module`, `roster`, `dossier-layout`) with `node tests/<name>.browser.cjs`. The new helper is included in both the local allowlisted server and `npm.cmd run prepare:site` build.

Release the complete reviewed website and updated Firestore rules together through the existing owner-controlled process, retaining the existing sole administrator UID (never deploy `REPLACE_WITH_ADMIN_UID`). Rules-only deployment would leave old clients describing votes as immutable; website-only deployment would have new saves rejected by old rules. Refresh old tabs. Test with the isolated demo emulators and synthetic accounts first. The existing local Windows instructions still apply. No automatic migration or data backfill is part of deployment.

See the PR's executed local/CI results. Emulator tests never point to a real Firebase project. Browser tests load the actual administrator/courtroom modules with synthetic Firebase boundaries and block external connections; security/integration tests separately exercise actual Firebase emulators and rules.

Known limits: single trusted-admin client architecture, last committed ballot wins across devices, stale open tabs until refreshed, and data already read/printed cannot be recalled. Participation counts are fresh on panel load/refresh, not a continuously polled live total. Refresh the dashboard or reselect a trial after changes in another administrator tab; writes always recheck server state. Pending operations may finish for the originally captured trial once a request has been sent, but cannot render in or submit to a newly selected trial. No production authenticated, live student or project-consent verification is claimed.
