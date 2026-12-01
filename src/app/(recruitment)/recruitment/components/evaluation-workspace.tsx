"use client";
import { ApplicantMembershipTools, ApplicantOutreach, EnrollmentProofLink } from "./applicant-outreach";
import { DetailSkeleton, ListSkeleton } from "./workspace-skeleton";
import { AdminPageHeader } from "./admin-shell";
import { useEntrance } from "./motion";

import Link from "next/link";
import { useCallback, useEffect, useId, useReducer, useRef, useState, type ReactNode } from "react";
import { evaluationCommand, evaluationDetail, evaluationHistory, evaluationList } from "@/recruitment/lib/evaluation-client";
import { evaluationTextLength, isRecommendation, recommendations } from "@/recruitment/lib/evaluations";
import type { EvaluationCommand, EvaluationFailure, EvaluationHistory, EvaluationList, EvaluationPerson } from "@/recruitment/lib/evaluations";
import { evaluationEditorReducer, initialEvaluationEditor } from "@/recruitment/lib/evaluation-workspace-state";
import { getOpportunity, opportunityLabel } from "@/recruitment/lib/catalog";
import { ApplicationContent } from "./application-content";
import { useVerifiedAccess } from "./access-guard";
import { AdminNavigation } from "./admin-navigation";
import { DecisionHistoryList, DecisionPanel } from "./decision-panel";
import type { DecisionFailure, DecisionReceipt } from "@/recruitment/lib/decisions";
import { defaultQueueFilters, queueIsFiltered, sameQueueFilters } from "@/recruitment/lib/application-queue";
import type { QueueFilters } from "@/recruitment/lib/application-queue";
import { ApplicationExportControl } from "./application-export-control";
import type { ExportFailure } from "@/recruitment/lib/application-export";
import { ApplicationQueueControls, ApplicationQueueCounts } from "./application-queue-controls";
import { Callout, EmptyState, FieldError, Icon, Modal, PageHeading, StatusBadge, WorkspaceDisclosureLabel, formatDate } from "./ui";
import { useInlineValidation } from "./inline-validation";

function opportunityName(id: string) {
  const opportunity = getOpportunity(id);
  return opportunity ? opportunityLabel(opportunity) : "Opportunity unavailable";
}
function reviewCue(item: EvaluationList["items"][number]) {
  if (item.assignedCount !== undefined) return item.assignedCount ? `${item.reviewedCount ?? 0} of ${item.assignedCount} recommendations received` : "Not assigned";
  if (item.recommendation) return `Recommended: ${item.recommendation}`;
  return item.assignment ? "Recommendation needed" : "Not assigned";
}

function AdminApplicationTable({ items, selected, onSelect }: {
  items: EvaluationList["items"]; selected: string; onSelect: (id: string) => void;
}) {
  return <table className="admin-application-table">
    <caption className="sr-only">Submitted applications</caption>
    <thead><tr>
      <th scope="col">Applicant</th><th scope="col">Opportunity</th><th scope="col">Status</th>
      <th scope="col">Evaluator</th><th scope="col">Recommendation</th>
    </tr></thead>
    <tbody>{items.map(item => {
      const opportunity = opportunityName(item.opportunityId);
      const submitted = formatDate(item.submittedAt);
      return <tr key={item.id}>
        <td><button type="button" className="evaluation-list-item" aria-pressed={selected === item.id} onClick={() => onSelect(item.id)}>
          <span className="admin-application-name">
            <strong>{item.name}</strong>
            <span className="admin-application-card-status"><StatusBadge status={item.status} /></span>
          </span>
          <span className="admin-application-card-role">{opportunity}</span>
          <span className="admin-application-meta"><small>{item.reference}</small><small><time dateTime={item.submittedAt}>{submitted}</time></small></span>
          <small className="admin-application-card-review">{reviewCue(item)}</small>
        </button></td>
        <td>{opportunity}</td>
        <td><StatusBadge status={item.status} /></td>
        <td>{item.assignedCount !== undefined ? item.assignedCount ? `${item.assignedCount} assigned` : "Not assigned" : item.assignment?.evaluator.email || "Not assigned"}</td>
        <td>{item.assignedCount !== undefined ? reviewCue(item) : item.recommendation || (item.assignment ? "Recommendation needed" : "No recommendation")}</td>
      </tr>;
    })}</tbody>
  </table>;
}

const unsavedSelector = '.evaluation-detail[data-unsaved="true"], .decision-panel[data-unsaved="true"]';
const pendingSelector = '.evaluation-detail[data-command-pending="true"], .decision-panel[data-command-pending="true"]';
const recordUnsavedSelector = unsavedSelector + ', .workspace-admin [data-admin-unsaved="true"]';
const recordPendingSelector = pendingSelector + ', .workspace-admin [data-admin-pending="true"]';

