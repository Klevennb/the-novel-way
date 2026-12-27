// Summarize a `wrangler tail --format json` capture of the pilot Worker:
// CPU and wall time by route, outcomes, and whether anything private leaked.
// Usage: node experiments/beta-pilot/run/summarize-tail.mjs <capture> [secret-file]
import { readFileSync } from "node:fs";

const [capture, secretFile = "experiments/beta-pilot/.pilot-secret"] =
  process.argv.slice(2);
if (!capture) throw new Error("Pass the path of a tail capture.");
const text = readFileSync(capture, "utf8");
const secret = readFileSync(secretFile, "utf8").trim();
// Tail prints pretty JSON objects back to back.
const events = text
  .split(/\r?\n(?=\{\r?\n)/)
  .filter((chunk) => chunk.trim())
  .map((chunk) => JSON.parse(chunk));

const route = (url) =>
  new URL(url).pathname
    .replace(/[0-9a-f]{64}/g, ":hash")
    .replace(/[0-9a-f-]{36}/g, ":id");
const groups = new Map();
for (const event of events) {
  const request = event.event?.request;
  if (!request) continue;
  const key = `${request.method} ${route(request.url)}`;
  const group = groups.get(key) ?? { cpu: [], wall: [], outcomes: {} };
  group.cpu.push(event.cpuTime);
  group.wall.push(event.wallTime);
  group.outcomes[event.outcome] = (group.outcomes[event.outcome] ?? 0) + 1;
  groups.set(key, group);
}
const percentile = (values, p) =>
  [...values].sort((a, b) => a - b)[
    Math.min(values.length - 1, Math.floor(values.length * p))
  ];
const routes = Object.fromEntries(
  [...groups].map(([key, group]) => [
    key,
    {
      events: group.cpu.length,
      cpuMsP50: percentile(group.cpu, 0.5),
      cpuMsP95: percentile(group.cpu, 0.95),
      cpuMsMax: Math.max(...group.cpu),
      wallMsP50: percentile(group.wall, 0.5),
      outcomes: group.outcomes,
    },
  ]),
);
const allCpu = events.map((event) => event.cpuTime ?? 0);
console.log(
  JSON.stringify(
    {
      events: events.length,
      cpuMsMax: Math.max(...allCpu),
      overTenMs: allCpu.filter((cpu) => cpu > 10).length,
      leaks: {
        // Credentials travel only in the Authorization header, which tail redacts.
        pilotSecret: text.includes(secret),
        authorizationValues: [
          ...new Set(
            events.map((e) => e.event?.request?.headers?.authorization),
          ),
        ],
        manuscriptText: /lantern|harbour/i.test(text),
        logs: events.reduce((sum, event) => sum + (event.logs?.length ?? 0), 0),
        exceptions: events.reduce(
          (sum, event) => sum + (event.exceptions?.length ?? 0),
          0,
        ),
      },
      // Fields tail records about every caller.
      callerFields: Object.keys(events[0]?.event?.request?.cf ?? {}).filter(
        (field) =>
          [
            "city",
            "postalCode",
            "latitude",
            "longitude",
            "asOrganization",
          ].includes(field),
      ),
      routes,
    },
    null,
    2,
  ),
);
