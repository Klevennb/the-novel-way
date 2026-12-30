import { expect, test } from "vitest";
import { GeneralAdmission } from "../../src/features/beta-reading/general-admission";
import { generalInvitationService } from "../../src/platform/browser/sharing-client";

const roundId = "5a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const url = "https://sharing.example/";
const link = "L".repeat(43);

test("a pending applicant returns with the original credential even after the invitation is replaced", async () => {
  const key = "K".repeat(43);
  const service = generalInvitationService(url, link, async (input, init) => {
    const path = new URL(String(input)).pathname;
    if (path === "/v1/general")
      return Response.json({ roundId, state: "replaced" });
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer " + key,
    );
    if (path === "/v1/reading")
      return Response.json({ error: "no-access" }, { status: 401 });
    expect(path).toBe("/v1/access-request");
    return Response.json({ roundId, status: "pending" });
  });
  const admission = new GeneralAdmission(service, {
    find: async () => key,
    claim: async () => {
      throw new Error("Already reserved");
    },
  });
  expect(await admission.inspect()).toEqual({ kind: "pending" });
});

test("failure to read or reserve a browser credential never sends a join request", async () => {
  const methods: string[] = [];
  const service = generalInvitationService(url, link, async (_url, init) => {
    methods.push(init?.method ?? "");
    return Response.json({ roundId, state: "open" });
  });
  const fail = async (): Promise<never> => {
    throw new Error("Storage denied");
  };
  const admission = new GeneralAdmission(service, { find: fail, claim: fail });
  expect(await admission.inspect()).toEqual({
    kind: "failed",
    error: "storage",
  });
  expect(await admission.join(roundId, "Lee")).toEqual({
    kind: "failed",
    error: "storage",
  });
  expect(
    await admission.apply(roundId, { name: "Lee", introduction: "" }),
  ).toEqual({ kind: "failed", error: "storage" });
  expect(methods).toEqual(["GET"]);
});

test("a lost application response can be checked without resending the introduction", async () => {
  let saved: string | undefined;
  const sent: string[] = [];
  const service = generalInvitationService(url, link, async (input, init) => {
    const path = new URL(String(input)).pathname;
    sent.push(`${init?.method} ${path}`);
    if (init?.method === "POST") throw new TypeError("Response lost");
    if (path === "/v1/general")
      return Response.json({ roundId, state: "full", approval: true });
    if (path === "/v1/reading")
      return Response.json({ error: "no-access" }, { status: 401 });
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer " + saved,
    );
    return Response.json({ roundId, status: "declined" });
  });
  const admission = new GeneralAdmission(service, {
    find: async () => saved,
    claim: async (_id, credential) => (saved ??= credential),
  });
  expect(
    await admission.apply(roundId, { name: "Lee", introduction: "Hello" }),
  ).toEqual({ kind: "failed", error: "unavailable" });
  expect(await admission.inspect()).toEqual({ kind: "declined" });
  expect(sent.filter((request) => request.startsWith("POST"))).toEqual([
    "POST /v1/access-request",
  ]);
});

test("a decision for a different round never opens a reader", async () => {
  const service = generalInvitationService(url, link, async () =>
    Response.json({
      roundId: "42de7f51-9966-4355-9f54-722bfdb3b142",
      status: "approved",
    }),
  );
  const admission = new GeneralAdmission(service, {
    find: async () => undefined,
    claim: async (_id, credential) => credential,
  });
  expect(
    await admission.apply(roundId, { name: "Lee", introduction: "" }),
  ).toEqual({ kind: "failed", error: "unavailable" });
});

test("a lost join response reports uncertain access and keeps the reserved identity for a retry", async () => {
  let saved: string | undefined;
  const service = generalInvitationService(url, link, async () => {
    throw new TypeError("Network interrupted");
  });
  const admission = new GeneralAdmission(service, {
    find: async () => saved,
    claim: async (_id, credential) => (saved ??= credential),
  });
  expect(await admission.join(roundId, "Lee")).toEqual({
    kind: "failed",
    error: "unavailable",
  });
  expect(saved).toBeDefined();
  const first = saved;
  await admission.join(roundId, "Lee");
  expect(saved).toBe(first);
});
