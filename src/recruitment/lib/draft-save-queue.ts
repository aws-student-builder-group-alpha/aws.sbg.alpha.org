import { editableDraft, record, validateDraft } from "./drafts.ts";
import type { Draft, DraftInput, SaveRequest, SaveResult } from "./drafts.ts";

function fingerprint(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(fingerprint).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value).sort(([a], [b]) => a.localeCompare(b));
    return "{" + entries.map(([key, item]) => `${JSON.stringify(key)}:${fingerprint(item)}`).join(",") + "}";
  }
  return JSON.stringify(value);
}
export type SaveState = { draft: Draft; phase: "saved" | "dirty" | "saving" | "error"; error: Extract<SaveResult, { ok: false }> | null };

const conflict = Symbol("conflict");
function mergeValue(base: unknown, local: unknown, remote: unknown): unknown {
  const equal = (a: unknown, b: unknown) => fingerprint(a) === fingerprint(b);
  if (equal(local, remote) || equal(remote, base)) return local;
  if (equal(local, base)) return remote;
  if (!record(base) || !record(local) || !record(remote)) return conflict;
  const keys = Object.keys(base);
  if (keys.length !== Object.keys(local).length || keys.length !== Object.keys(remote).length || keys.some(key => !Object.hasOwn(local, key) || !Object.hasOwn(remote, key))) return conflict;
  const merged: Record<string, unknown> = {};
  for (const key of keys) {
    const value = mergeValue(base[key], local[key], remote[key]);
    if (value === conflict) return conflict;
    merged[key] = value;
  }
  return merged;
}
function mergeDraft(base: DraftInput, local: DraftInput, remote: DraftInput): DraftInput | null {
  // Role selection and its scenario answer must be reviewed together.
  const roleFields = (value: DraftInput) => [value.track, value.opportunityId, value.scenarioReviewedOpportunityId, value.answers.scenario];
  const baseline = fingerprint(roleFields(base)), current = fingerprint(roleFields(local)), latest = fingerprint(roleFields(remote));
  if (current !== baseline && latest !== baseline && current !== latest) return null;
  const merged = mergeValue(base, local, remote);
  return merged !== conflict && Object.keys(validateDraft(merged)).length === 0 ? merged as DraftInput : null;
}

/** Serializes manual/autosaves, coalesces edits, and retries uncertain writes with the same operation ID. */
export class DraftSaveQueue {
  private state: SaveState;
  private saved: string;
  private savedData: DraftInput;
  private pending: SaveRequest | null = null;
  private inFlight: Promise<boolean> | null = null;
  private listeners = new Set<() => void>();
  private frozen = false;
  freeze = () => { this.frozen = true; };
  unfreeze = () => { this.frozen = false; };
  private accountId: string;
  private persist: (request: SaveRequest) => Promise<SaveResult>;
  constructor(accountId: string, draft: Draft, persist: (request: SaveRequest) => Promise<SaveResult>) {
    this.accountId = accountId;
    this.persist = persist;
    this.state = { draft, phase: "saved", error: null };
    this.savedData = structuredClone(editableDraft(draft));
    this.saved = fingerprint(this.savedData);
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private emit(state: SaveState) { this.state = state; for (const listener of this.listeners) listener(); }
  patch = (patch: Partial<DraftInput>) => {
    if (this.frozen) return;
    const draft = { ...this.state.draft, ...patch, profile: patch.profile ? { ...patch.profile, email: this.state.draft.profile.email } : this.state.draft.profile };
    const keepError = this.state.error && this.state.error.code !== "VALIDATION";
    const phase = this.inFlight ? "saving" : keepError ? "error" : fingerprint(editableDraft(draft)) === this.saved ? "saved" : "dirty";
    this.emit({ draft, phase, error: keepError ? this.state.error : null });
  };
  save = (): Promise<boolean> => {
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.drain().finally(() => { this.inFlight = null; });
    return this.inFlight;
  };
  private async drain() {
    let reconciliations = 0;
    while (this.pending || fingerprint(editableDraft(this.state.draft)) !== this.saved) {
      const request = this.pending || { accountId: this.accountId, payload: structuredClone(editableDraft(this.state.draft)), expectedVersion: this.state.draft.version, mutationId: crypto.randomUUID() };
      this.pending = request;
      this.emit({ ...this.state, phase: "saving", error: null });
      let result: SaveResult;
      try { result = await this.persist(request); }
      catch { result = { ok: false, code: "UNAVAILABLE", message: "Saving could not be confirmed. Your input is preserved; retry saving." }; }
      if (!result.ok) {
        const latest = result.code === "CONFLICT" ? result.latestDraft : undefined;
        if (latest && reconciliations < 2 && latest.id === this.state.draft.id && latest.profile.email === this.state.draft.profile.email && latest.version > this.state.draft.version) {
          const remote = editableDraft(latest);
          const merged = mergeDraft(this.savedData, editableDraft(this.state.draft), remote);
          if (merged) {
            reconciliations++;
            this.savedData = structuredClone(remote);
            this.saved = fingerprint(remote);
            this.pending = null;
            const draft = { ...this.state.draft, ...merged, profile: { ...merged.profile, email: latest.profile.email }, version: latest.version, savedAt: latest.savedAt };
            this.emit({ draft, phase: fingerprint(merged) === this.saved ? "saved" : "saving", error: null });
            continue;
          }
        }
        if (result.code === "VALIDATION") this.pending = null;
        this.emit({ ...this.state, phase: "error", error: result });
        return false;
      }
      this.saved = fingerprint(request.payload);
      this.savedData = structuredClone(request.payload);
      this.pending = null;
      const draft = { ...this.state.draft, version: result.draft.version, savedAt: result.draft.savedAt, profile: { ...this.state.draft.profile, email: result.draft.profile.email } };
      this.emit({ draft, phase: fingerprint(editableDraft(draft)) === this.saved ? "saved" : "saving", error: null });
    }
    return true;
  }
}
