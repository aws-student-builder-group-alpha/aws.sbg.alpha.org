import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluationRuntime } from './fixtures/evaluation-runtime.mjs';

test('all assigned reviewers including administrators must save independently before publication', async () => {
  const rt = await evaluationRuntime();
  try {
    const { app } = await rt.createApplication();
    const assign = (person, version, previous) => rt.rpc('manage_evaluation', { p_request: { action:'assign', applicationId:app.id, evaluatorId:person.id, expectedApplicationVersion:version, expectedAssignmentId:previous, reason:'', mutationId:crypto.randomUUID() } });
    const first = await assign(rt.first, 1, null);
    const admin = await assign(rt.admin, 2, first.assignmentId);
    const detail = await rt.rpc('evaluation_detail', { p_application_id:app.id });
    assert.equal(detail.assignments.length, 2);
    assert.equal(detail.myAssignment.id, admin.assignmentId);
    const review = (assignment, text) => rt.rpc('manage_evaluation', { p_request: { action:'save_review', applicationId:app.id, assignmentId:assignment.assignmentId, expectedVersion:0, recommendation:'Waitlisted', notes:text, mutationId:crypto.randomUUID() } });
    await assert.rejects(review(first,'cannot impersonate'), e => e.code === '42501');
    await review(admin,'admin private');
    let state = await rt.rpc('decision_state', { p_application_id:app.id });
    assert.equal(state.assignedCount, 2); assert.equal(state.reviewedCount, 1); assert.equal(state.canPublish, false);
    const pendingQueue = await rt.rpc('admin_application_queue',{p_filters:{review:'missing'}}); assert.equal(pendingQueue.items.filter(item=>item.id===app.id).length,1);
    const readyQueue = await rt.rpc('admin_application_queue',{p_filters:{review:'saved'}}); assert.equal(readyQueue.items.some(item=>item.id===app.id),false);
    const command = s => ({action:'publish',applicationId:app.id,assignmentId:s.assignmentId,expectedApplicationVersion:s.applicationVersion,expectedReviewVersion:s.reviewVersion,expectedReviewSet:s.reviewSet,outcome:'Waitlisted',reason:'',mutationId:crypto.randomUUID()});
    const stale = command(state);
    await assert.rejects(rt.rpc('manage_decision',{p_request:stale}), e => e.code === 'PT409');
    rt.as(rt.first); const evaluatorDetail = await rt.rpc('evaluation_detail', {p_application_id:app.id}); assert.equal(evaluatorDetail.assignments.length,1); assert.equal(JSON.stringify(evaluatorDetail).includes('admin private'),false);
    await review(first,'first private'); rt.as(rt.admin);
    state = await rt.rpc('decision_state', { p_application_id:app.id });
    assert.equal(state.reviewedCount, 2); assert.equal(state.canPublish, true);
    await assert.rejects(rt.rpc('manage_decision',{p_request:stale}), e => e.code === 'PT409');
    const queue = await rt.rpc('admin_application_queue',{p_filters:{review:'saved'}}); assert.equal(queue.items.filter(item=>item.id===app.id).length,1); assert.equal(queue.items.find(item=>item.id===app.id).reviewedCount,2);
    const req=command(state); const result=await rt.rpc('manage_decision',{p_request:req}); assert.equal(result.status,'Waitlisted');
    const basis=await rt.db.query('select assignment_id,review_version from decision_review_basis where decision_id=(select id from decision_history where application_id=$1)',[app.id]); assert.equal(basis.rows.length,2);
    assert.deepEqual(await rt.rpc('manage_decision',{p_request:req}),result);
  } finally { await rt.db.close(); }
});

test('removing an unavailable reviewer is audited and retains their saved work', async () => {
  const rt=await evaluationRuntime();
  try {
    const {app}=await rt.createApplication();
    const assign=(person,version,previous)=>rt.rpc('manage_evaluation',{p_request:{action:'assign',applicationId:app.id,evaluatorId:person.id,expectedApplicationVersion:version,expectedAssignmentId:previous,reason:'',mutationId:crypto.randomUUID()}});
    const first=await assign(rt.first,1,null), second=await assign(rt.second,2,first.assignmentId);
    rt.as(rt.first); await rt.rpc('manage_evaluation',{p_request:{action:'save_review',applicationId:app.id,assignmentId:first.assignmentId,expectedVersion:0,recommendation:'Accepted',notes:'kept',mutationId:crypto.randomUUID()}}); rt.as(rt.admin);
    const request={action:'remove',applicationId:app.id,assignmentId:second.assignmentId,expectedApplicationVersion:2,reason:'Unavailable',mutationId:crypto.randomUUID()};
    const receipt=await rt.rpc('manage_evaluation',{p_request:request});assert.deepEqual(await rt.rpc('manage_evaluation',{p_request:request}),receipt);
    const state=await rt.rpc('decision_state',{p_application_id:app.id});assert.equal(state.assignedCount,1);assert.equal(state.canPublish,true);
    const removal=await rt.db.query('select reason from evaluation_assignment_removals where assignment_id=$1',[second.assignmentId]);assert.equal(removal.rows[0].reason,'Unavailable');
    rt.as(rt.second); await assert.rejects(rt.rpc('evaluation_detail',{p_application_id:app.id}),e=>e.code==='42501');
  } finally {await rt.db.close();}
});
