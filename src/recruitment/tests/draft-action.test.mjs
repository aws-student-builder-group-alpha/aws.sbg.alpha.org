import test from "node:test";
import assert from "node:assert/strict";
import { emptyDraftInput } from "../lib/drafts.ts";
import { createDraftSave } from "./fixtures/staff-http-runtime.mjs";

test("the draft action reports new and legacy conflicts without retrying or changing the input", async () => {
  const accountId = crypto.randomUUID();
  for (const databaseCode of ["PT409", "40001", "unknown"]) {
    let calls = 0;
    const request = { accountId, payload: { ...emptyDraftInput(), processingConsent: true }, expectedVersion: 1, mutationId: crypto.randomUUID() };
    const before = structuredClone(request);
    const save = await createDraftSave(async () => ({
      kind: "authenticated", applicant: { id: accountId, email: "applicant@example.test" },
      client: { rpc: async (name, parameters) => {
        calls++;
        assert.equal(name, "save_applicant_draft");
        assert.equal(parameters.p_mutation_id, request.mutationId);
        assert.equal(parameters.p_expected_version, request.expectedVersion);
        assert.deepEqual(parameters.p_data, request.payload);
        return { data: null, error: { code: databaseCode } };
      } },
    }));
    const result = await save(request);
    assert.equal(result.ok, false);
    assert.equal(result.code, databaseCode === "unknown" ? "UNAVAILABLE" : "CONFLICT");
    assert.match(result.message, /preserved/);
    assert.equal(calls, 1);
    assert.deepEqual(request, before);
  }
});

test("revision conflicts return only the verified applicant's latest valid draft", async () => {
  const accountId = crypto.randomUUID(), id = crypto.randomUUID();
  const payload = { ...emptyDraftInput(), processingConsent: true };
  let owner;
  const save = await createDraftSave(async () => ({
    kind: "authenticated", applicant: { id: accountId, email: "applicant@example.test" },
    client: {
      rpc: async () => ({ data: null, error: { code: "PT409", message: "Draft changed" } }),
      from: table => { assert.equal(table, "applicant_drafts"); return { select: () => ({ eq: (field, value) => { assert.equal(field, "owner_id"); owner = value; return { maybeSingle: async () => ({ data: { id, data: payload, status: "Draft", version: 2, updated_at: "2026-12-01T00:00:00Z" }, error: null }) }; } }) }; },
    },
  }));
  const result = await save({ accountId, payload, expectedVersion: 1, mutationId: crypto.randomUUID() });
  assert.equal(owner, accountId);
  assert.equal(result.code, "CONFLICT");
  assert.equal(result.latestDraft.id, id);
  assert.equal(result.latestDraft.version, 2);
});

test("a failed latest-draft lookup preserves the original conflict", async () => {
  const accountId = crypto.randomUUID();
  const save = await createDraftSave(async () => ({
    kind: "authenticated", applicant: { id: accountId, email: "applicant@example.test" },
    client: { rpc: async () => ({ data: null, error: { code: "PT409", message: "Draft changed" } }), from: () => { throw new Error("read unavailable"); } },
  }));
  const result = await save({ accountId, payload: { ...emptyDraftInput(), processingConsent: true }, expectedVersion: 1, mutationId: crypto.randomUUID() });
  assert.equal(result.code, "CONFLICT");
  assert.equal(result.latestDraft, undefined);
});
