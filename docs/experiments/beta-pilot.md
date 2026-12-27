# Beta reading pilot experiment: ticket 01

This is how to reproduce the $0 pilot feasibility check behind
[ADR 0044](../adr/0044-free-tier-pilot.md). The harness lives in
`experiments/beta-pilot/` and is not part of the app. The app does not import
it, and nothing in it changes stored books, backups or transfers.

## What is in the harness

| Path                         | What it is                                                                                                |
| ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| `worker/`                    | A prototype Worker API: rounds, versions, content-addressed chapters and pictures, readers and feedback   |
| `client/`                    | The upload plan built from `prepareRound`, a measuring API client and the reader's feedback outbox        |
| `model/`                     | Dated free-tier limits, the 25-author workload assumptions and the pure projection                        |
| `backup/round-backup.ts`     | A prototype full backup that also holds complete rounds; the book part is checked by the app's own reader |
| `fixtures/pilot-book.ts`     | The illustrated 150,000-word manuscript: 50 chapters, 24 uncompressible pictures, a revision              |
| `run/`                       | The journeys: the measured path, access and failure checks, and the exhaustion drill                      |
| `run/summarize-tail.mjs`     | Summarizes a `wrangler tail` capture: CPU time by route and whether anything private reached it           |
| `tests/unit/beta-pilot-*.ts` | Unit tests for the pure parts, run with `npm test`                                                        |
| `docs/evidence/beta-pilot-*` | Measurements from each run, written by the harness                                                        |

## Run it locally

Local runs need no Cloudflare account. Wrangler starts Miniflare, the local
Workers runtime, with real SQLite-backed D1 and KV:

```sh
npm run pilot
```

This runs the measured path and the access checks, and injects storage
refusals through the `x-pilot-fault` header. Injection works only where the
`FAULTS` variable is `enabled`, which only the local harness sets. The run
writes `docs/evidence/beta-pilot-local.json`.

Wrangler 4.172.1 is pinned because later releases require Node.js 22.19.

## Run it against a deployment

Use a Cloudflare account that holds nothing else, on the Free plan, with no
payment method. The drill exhausts allowances that apply to the whole account.

1. `npx wrangler login`, then `npx wrangler whoami` to confirm the account.
2. `npx wrangler d1 create novelway-pilot` and
   `npx wrangler kv namespace create PICTURES`. Put both IDs in
   `experiments/beta-pilot/wrangler.jsonc`.
3. Write a random secret to `experiments/beta-pilot/.pilot-secret`, which git
   ignores. Then `npx wrangler deploy --config experiments/beta-pilot/wrangler.jsonc`
   and `npx wrangler secret put PILOT_SECRET --config experiments/beta-pilot/wrangler.jsonc < experiments/beta-pilot/.pilot-secret`.
4. Apply the schema: `POST /pilot/schema` with `Authorization: Pilot <secret>`.
5. Optionally capture the live log stream:
   `npx wrangler tail novelway-pilot --format json > tail.jsonl`.
6. Set `PILOT_URL` to the Worker's URL and run `npm run pilot`. This writes
   `docs/evidence/beta-pilot-remote.json`. Then run
   `node experiments/beta-pilot/run/summarize-tail.mjs tail.jsonl`.

### The exhaustion drill

Run this only when nothing else needs the account until 00:00 UTC.

1. Redeploy with the burn routes: `npx wrangler deploy --config experiments/beta-pilot/wrangler.jsonc --var BURN:enabled`.
2. Set `PILOT_URL` and `PILOT_EXHAUST=1`, then run
   `npx vitest run --config experiments/beta-pilot/vitest.config.ts exhaustion`.
   This publishes a small round, then spends KV writes, D1 writes, D1 reads
   and requests in that order. It records what each accepted and how it was
   refused. It saves the round's credentials to
   `experiments/beta-pilot/.pilot-state.json`, which git ignores. The
   platform enforces some allowances late or not at all, so a missing
   refusal is recorded, not failed.
3. Wait until refusals have begun. In the first drill, D1 reads were refused
   about 25 minutes after the burn. Then run the same command with
   `PILOT_EXHAUSTED=1`. It probes each allowance and checks three things:
   refused reads return nothing private or cacheable, a revision cannot
   publish partway, and refused feedback stays a retryable draft. It adds
   `whileRefused` to `docs/evidence/beta-pilot-exhaustion.json`.
4. After 00:00 UTC, run it with `PILOT_RETRY=1`. The round must still show
   the version published before the drill, and each saved draft must send
   exactly once.
5. In the dashboard, check that the account has no charges and no payment method.

### Clean up

```sh
npx wrangler delete --config experiments/beta-pilot/wrangler.jsonc
npx wrangler d1 delete novelway-pilot
npx wrangler kv namespace delete --namespace-id <id>
```

## Reading the evidence

Each evidence file separates `measured` from `projected`. Measured values come
from the run's own requests. Each unit is one user-level action, such as
reading a chapter or sharing a revision, and records the D1 row counts that D1
itself reported, KV operations, bytes and wall time. Projected values multiply
those unit costs by the scenarios in `model/workload.ts` and compare the
totals with the Free plan allowances in `model/free-tier.ts`.
