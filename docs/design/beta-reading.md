# Beta reading and reader feedback

**Design agreed on December 22, 2026.** This outline records the decisions
from the design interview. The feature is [planned](../todo.md), and the
hosting proposal still needs validation.

An author should be able to send a few chapters or a whole manuscript to
readers, keep writing independently, and see which version prompted each
response. Readers should be able to open a link without signing in and know
exactly what they are sharing.

| Decision                                                              | Interview questions |
| --------------------------------------------------------------------- | ------------------- |
| [Starting a round](#starting-a-round)                                 | 1–2, 5–6, 39–40, 66 |
| [Author access and recovery](#author-access-and-recovery)             | 14–16, 46–47, 64–65 |
| [Invitations and moderation](#invitations-and-moderation)             | 3–4, 13, 31, 56–58  |
| [Reading and revising versions](#reading-and-revising-versions)       | 12, 36–38, 41–44    |
| [Questionnaires and discussions](#questionnaires-and-discussions)     | 7–11, 23–26, 45     |
| [Privacy and withdrawal](#privacy-and-withdrawal)                     | 27–30, 59–62        |
| [Reviewing feedback while writing](#reviewing-feedback-while-writing) | 17, 19–22           |
| [Closing, archiving and restoring](#closing-archiving-and-restoring)  | 18, 32–35, 63       |
| [Operating the pilot](#operating-the-pilot)                           | 48–55               |

## Starting a round

Keep the existing [Reader view](../adr/0015-scrolling-reader-and-reading-state.md)
for personal, offline reading. **Share with beta readers** in that view and
**Beta Reading** in the book's navigation open the same workflow. Use
**Share updated version** when revising a shared copy.

1. Name the **beta reading round**. Each round belongs to one book and
   groups its readers, invitations, versions, questions and feedback.
   Several rounds can run at once with separate audiences and discussions.
2. Select the whole manuscript, a chapter, a range or any combination of
   chapters. Keep manuscript order and track chapters by stable identity.
3. Choose private feedback (the default) or collaboration, configure
   invitations and PDF permissions, add questions and optionally set a
   closing date.
4. Preview exactly what readers will receive. Share only after confirmation.
   Send the selected reader-facing text, formatting and pictures. Exclude
   private notes, brainstorming, writing history, goals, unselected chapters
   and other authoring material.

Editing the local book never changes a shared copy. For example, inserting
a new chapter between two selected chapters keeps the original pair selected.
For a whole-manuscript round, new chapters start selected. Both cases go
through change review before sharing.

## Author access and recovery

Ordinary writing, personal reading, PDF export, backup and book transfer
remain available without accounts, activation, recovery prompts or a network
connection after offline preparation. For now, writers move work between
devices using existing backups and transfers.

- **Activation code.** An invited author redeems a one-time code in a browser.
  That installation can enable sharing for multiple books. A new browser
  needs its own activation to start sharing new books.
- **Book recovery key.** Generate a downloadable key only when sharing is
  enabled for that book. It restores control of that book's existing rounds
  on another device. Importing the book or knowing its portable identity
  alone grants no online access.
- **Optional recovery in a full backup.** Exclude credentials by default.
  Authors can include a password-encrypted copy of the book recovery key in
  a `.novelway` backup. Only the key is encrypted. A forgotten password must
  never block restoration of writing, pictures, notes or downloaded feedback.
  Keep active invitation links and activation credentials out of backups.

## Invitations and moderation

A round can use both kinds of link. Neither requires a sign-in page.

| Link     | How it works                                                                                    | What to disclose                                                                                                            |
| -------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Personal | The author assigns a name. The same link restores access across devices.                        | Warn both parties that anyone with the link can read private conversations, submit feedback and withdraw it as that reader. |
| General  | Generate a pseudonym and allow an optional display name. Remember the identity in that browser. | Clearing browser data or switching browsers creates a new identity. Reusing a name cannot recover old submissions.          |

General links support immediate entry or manual approval and a reader limit.
For approval, show the author the self-reported name and optional introduction.
The reader can return in the same browser to check the decision. Authors can
pause new invitations or regenerate a compromised link.

Authors can hide a contribution, restrict a reader to reading, or revoke
access. A removed reader may return under a new identity through an open
general link. Approval and link replacement help limit that risk.

## Reading and revising versions

Readers get a dedicated interface without the bookshelf or authoring tools.
Scrolling, chapter navigation, reading preferences and local position
restoration are always available. Each round offers three PDF settings.

| PDF setting        | Reading options                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Disabled (default) | Scrolling only                                                                                                     |
| Standard           | Scrolling, fixed pages and PDF download                                                                            |
| Watermarked        | The same options using a reader-specific PDF for fixed pages and download. Disclose the identifying details first. |

The [fixed-page reader](../adr/0018-fixed-page-reader.md) uses the downloadable
PDF itself. Disabling downloads cannot prevent copying or screenshots.
Revocation cannot retrieve files already saved by readers.

During an outage, keep the loaded chapter readable and preserve unsent
feedback drafts locally. Label them as unsent. Recheck access on reconnect
and let the reader review and submit drafts if the round is still open.

Each shared version preserves its chapter selection, content and
questionnaires. A questionnaire-only change also creates a version.

- Before sharing an update, show added, removed, reordered and modified
  chapters. Let the author select which changes warrant another review and
  add an optional revision message. A typo fix need not prompt a reread.
- New readers start on the latest version. Existing readers can finish their
  version or switch. Preserve their drafts, progress and feedback separately
  for each version.
- On switching, highlight requested rereads and new or changed questions.
  Allow voluntary feedback elsewhere. Keep previous answers with their
  original questions and exclude them from the new version's totals.
- Authors can revoke a particular version. Block further retrieval, explain
  the change to affected readers and offer an available replacement.
  Preserve feedback already collected, subject to withdrawal.

## Questionnaires and discussions

Collect free-form chapter and overall feedback, with optional questionnaires
after every chapter, after specific chapters and at the end of the selection.
Support long text, short text, 1–5 ratings, yes/no/unsure, single choice and
multiple choice. Inline manuscript annotations and quick reactions are
outside the agreed scope.

Readers can skip a questionnaire, save a draft and return later. Required
questions gate submission only. Readers can edit drafts freely. Once
submitted, preserve first impressions and let readers append reflections.
Withdrawal remains available while the round is active.

- **Private rounds** allow the author and each reader to discuss that
  reader's responses privately.
- **Collaborative rounds** allow chronological replies on written responses.
  Reveal the discussion after submission or when the reader explicitly
  chooses to see it sooner. Readers can make individual answers private and
  authors can reply privately. A later visibility change must never expose
  existing private contributions.
- **Group statistics** are off by default and available only in collaborative
  rounds. If enabled, disclose participation before submission. Show totals
  after discussion reveal and at least five distinct respondents to the
  question. Keep individual ratings and choice answers private.
- **In-app notifications** cover access requests, submissions, replies,
  follow-up reflections, round announcements and new versions. Respect
  private audiences and progress preferences in notification content.

## Privacy and withdrawal

Progress sharing is **off until the reader opts in**. Explain the choice
before reading and make it reversible. Share only whether reading started,
the current chapter and completion percentage. Show **Progress private**
when permission is absent. Keep the reader's place locally either way.
Do not report time spent, last activity, scrolling or paragraph-level behavior.

Show the audience beside each field and a confirmation preview before every
submission, including replies and reflections. Identify the reader's displayed
name, exact content, recipients and any additional data sent. Explain the
withdrawal deadline and limits of removing downloaded copies. Keep
**Privacy & sharing** accessible throughout reading.

| Action                          | Effect                                                                                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reader makes an answer private  | Only the author and that reader can see the answer.                                                                                                          |
| Author hides a contribution     | The group loses visibility. The author retains the contribution for review.                                                                                  |
| Reader withdraws a contribution | Remove it from author and reader views without requiring approval. Readers can withdraw a single answer, rating, comment or reply, or the entire submission. |

If the original response becomes private, hidden or withdrawn, hide the
whole discussion from the group. Preserve other participants' replies for
their writers and the author. Withdrawal of the original still applies.
Recalculate statistics and never demand a replacement for a withdrawn answer.

**Closing a round ends all reader access, including withdrawal.** Show the
closing date when set and disclose this rule even for manually closed rounds.
No system can retract screenshots, independent author notes or backups
already downloaded. Connected copies apply withdrawals on synchronization.

## Reviewing feedback while writing

Use the **Beta Reading dashboard** for rounds, reader management, questions,
version history, statistics, feedback and archives. A chapter's **Feedback**
panel brings the relevant responses into the Editor view. Keep the panel
hidden until the book uses beta reading.

Track each written answer or comment independently. The author alone sees
the statuses **New**, **Considering**, **Accepted**, **Addressed** and
**Dismissed**. Ratings and choices contribute to statistics without creating
review tasks. Dismissal keeps the response available for reconsideration.

Let the author link responses to private chapter, passage or picture notes
and navigate in either direction. Several readers can point to the same
issue, and one response can inspire several notes. Removing a note preserves
its source feedback. Withdrawing feedback preserves the author's own notes.

## Closing, archiving and restoring

| Round state | Reader access                        | Author access                                                                    |
| ----------- | ------------------------------------ | -------------------------------------------------------------------------------- |
| Active      | As invitations and permissions allow | Manage the round and review feedback online or from the local copy.              |
| Closed      | None                                 | Keep the online record. Extend the deadline, reopen or archive the round.        |
| Archived    | None                                 | Review locally or restore from a full backup. The online round has been removed. |

Authors can close a round manually or let its optional deadline expire.
Download feedback automatically while connected and show when it last
synchronized. Keep shared versions and downloaded feedback in full book
backups. Exclude beta-reading records and credentials from JSON book transfers.

**Archiving is explicit.** Retrieve all versions and outstanding feedback,
verify the local copy, then download a full backup. Have the author select
that file again and verify it contains the complete round before confirming
online removal. A failed or stale verification must leave the online copy
intact. Follow the [verified backup precedent](../adr/0013-verified-book-replacement.md).

Restored feedback is available offline with its last synchronization date.
On authorized reconnection, reconcile withdrawals and privacy changes.
An older backup must never republish a withdrawn response. Archived rounds
remain usable without contacting the service.

## Operating the pilot

**The operating budget is $0 per month.** The planning target is 25 authors
and about 500 readers. The proposed managed setup uses Cloudflare Pages for
hosting, Workers for access checks and the API, D1 for structured data and
KV for shared pictures. Capacity at this scale is unverified.

This extends the [current local-first architecture](../../ARCHITECTURE.md)
with an optional online service. Keep local authoring independent of it.
Use encrypted connections, private storage and server-side permission checks.
Exclude manuscript and feedback content from logs. Explain that privileged
infrastructure administrators could technically read hosted material.

Use command-line tools to issue codes, monitor usage and set limits. Warn
before limits on storage, rounds, readers, upload sizes or retained versions.
Allow individual exceptions within the overall free allowance. **Revoke
sharing** blocks new rounds and updates while existing reviews can finish.
**Suspend service** also blocks reader access immediately. Preserve author
recovery and archival in both cases.

### First feasibility check

Test representative 150,000-word manuscripts, pictures, multiple versions,
questionnaires and busy reading sessions against current free-tier limits.
Measure storage, request volume and processing time. Verify that exhausted
quotas cannot trigger paid overages, expose private content or silently
discard drafts. Confirm the backup format can preserve complete rounds and
restore older books before relying on archival.

### Stretch goals

- Automatic manuscript synchronization between paired devices.
- Optional email and browser notifications.
- Optional encryption of the entire book backup.
- End-to-end encryption for online sharing.
