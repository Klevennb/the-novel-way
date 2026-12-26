# 14 — Show group statistics

**What to build:** Let readers in a collaborative round see optional group results for eligible questions without exposing individual ratings or choices.

**Blocked by:** 11 — Ask versioned questions, 13 — Open collaborative discussions

**Status:** ready-for-agent

- [ ] Keep group statistics off by default and unavailable for private rounds. Explain participation before submission and show what data contributes in the preview. Keep individual answers private.
- [ ] Require both discussion reveal and at least five distinct eligible respondents to the same question in the same round and version. Count a respondent once even for multiple choices or a retried submission.
- [ ] Enforce visibility and thresholds before returning totals. Show an explanatory unavailable state below the threshold, with no hidden counts in responses. Do not pool answers from earlier versions.
- [ ] Recalculate eligible totals after withdrawal or visibility changes. Suppress results immediately when the count falls below five and never demand replacement answers.
- [ ] Test disabled and private modes, pre-reveal access, four versus five respondents, duplicate submissions, multi-select answers, separate questions and versions, and the drop from five back to four.