function RecordSections({ redesign, administrator, application, controls, decision, history, pending }: {
  redesign: boolean; administrator: boolean; application: ReactNode; controls: ReactNode; decision: ReactNode; history: ReactNode; pending: boolean;
}) {
  const id = useId();
  const [selected, setSelected] = useState(0);
  const tabs = useRef<HTMLDivElement>(null);
  const labels = administrator ? ["Application", "Review & decision", "History"] : ["Application", "Recommendation", "Previous reviews"];
  if (!redesign) return <><div className="evaluation-reading-layout">{application}{controls}</div>{decision}{history}</>;
  return <div className="record-sections">
    <div ref={tabs} className="record-tabs" role="tablist" aria-label="Application details">
      {labels.map((label, index) => <button key={label} type="button" role="tab" id={`${id}-tab-${index}`} aria-controls={`${id}-panel-${index}`} aria-selected={selected === index} tabIndex={selected === index ? 0 : -1} disabled={pending}
        onClick={() => setSelected(index)} onKeyDown={event => {
          if (pending) return;
          const next = event.key === "ArrowRight" ? (index + 1) % 3 : event.key === "ArrowLeft" ? (index + 2) % 3 : event.key === "Home" ? 0 : event.key === "End" ? 2 : null;
          if (next === null) return;
          event.preventDefault(); setSelected(next);
          tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus({ preventScroll: true });
        }}>{label}</button>)}
    </div>
    {pending && <p className="record-pending" role="status">Complete the pending confirmation before changing sections.</p>}
    {[application, <div className="record-review" key="review">{controls}{decision}</div>, history].map((content, index) => <div key={index} role="tabpanel" id={`${id}-panel-${index}`} aria-labelledby={`${id}-tab-${index}`} tabIndex={0} hidden={selected !== index}>{content}</div>)}
  </div>;
}

