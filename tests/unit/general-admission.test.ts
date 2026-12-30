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
  expect(methods).toEqual(["GET"]);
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
