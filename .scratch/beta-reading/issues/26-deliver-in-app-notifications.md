# 26 — Deliver in-app notifications

**What to build:** Give authors and readers an in-app way to find access requests, submissions, replies, follow-up reflections, round announcements and newly shared versions without exposing private activity.

**Blocked by:** 08 — Approve access requests, 12 — Discuss feedback privately, 18 — Share an updated version

**Status:** ready-for-agent

- [ ] Let an author send an announcement to the intended round, preview its exact content and audience, and confirm before sending. Keep announcements separate from feedback and from other rounds.
- [ ] Deliver each event only to its authorized audience. Link to the relevant request, response, discussion or version and preserve the current reading place. Show an accessible empty state, unread indication and recovery from a failed refresh.
- [ ] Respect discussion reveal, private replies, progress consent, withdrawal, moderation, closure and revoked access. Recheck permissions before showing a notification or opening its target. Suppress stale details if the target becomes unavailable.
- [ ] Avoid duplicate notifications after retries or reconnects. Do not send email or request browser notification permission.
- [ ] Exercise author and reader views for all event types, private and unrelated audiences, withdrawn content, lost access, repeated events and keyboard navigation. Verify notification content cannot reveal undisclosed progress or private responses.