function ReviewHistory({ accountId, applicationId, administrator, onDenied }: { accountId: string; applicationId: string; administrator: boolean; onDenied: (error: EvaluationFailure) => void }) {
  const [page, setPage] = useState<EvaluationHistory>({ items: [], nextOffset: null });
  const [busy, setBusy] = useState(true), [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const request = useRef<AbortController | null>(null), active = useRef(true);
  useEffect(() => {
    active.current = true;
    const controller = new AbortController(); request.current = controller;
    void evaluationHistory(accountId, applicationId, 0, controller.signal).then(result => {
      if (!active.current || controller.signal.aborted) return;
      request.current = null; setBusy(false);
      if (result.ok) { setPage(result.data); setError(""); }
      else { setError(result.message); if (result.code !== "UNAVAILABLE") onDenied(result); }
    });
    return () => { active.current = false; request.current?.abort(); };
  }, [accountId, applicationId, onDenied, reload]);
  return <section className="evaluation-history" aria-labelledby="review-history-heading">
    <h3 id="review-history-heading">{administrator ? "Private evaluation history" : "Previous reviews"}</h3>
    <p className="muted">{administrator ? "Assignment changes and recommendation revisions. Private to authorized staff." : "Earlier evaluators' latest saved reviews are read-only. Your current assignment needs its own recommendation."}</p>
    {error ? <Callout tone="error" title="Something needs attention" role="alert">{error} <button className="text-button" type="button" onClick={() => { setBusy(true); setReload(n => n + 1); }}>Retry history</button></Callout> : busy && !page.items.length ? <ListSkeleton label="Loading history..." /> : !page.items.length ? <EmptyState compact heading="h4" icon="clock" title="No earlier reviews or changes are recorded." description={administrator ? "Assignment changes and recommendation revisions will appear here." : "Saved reviews from earlier evaluators will appear here."} /> : <ol className="staff-history-list record-events">{page.items.map(event => <li key={event.kind + event.id}>
      <div className="record-event-title">{event.recommendation ? <StatusBadge status={event.recommendation} /> : <strong>{event.kind === "assignment" ? "Evaluator assigned" : event.kind === "removal" ? "Evaluator removed" : "Recommendation saved"}</strong>}
        <time dateTime={event.createdAt}>{formatDate(event.createdAt)} Philippine time</time>
      </div>
      <p className="record-event-meta">{event.evaluator.email}{event.kind === "review" && <span>Review revision {event.reviewVersion}</span>}</p>
      {event.notes && <p className="evaluation-note">{event.notes}</p>}
      {event.reason && <p>Reason: {event.reason}</p>}
      {administrator && event.kind !== "review" && <p className="muted">Changed by {event.actor.email}</p>}
    </li>)}</ol>}
    {!error && page.nextOffset !== null && <button className="button button-secondary" disabled={busy} type="button" onClick={async () => {
      if (request.current || page.nextOffset === null) return;
      const controller = new AbortController(); request.current = controller; setBusy(true);
      const result = await evaluationHistory(accountId, applicationId, page.nextOffset, controller.signal);
      if (!active.current || controller.signal.aborted) return;
      request.current = null; setBusy(false);
      if (result.ok) setPage(current => ({ ...result.data, items: [...current.items, ...result.data.items.filter(e => !current.items.some(old => old.id === e.id))] }));
      else { setError(result.message); if (result.code !== "UNAVAILABLE") onDenied(result); }
    }}>{busy ? "Loading..." : "Load earlier reviews"}</button>}
  </section>;
}

function EvaluationPanel({ accountId, applicationId, evaluators, onChanged, onNext, redesign = false }: { accountId: string; applicationId: string; evaluators: EvaluationPerson[]; onChanged: () => void; onNext?: () => void; redesign?: boolean }) {
  const [state, dispatch] = useReducer(evaluationEditorReducer, initialEvaluationEditor);
  const [decisionPending, setDecisionPending] = useState(false);
  const [adminReview, setAdminReview] = useState(false);
  const [removalReason, setRemovalReason] = useState("");
  const [removeId, setRemoveId] = useState("");
  const roleVerified = useVerifiedAccess();
  const readRequest = useRef<AbortController | null>(null), commandRequest = useRef<AbortController | null>(null);
  const active = useRef(true), heading = useRef<HTMLHeadingElement>(null);
  const validation = useInlineValidation(() => {
    const errors: Record<string, string> = {};
    const detail = state.detail;
    if (detail?.role === "administrator" && !adminReview) {
      if (!state.evaluatorId) errors["evaluation-person"] = "Choose an active evaluator.";
      if (evaluationTextLength(state.reason) > 500) errors["assignment-reason"] = "Keep the assignment reason within 500 characters.";
    } else {
      if (!isRecommendation(state.recommendation)) errors["evaluation-recommendation"] = "Choose a recommendation.";
      if (evaluationTextLength(state.notes) > 5000) errors["evaluation-notes"] = "Keep private notes within 5,000 characters.";
    }
    return errors;
  });
  const load = useCallback(async (discard = false) => {
    if (commandRequest.current) return;
    readRequest.current?.abort(); const controller = new AbortController(); readRequest.current = controller;
    const result = await evaluationDetail(accountId, applicationId, controller.signal);
    if (!active.current || controller.signal.aborted) return;
    readRequest.current = null;
    if (result.ok) dispatch({ type: "read", detail: result.data, discard });
    else { dispatch({ type: "failure", failure: result }); if (["AUTH_REQUIRED", "ACCOUNT_CHANGED", "MFA_REQUIRED", "DENIED", "NOT_FOUND"].includes(result.code)) onChanged(); }
  }, [accountId, applicationId, onChanged]);
  useEffect(() => {
    active.current = true;
    void load();
    const check = () => { if (document.visibilityState === "visible") void load(); };
    const timer = setInterval(check, 30000);
    window.addEventListener("focus", check); document.addEventListener("visibilitychange", check);
    return () => { active.current = false; clearInterval(timer); window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", check); readRequest.current?.abort(); commandRequest.current?.abort(); };
  }, [load]);
  useEffect(() => { if (!roleVerified) commandRequest.current?.abort(); }, [roleVerified]);
  const denied = useCallback((failure: EvaluationFailure) => { commandRequest.current?.abort(); readRequest.current?.abort(); dispatch({ type: "failure", failure }); onChanged(); }, [onChanged]);
  const decisionDenied = useCallback((failure: DecisionFailure) => { if (failure.code !== "CAPACITY_FULL") denied({ ...failure, code: failure.code }); }, [denied]);
  const published = useCallback((receipt: DecisionReceipt) => { dispatch({ type: "decision", receipt }); onChanged(); void load(); }, [onChanged, load]);
  async function send(request: EvaluationCommand) {
    if (commandRequest.current || !roleVerified || !state.verified) return;
    readRequest.current?.abort();
    const controller = new AbortController(); commandRequest.current = controller;
    dispatch({ type: "start", command: request });
    const result = await evaluationCommand(accountId, request, controller.signal);
    if (!active.current) return;
    commandRequest.current = null;
    if (result.ok) {
      dispatch({ type: "saved", command: request, receipt: result.data, evaluator: request.action === "assign" ? evaluators.find(e => e.id === request.evaluatorId) ?? state.detail?.assignment?.evaluator : undefined });
      requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
      if (request.action === "remove") setRemoveId("");
      onChanged(); void load();
    } else {
      dispatch({ type: "failure", failure: result, command: true });
      if (["AUTH_REQUIRED", "ACCOUNT_CHANGED", "MFA_REQUIRED", "DENIED", "NOT_FOUND"].includes(result.code)) onChanged();
    }
  }
  function prepare() {
    const detail = state.detail;
    if (!detail || !state.verified || state.busy || state.pending || state.conflict) return;
    if (!validation.check()) return;
    if (detail.role === "administrator" && !adminReview) {
      dispatch({ type: "confirm", command: { action: "assign", applicationId, evaluatorId: state.evaluatorId, expectedApplicationVersion: detail.application.version, expectedAssignmentId: detail.assignment?.id ?? null, reason: state.reason.trim(), mutationId: crypto.randomUUID() } });
    } else {
      const ownAssignment = detail.role === "administrator" ? detail.myAssignment : detail.assignment;
      if (!ownAssignment || !isRecommendation(state.recommendation)) { dispatch({ type: "notice", notice: "Reload application details to check the current assignment." }); return; }
      void send({ action: "save_review", applicationId, assignmentId: ownAssignment.id, expectedVersion: state.baseReviewVersion, recommendation: state.recommendation, notes: state.notes, mutationId: crypto.randomUUID() });
    }
  }
  function reload() {
    if (state.pending) { void load(); return; }
    if (!state.dirty || window.confirm("Discard your unsaved evaluation changes and load the latest details?")) void load(true);
  }
  const detail = state.detail, frozen = state.busy || !!state.pending || state.conflict || !state.verified;
  const adminRecord = redesign && detail?.role === "administrator";
  const outreach = detail && <ApplicantOutreach key={`${detail.application.id}:${detail.application.version}`}
    accountId={accountId} application={detail.application} administrator={detail.role === "administrator"} verified={state.verified && roleVerified} embedded={redesign} />;
  const availableEvaluators = detail ? evaluators.filter(person => person.email.toLowerCase() !== detail.application.email.toLowerCase() && !detail.assignments?.some(item => item.assignment.evaluator.id === person.id)) : evaluators;
  const confirmation = state.confirmation;
  const confirmedEvaluatorId = confirmation?.action === "assign" ? confirmation.evaluatorId : "";
  const summary = useRef<HTMLElement>(null);
  useEntrance(summary, {
    preset: "workspace-fade",
    selector: "[data-record-summary]",
    enabled: redesign && detail?.role === "evaluator",
    motionKey: detail?.application.id,
  });
  const focusedApplication = useRef("");
  useEffect(() => {
    if (redesign && state.verified && detail && focusedApplication.current !== applicationId) {
      focusedApplication.current = applicationId; heading.current?.focus();
    }
  }, [applicationId, detail, redesign, state.verified]);
  if (state.loading) return <DetailSkeleton />;
  if (state.blocked) return <section className="panel"><h2>Assignment unavailable</h2><Callout tone="error" title="Something needs attention" role="alert">{state.notice}</Callout><div className="inline-actions"><button className="button button-secondary" type="button" onClick={onChanged}>Reload applications</button><button className="text-button" type="button" onClick={() => void load(true)}>Check application access</button></div></section>;
  return <section className="evaluation-detail" data-unsaved={state.dirty || !!state.pending || !!removeId} data-command-pending={!!state.pending}>
    {state.notice && !confirmation && <Callout><p role="status">{state.notice}</p></Callout>}
    {!state.verified && <Callout tone="warning"><p role="alert">Application access could not be verified. Details are hidden until the check succeeds.</p><button type="button" className="button button-secondary" onClick={() => void load()}>Retry application access</button></Callout>}
    <div hidden={!state.verified} inert={!state.verified || undefined}>
      {detail && <>
        <section ref={summary} className="panel record-identity">
          <div className="subheading"><h2 ref={heading} tabIndex={-1}>{detail.application.data.profile.fullName}</h2><StatusBadge status={detail.application.status} /></div>
          <p className="record-opportunity" data-record-summary>{opportunityName(detail.application.data.opportunityId)}</p>
          <div className="record-identity-meta" data-record-summary>
            <span className="application-reference">{detail.application.reference}</span>
            <span>Submitted <time dateTime={detail.application.submittedAt}>{formatDate(detail.application.submittedAt)}</time>, Philippine time</span>
          </div>
          <button type="button" className="text-button record-reload" disabled={state.busy} onClick={reload}><Icon name="reset" size={15} />Reload latest details</button>
        </section>
        {redesign && <details className="workspace-disclosure-card record-communication">
          <summary><WorkspaceDisclosureLabel icon="mail">Applicant communication</WorkspaceDisclosureLabel></summary>
          {outreach}
        </details>}
        <RecordSections redesign={redesign} administrator={detail.role === "administrator"} pending={!!state.pending || decisionPending}
          application={<section className="panel evaluation-answers">
            <h2>Submitted application</h2>
            <ApplicationContent application={{ ...detail.application.data, profile: { ...detail.application.data.profile, email: detail.application.email } }}
              staffReview={redesign ? { enrollmentProof: <EnrollmentProofLink accountId={accountId} applicationId={applicationId} button /> } : undefined} />
          </section>}
          controls={<div className="record-review-group"><section className="panel record-card evaluation-controls" aria-labelledby="evaluation-controls-heading">
            <h2 id="evaluation-controls-heading">{detail.role === "administrator" ? "Evaluator assignment" : "Your recommendation"}</h2>
            {!detail.canEdit && <p>{detail.application.status === "Withdrawn" ? "This application is withdrawn and read-only." : "An outcome is published. Evaluator assignments and recommendations are read-only."}</p>}
            {detail.role === "administrator" ? <>
              <h3>Assigned reviewers</h3>
              {detail.assignments?.length ? <ul>{detail.assignments.map(item => <li key={item.assignment.id}><strong>{item.assignment.evaluator.email}</strong>: {item.review ? `${item.review.recommendation} (saved)` : "Recommendation needed"}{item.review?.notes && <p className="evaluation-note">{item.review.notes}</p>}{detail.canEdit && <button type="button" className="text-button" disabled={frozen || state.dirty} onClick={() => { setRemoveId(item.assignment.id); setRemovalReason(""); }}>Remove reviewer</button>}</li>)}</ul> : <p>No evaluator is assigned.</p>}
              {detail.myAssignment && detail.canEdit && <div className="inline-actions"><button type="button" className="button button-secondary" disabled={frozen} onClick={() => { if (!state.dirty || window.confirm("Discard your unsaved changes?")) { setAdminReview(!adminReview); void load(true); } }}>{adminReview ? "Assign another reviewer" : "Write your recommendation"}</button></div>}
            </> : detail.assignment ? <p>Assigned to <strong>{detail.assignment.evaluator.email}</strong></p> : <p>No evaluator is assigned.</p>}
            {detail.role === "administrator" && !adminReview && !availableEvaluators.length && detail.canEdit && <p>No active evaluators are available. <Link href="/recruitment/admin">Manage staff access</Link> to add an evaluator after their first sign-in.</p>}
            {detail.canEdit && <form {...validation.props} onSubmit={event => { event.preventDefault(); prepare(); }}>
              <fieldset className="application-fields" disabled={frozen || detail.role === "administrator" && !adminReview && !availableEvaluators.length}>
                {detail.role === "administrator" && !adminReview ? <>
                  <div className="field"><label htmlFor="evaluation-person">Evaluator</label><select id="evaluation-person" {...validation.field("evaluation-person")} value={state.evaluatorId} onChange={e => dispatch({ type: "edit", field: "evaluatorId", value: e.target.value })} required>
                    <option value="">Choose an active evaluator</option>

                    {availableEvaluators.map(person => <option key={person.id} value={person.id}>{person.email}</option>)}
                  </select>{validation.errors["evaluation-person"] && <FieldError id="evaluation-person-error">{validation.errors["evaluation-person"]}</FieldError>}</div>
                  <div className="field"><label htmlFor="assignment-reason">Assignment reason (optional)</label><textarea id="assignment-reason" {...validation.field("assignment-reason", "assignment-reason-help")} rows={3} value={state.reason} onChange={e => dispatch({ type: "edit", field: "reason", value: e.target.value })} /><p id="assignment-reason-help" className="muted">Private to administrators. {evaluationTextLength(state.reason)} / 500 characters.</p>{validation.errors["assignment-reason"] && <FieldError id="assignment-reason-error">{validation.errors["assignment-reason"]}</FieldError>}</div>
                </> : <>
                  <div className="field"><label htmlFor="evaluation-recommendation">Recommendation</label><select id="evaluation-recommendation" {...validation.field("evaluation-recommendation")} value={state.recommendation} onChange={e => dispatch({ type: "edit", field: "recommendation", value: e.target.value })} required><option value="">Choose a recommendation</option>{recommendations.map(value => <option key={value}>{value}</option>)}</select>{validation.errors["evaluation-recommendation"] && <FieldError id="evaluation-recommendation-error">{validation.errors["evaluation-recommendation"]}</FieldError>}</div>
                  <div className="field"><label htmlFor="evaluation-notes">Private notes (optional)</label><textarea id="evaluation-notes" {...validation.field("evaluation-notes", "evaluation-notes-help")} rows={7} value={state.notes} onChange={e => dispatch({ type: "edit", field: "notes", value: e.target.value })} /><p id="evaluation-notes-help" className="muted">{evaluationTextLength(state.notes)} / 5,000 characters. Visible to administrators and future assigned evaluators.</p>{validation.errors["evaluation-notes"] && <FieldError id="evaluation-notes-error">{validation.errors["evaluation-notes"]}</FieldError>}</div>
                  <p className="muted">Saving does not publish an outcome.</p>
                </>}
                <button className="button button-orange" type="submit">{state.busy ? "Saving..." : detail.role === "administrator" && !adminReview ? "Review evaluator assignment" : "Save recommendation"}</button>
              </fieldset>
            </form>}
            {state.dirty && !state.pending && <p role="status">Unsaved changes</p>}
            {state.conflict && <Callout tone="error" title="Something needs attention" role="alert">Reload the latest details before saving. Your local changes are still here.</Callout>}
            {state.pending && !state.confirmation && <div className="inline-actions"><button className="button button-orange" type="button" disabled={state.busy} onClick={() => { if (state.pending) void send(state.pending); }}>{state.busy ? "Saving..." : "Retry same recommendation"}</button><button className="text-button" type="button" disabled={state.busy} onClick={() => void load()}>Check latest details</button></div>}
          </section>
          {detail.role === "evaluator" && detail.review && <section className="panel record-card saved-recommendation">
            <div className="record-event-title"><h3>Saved recommendation</h3><StatusBadge status={detail.review.recommendation} /></div>
            <p className="record-event-meta">Review revision {detail.review.version}<span>Saved <time dateTime={detail.review.updatedAt}>{formatDate(detail.review.updatedAt)}</time>, Philippine time</span></p>
            <p className="evaluation-note">{detail.review.notes || "No private notes."}</p>
            {detail.role === "evaluator" && onNext && <button type="button" className="button button-secondary" disabled={state.dirty || state.busy || !!state.pending || !!state.conflict || !state.verified || !roleVerified} onClick={onNext}>Review next application</button>}
          </section>}
          </div>}
          decision={detail.role === "administrator" && <><DecisionPanel accountId={accountId} applicationId={applicationId} applicantName={detail.application.data.profile.fullName} reference={detail.application.reference}
          revision={`${detail.application.version}:${JSON.stringify(detail.assignments ?? [])}`} editorBusy={state.dirty || state.busy || !!state.pending || !!state.confirmation || !!removeId}
          onPublished={published} onDenied={decisionDenied} showHistory={!redesign} onPendingChange={setDecisionPending} />
          {adminRecord && detail.application.status === "Accepted" && <ApplicantMembershipTools key={detail.application.version} accountId={accountId} application={detail.application} />}
          </>}
          history={<div className="record-history"><div className="panel record-card"><ReviewHistory key={`${detail.assignment?.id ?? "none"}:${detail.review?.version ?? 0}`} accountId={accountId} applicationId={applicationId} administrator={detail.role === "administrator"} onDenied={denied} /></div>
            {redesign && detail.role === "administrator" && <div className="panel record-card"><DecisionHistoryList key={detail.application.version} accountId={accountId} applicationId={applicationId} onDenied={decisionDenied} /></div>}</div>} />
        {!redesign && outreach}
      </>}
    </div>
    {removeId && state.verified && detail && <Modal title="Remove reviewer" dismissible={!state.busy && !state.pending} onClose={() => setRemoveId("")}><div className="modal-body">
      <p>Remove {detail.assignments?.find(item => item.assignment.id === removeId)?.assignment.evaluator.email}? Their saved recommendation and history will be preserved.</p>
      <div className="field"><label htmlFor="remove-reason">Reason for removal</label><textarea id="remove-reason" disabled={state.busy || !!state.pending} value={removalReason} onChange={event => setRemovalReason(event.target.value)} maxLength={500} /></div>
      {state.notice && <Callout tone="error" title="Something needs attention" role="alert">{state.notice}</Callout>}
      <div className="modal-actions"><button className="button button-secondary" type="button" disabled={state.busy || !!state.pending} onClick={() => setRemoveId("")}>Cancel</button><button className="button button-orange" type="button" disabled={state.busy || state.conflict || !removalReason.trim()} onClick={() => void send(state.pending ?? {action:"remove", applicationId, assignmentId:removeId, expectedApplicationVersion:detail.application.version, reason:removalReason.trim(), mutationId:crypto.randomUUID()})}>{state.busy ? "Removing..." : state.pending ? "Retry removal" : "Remove reviewer"}</button>{state.conflict && <button className="text-button" type="button" disabled={state.busy} onClick={() => { setRemoveId(""); void load(true); }}>Reload latest details</button>}</div>
    </div></Modal>}
    {confirmation && state.verified && <Modal title="Confirm evaluator assignment" dismissible={!state.busy && !state.pending} onClose={() => dispatch({ type: "confirm", command: null })}><div className="modal-body" aria-busy={state.busy}>
      <p>Assign {detail?.application.reference} to {evaluators.find(e => e.id === confirmedEvaluatorId)?.email ?? detail?.assignment?.evaluator.email}?</p>
      <p>Each assigned reviewer must save a recommendation before a decision can be published.</p>
      {confirmation.action === "assign" && confirmation.reason && <p>Reason: {confirmation.reason}</p>}
      {state.notice && <Callout tone="error" title="Something needs attention" role="alert">{state.notice}</Callout>}
      <div className="modal-actions"><button className="button button-secondary" type="button" disabled={state.busy || !!state.pending} onClick={() => dispatch({ type: "confirm", command: null })}>Back</button>
        <button className="button button-orange" type="button" disabled={state.busy || state.conflict} onClick={() => void send(state.pending ?? confirmation)}>{state.busy ? "Assigning..." : state.pending ? "Retry same assignment" : "Confirm assignment"}</button>
        {(state.pending || state.conflict) && <button className="text-button" type="button" disabled={state.busy} onClick={reload}>Reload latest details</button>}</div>
    </div></Modal>}
  </section>;
}

export function EvaluationWorkspace({ accountId, initialList, redesign = false }: { accountId: string; initialList: EvaluationList; redesign?: boolean }) {
  const queueOverview = useRef<HTMLDivElement>(null);
  useEntrance(queueOverview, { preset: "workspace", enabled: redesign });
  const [list, setList] = useState(initialList), [selected, setSelected] = useState("");
  const [filters, setFilters] = useState<QueueFilters>(initialList.queue?.filters ?? defaultQueueFilters);
  const [applied, setApplied] = useState<QueueFilters>(initialList.queue?.filters ?? defaultQueueFilters);
  const [exportBusy, setExportBusy] = useState(false);
  const [mobileDetail, setMobileDetail] = useState(false);
  const listScroll = useRef(0), listElement = useRef<HTMLElement>(null);
  const [navigationNotice, setNavigationNotice] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [blocked, setBlocked] = useState(false);
  const request = useRef<AbortController | null>(null), active = useRef(true);
  const allowed = useVerifiedAccess();
  const administrator = initialList.role === "administrator";
  const enhanced = redesign;
  const refresh = useCallback(async (offset = 0, values = applied) => {
    request.current?.abort(); const controller = new AbortController(); request.current = controller; setBusy(true);
    const result = await evaluationList(accountId, offset, values.search, controller.signal, administrator ? values : undefined);
    if (!active.current || controller.signal.aborted) return;
    request.current = null; setBusy(false);
    if (result.ok) { setList(current => offset ? { ...result.data, items: [...current.items, ...result.data.items.filter(i => !current.items.some(old => old.id === i.id))] } : result.data); setError(""); }
    else { setError(result.message); if (result.code !== "UNAVAILABLE") { setBlocked(true); setList(current => ({ ...current, items: [], evaluators: [] })); setSelected(""); } }
  }, [accountId, applied, administrator]);
  const changed = useCallback(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    active.current = true;
    const warn = (event: BeforeUnloadEvent) => { if (document.querySelector(unsavedSelector)) event.preventDefault(); };
    const leave = (event: MouseEvent) => { if (event.defaultPrevented || !(event.target instanceof Element)) return; const link = event.target.closest("a[href]"); if (!link || link instanceof HTMLAnchorElement && link.hasAttribute("download") && link.href.startsWith("blob:")) return; if (document.querySelector(pendingSelector) || document.querySelector(unsavedSelector) && !window.confirm("Discard your unsaved evaluation changes and leave?")) event.preventDefault(); };
    window.addEventListener("beforeunload", warn); document.addEventListener("click", leave, true);
    return () => { active.current = false; request.current?.abort(); window.removeEventListener("beforeunload", warn); document.removeEventListener("click", leave, true); };
  }, []);
  useEffect(() => { if (!allowed) request.current?.abort(); }, [allowed]);
  function canLeave(cancelNotice?: string) {
    if (document.querySelector(recordPendingSelector)) { setNavigationNotice("Retry or check your pending confirmation before changing applications or filters."); return false; }
    if (!document.querySelector(recordUnsavedSelector) || window.confirm("Discard your unfinished record changes and change applications?")) return true;
    if (cancelNotice) setNavigationNotice(cancelNotice);
    return false;
  }
  function applyFilters(values: QueueFilters, cancelNotice?: string) {
    if (exportBusy || !canLeave(cancelNotice)) return false;
    setApplied(values); setSelected(""); setMobileDetail(false); setNavigationNotice(""); void refresh(0, values);
    return true;
  }
  function searchApplications() {
    const search = filters.search.trim();
    if (applyFilters({ ...applied, search })) setFilters(current => ({ ...current, search }));
  }
  function clearFilters() {
    if (applyFilters(defaultQueueFilters)) setFilters(defaultQueueFilters);
  }
  function openApplication(id: string) {
    if (id !== selected && !canLeave()) return;
    request.current?.abort(); request.current = null; setBusy(false);
    const workspace = listElement.current?.closest<HTMLElement>(".admin-workspace");
    listScroll.current = workspace?.scrollTop ?? window.scrollY;
    setSelected(id); setMobileDetail(true); setNavigationNotice("");
    if (workspace && window.matchMedia("(width < 1280px)").matches) {
      workspace.scrollTo({ top: 0, behavior: "instant" });
    }
  }
  async function reviewNext() {
    if (busy || !allowed || !canLeave()) return;
    request.current?.abort(); const controller = new AbortController(); request.current = controller; setBusy(true); setNavigationNotice("");
    try {
      let offset: number | null = 0;
      while (offset !== null) {
        const result = await evaluationList(accountId, offset, applied.search, controller.signal);
        if (!active.current || controller.signal.aborted) return;
        if (!result.ok) { setNavigationNotice(result.message); if (result.code !== "UNAVAILABLE") { setBlocked(true); setList(current => ({ ...current, items: [], evaluators: [] })); setSelected(""); } return; }
        const candidate = result.data.items.find(item => item.id !== selected && item.status === "Under Review" && !item.recommendation && item.assignment);
        if (candidate) {
          const checked = await evaluationDetail(accountId, candidate.id, controller.signal);
          if (!active.current || controller.signal.aborted) return;
          if (!checked.ok && ["AUTH_REQUIRED", "ACCOUNT_CHANGED", "MFA_REQUIRED"].includes(checked.code)) { setError(checked.message); setBlocked(true); setList(current => ({ ...current, items: [], evaluators: [] })); setSelected(""); return; }
          if (!checked.ok || !checked.data.canEdit || checked.data.review) { setNavigationNotice("The next application changed or could not be verified. Try Review next application again."); return; }
          setList(result.data); openApplication(candidate.id); return;
        }
        offset = result.data.nextOffset;
      }
      setNavigationNotice("No more unreviewed applications in this search.");
    } finally { if (request.current === controller) { request.current = null; setBusy(false); } }
  }
  function backToList() {
    if (document.querySelector(recordPendingSelector)) { setNavigationNotice("Retry or check your pending confirmation before returning to the list."); return; }
    request.current?.abort(); request.current = null; setBusy(false);
    setMobileDetail(false); setNavigationNotice("");
    requestAnimationFrame(() => {
      listElement.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
      const scroller = listElement.current?.closest<HTMLElement>(".admin-workspace") ?? window;
      scroller.scrollTo({ top: listScroll.current, behavior: "instant" });
    });
  }
  const resultsCurrent = !busy && !error && (!administrator || !!list.queue && sameQueueFilters(list.queue.filters, applied));
  const visibleResultsCurrent = !blocked && !error && (!administrator || !!list.queue && sameQueueFilters(list.queue.filters, applied));
  const filtered = queueIsFiltered(applied);
  const empty = resultsCurrent && !list.items.length;
  const exportControl = administrator && <ApplicationExportControl key={JSON.stringify(applied)} accountId={accountId} filters={applied} disabled={!resultsCurrent || !list.queue?.total} refreshing={busy} onRefresh={() => void refresh()} onBusy={setExportBusy} onDenied={(failure: ExportFailure) => { setError(failure.message); setBlocked(true); setList(current => ({ ...current, items: [], evaluators: [] })); setSelected(""); }} />;
  const pageHeading = <PageHeading eyebrow={enhanced ? "November 2026 · Evaluation" : undefined} title={administrator ? "Application assignments" : "Evaluator workspace"} description={administrator ? "Assign one evaluator and follow saved recommendations." : "Read your assigned applications and save a recommendation with optional private notes."} />;
  if (blocked) return <main id="main-content" className="container portal narrow"><PageHeading title="Check staff access" description={error} /><Link href="/recruitment/staff" className="button button-orange">Staff sign-in</Link></main>;
  return <main id="main-content" className={`container portal staff-portal evaluation-workspace${enhanced ? ` workspace-redesign workspace-evaluation ${administrator ? "workspace-admin" : "workspace-reviewer"}` : ""}`} data-mobile-view={enhanced ? mobileDetail ? "detail" : "list" : undefined}>
    {list.role === "administrator" && !enhanced && <AdminNavigation current="applications" />}
    {enhanced ? administrator ? <AdminPageHeader title="Applications" description="Review submissions, assign evaluators and publish recruitment outcomes." /> : <AdminPageHeader title="Evaluator workspace" description="Review the applications assigned to you and save your recommendations." /> : pageHeading}
    <div ref={queueOverview} className={enhanced ? "workspace-queue-overview" : undefined}>
    {administrator ? <ApplicationQueueControls trailingActions={exportControl} filters={filters} applied={applied} busy={busy || exportBusy} frozen={exportBusy} notice={navigationNotice}
      onChange={setFilters} onSearch={searchApplications}
      onApply={() => applyFilters({ ...filters, search: applied.search }, "Filters were not applied. Your record edits are still open.")}
      onClear={clearFilters}
    /> : <form className="evaluation-search" onSubmit={event => { event.preventDefault(); searchApplications(); }}><label htmlFor="evaluation-search">Search applications</label><div className="inline-actions"><input id="evaluation-search" value={filters.search} maxLength={100} onChange={e => setFilters(current => ({ ...current, search: e.target.value }))} placeholder="Name, email, or reference" /><button className="button button-secondary" disabled={busy} type="submit">Search</button><button className="text-button" type="button" disabled={busy} onClick={() => void refresh()}>Refresh applications</button></div></form>}
    {administrator && visibleResultsCurrent && list.queue && <ApplicationQueueCounts queue={list.queue} shown={list.items.length} />}
    </div>
    {navigationNotice && <Callout><p role="alert">{navigationNotice}</p></Callout>}
    {error && <Callout tone="warning"><p role="alert">{error}</p><button type="button" className="text-button" onClick={() => void refresh()}>Retry applications</button></Callout>}
    <div className="evaluation-layout">
      <aside ref={listElement} className="panel evaluation-list" aria-label="Applications" aria-busy={busy}>
        {busy && (!visibleResultsCurrent || !list.items.length) ? <ListSkeleton label="Loading applications..." rows={5} /> : busy && <p role="status">Updating applications...</p>}
        {empty && (filtered ? <EmptyState heading="h2" icon="search" title="No results found"
          description={administrator ? "No applications match the applied search and filters." : "None of your assigned applications match this search."} announce>
          {administrator ? <button type="button" className="button button-secondary" disabled={exportBusy} onClick={clearFilters}>Reset search and filters</button>
            : <button type="button" className="button button-secondary" onClick={clearFilters}>Clear search</button>}
        </EmptyState> : <EmptyState heading="h2" icon={administrator ? "file" : "people"}
          title={administrator ? "No submitted applications yet." : "You have no active assignments."}
          description={administrator ? "Completed applications will appear here after applicants submit them." : "Applications will appear here when a System Admin assigns them to you."} announce />)}
        {!!list.items.length && <div hidden={!visibleResultsCurrent}>{administrator && enhanced ? <AdminApplicationTable items={list.items} selected={selected} onSelect={openApplication} /> : list.items.map(item => <button type="button" key={item.id} aria-pressed={selected === item.id} className="evaluation-list-item" onClick={() => openApplication(item.id)}>
          {enhanced ? <>
            <span className="application-row-heading"><strong>{item.name}</strong><StatusBadge status={item.status} /></span>
            <span className="reviewer-card-role">{opportunityName(item.opportunityId)}</span>
            <span className="reviewer-card-meta"><span>{item.reference}</span><time dateTime={item.submittedAt}>{formatDate(item.submittedAt)}</time></span>
            <span className="reviewer-card-cue">{reviewCue(item)}</span>
          </> : <>
            <strong>{item.name}</strong><span>{item.reference}</span><StatusBadge status={item.status} /><span>{opportunityName(item.opportunityId)}</span>
            <span className="muted">{item.assignment ? `${item.assignment.evaluator.email} - ${item.recommendation ?? "Recommendation needed"}` : "Not assigned"}</span>
          </>}
        </button>)}</div>}
        {resultsCurrent && list.nextOffset !== null && <button className="button button-secondary" disabled={busy} type="button" onClick={() => { if (list.nextOffset !== null) void refresh(list.nextOffset); }}>Load more applications</button>}
      </aside>
      <div className={enhanced ? "workspace-detail" : "evaluation-detail-slot"}>
      {enhanced && selected && <button type="button" className="text-button workspace-back" onClick={backToList}><Icon name="arrow" size={16} />{administrator ? "Back to applications" : "Back to list"}</button>}
      {selected ? <EvaluationPanel redesign={enhanced} key={selected} accountId={accountId} applicationId={selected} evaluators={list.evaluators} onChanged={changed} onNext={!administrator && !busy ? () => void reviewNext() : undefined} /> : <section className="panel evaluation-empty"><h2>Choose an application</h2><p>{list.role === "administrator" ? "Open a submitted application to assign an evaluator or read its recommendation." : "Select an assigned application to read the answers and save your recommendation."}</p></section>}
      </div>
    </div>
  </main>;
}
