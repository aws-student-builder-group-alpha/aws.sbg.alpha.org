-- Multiple current reviewers, with separate recommendations and immutable publication basis.
begin;
drop index public.evaluation_one_current_assignment;
create unique index evaluation_one_current_per_evaluator on public.evaluation_assignments(application_id,evaluator_id) where superseded_at is null;
create table public.evaluation_assignment_removals (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references public.evaluation_assignments(id),
  actor_id uuid not null references auth.users(id), reason text not null, removed_at timestamptz not null
);
alter table public.evaluation_assignment_removals enable row level security;
revoke all on public.evaluation_assignment_removals from public,anon,authenticated;

create table public.decision_review_basis (
  decision_id uuid not null references public.decision_history(id) on delete cascade,
  assignment_id uuid not null,
  review_version integer not null,
  primary key(decision_id,assignment_id),
  foreign key(assignment_id,review_version) references public.evaluation_review_history(assignment_id,version)
);
insert into public.decision_review_basis(decision_id,assignment_id,review_version) select id,assignment_id,review_version from public.decision_history;
alter table public.decision_review_basis enable row level security;
revoke all on public.decision_review_basis from public,anon,authenticated;
create function private.evaluation_review_set(p_app uuid) returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('assignmentId',s.id,'reviewVersion',coalesce(r.version,0)) order by s.id),'[]'::jsonb)
  from public.evaluation_assignments s left join public.evaluation_reviews r on r.assignment_id=s.id
  where s.application_id=p_app and s.superseded_at is null;
$$;
revoke all on function private.evaluation_review_set(uuid) from public,anon,authenticated;
create or replace function public.evaluation_list(p_offset integer default 0,p_search text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare staff_role text:=private.evaluation_role(); page jsonb;
begin
  if p_offset is null or p_offset<0 or p_offset>100000 or p_search is null or char_length(p_search)>100 then raise exception using errcode='22023',message='Invalid list request'; end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t."submittedAt" desc,t.id desc),'[]'::jsonb) into page from (
    select a.id,a.reference,a.data->'profile'->>'fullName' as name,a.data->>'opportunityId' as "opportunityId",
      a.status,a.version,a.submitted_at as "submittedAt",
      case when s.id is null then null else private.evaluation_assignment_json(s) end as assignment,
      r.recommendation,coalesce(r.version,0) as "reviewVersion"
    from public.applications a left join lateral (select e.* from public.evaluation_assignments e where e.application_id=a.id and e.superseded_at is null and (staff_role='administrator' or e.evaluator_id=auth.uid()) order by e.generation desc limit 1) s on true
    left join public.evaluation_reviews r on r.assignment_id=s.id
    where (staff_role='administrator' or (s.evaluator_id=auth.uid() and a.status in ('Under Review','Accepted','Waitlisted','Not Selected')))
      and (p_search='' or position(lower(p_search) in lower(a.reference||' '||a.email||' '||coalesce(a.data->'profile'->>'fullName','')))>0)
    order by a.submitted_at desc,a.id desc limit 26 offset p_offset
  ) t;
  return jsonb_build_object('role',staff_role,'items',(select coalesce(jsonb_agg(v order by n),'[]'::jsonb) from jsonb_array_elements(page) with ordinality t(v,n) where n<=25),
    'nextOffset',case when jsonb_array_length(page)>25 then p_offset+25 else null end,
    'evaluators',case when staff_role='administrator' then coalesce((select jsonb_agg(private.evaluation_person(s.user_id) order by u.email,s.user_id)
      from public.staff_memberships s join auth.users u on u.id=s.user_id where s.role in ('evaluator','administrator') and s.status='active'
      and u.email_confirmed_at is not null and exists(select 1 from auth.identities i where i.user_id=s.user_id and i.provider='google')),'[]'::jsonb) else '[]'::jsonb end);
end;
$$;

create or replace function public.admin_application_queue(p_offset integer default 0,p_filters jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  search text; state text; filter_track text; opportunity text; assignment text; review text; filters jsonb; result jsonb;
begin
  perform private.require_staff_admin();
  if p_offset is null or p_offset<0 or p_offset>100000 or jsonb_typeof(p_filters) is distinct from 'object' or octet_length(p_filters::text)>2048 then
    raise exception using errcode='22023',message='Invalid application queue request'; end if;
  if exists(select 1 from jsonb_each(p_filters) f where f.key not in ('search','status','track','opportunityId','assignment','review') or jsonb_typeof(f.value)<>'string') then
    raise exception using errcode='22023',message='Invalid application queue filters'; end if;
  search:=coalesce(p_filters->>'search',''); state:=coalesce(p_filters->>'status','all'); filter_track:=coalesce(p_filters->>'track','all');
  opportunity:=coalesce(p_filters->>'opportunityId',''); assignment:=coalesce(p_filters->>'assignment','all'); review:=coalesce(p_filters->>'review','all');
  if char_length(search)>100 or state not in ('all','Submitted','Under Review','Accepted','Waitlisted','Not Selected','Withdrawn')
    or filter_track not in ('all','CORE_TEAM','COMMITTEE') or assignment not in ('all','assigned','unassigned') or review not in ('all','saved','missing')
    or (opportunity<>'' and not exists(select 1 from public.draft_opportunities d where d.id=opportunity and (filter_track='all' or d.track=filter_track))) then
    raise exception using errcode='22023',message='Invalid status, track, opportunity, assignment or review filter'; end if;
  filters:=jsonb_build_object('search',search,'status',state,'track',filter_track,'opportunityId',opportunity,'assignment',assignment,'review',review);
  with matching as materialized (
    select a.id,a.reference,a.data->'profile'->>'fullName' as name,a.data->>'opportunityId' as "opportunityId",
      a.status,a.version,a.submitted_at as "submittedAt",
      case when s.id is null then null else private.evaluation_assignment_json(s) end as assignment,
      r.recommendation,coalesce(r.version,0) as "reviewVersion",
      (select count(*)::integer from public.evaluation_assignments e where e.application_id=a.id and e.superseded_at is null) as "assignedCount",
      (select count(*)::integer from public.evaluation_assignments e join public.evaluation_reviews er on er.assignment_id=e.id where e.application_id=a.id and e.superseded_at is null) as "reviewedCount"
    from public.applications a join public.draft_opportunities d on d.id=a.data->>'opportunityId'
    left join lateral (select e.* from public.evaluation_assignments e where e.application_id=a.id and e.superseded_at is null order by e.generation desc limit 1) s on true
    left join public.evaluation_reviews r on r.assignment_id=s.id
    where (search='' or position(lower(search) in lower(a.reference||' '||a.email||' '||coalesce(a.data->'profile'->>'fullName','')))>0)
      and (state='all' or a.status=state) and (filter_track='all' or d.track=filter_track) and (opportunity='' or d.id=opportunity)
      and (assignment='all' or assignment='assigned' and s.id is not null or assignment='unassigned' and s.id is null)
      and (review='all' or review='saved' and s.id is not null and not exists(select 1 from public.evaluation_assignments e left join public.evaluation_reviews er on er.assignment_id=e.id where e.application_id=a.id and e.superseded_at is null and er.assignment_id is null) or review='missing' and (s.id is null or exists(select 1 from public.evaluation_assignments e left join public.evaluation_reviews er on er.assignment_id=e.id where e.application_id=a.id and e.superseded_at is null and er.assignment_id is null)))
  ), stats as (
    select count(*)::integer as total,jsonb_build_object(
      'Submitted',count(*) filter(where status='Submitted'),'Under Review',count(*) filter(where status='Under Review'),
      'Accepted',count(*) filter(where status='Accepted'),'Waitlisted',count(*) filter(where status='Waitlisted'),
      'Not Selected',count(*) filter(where status='Not Selected'),'Withdrawn',count(*) filter(where status='Withdrawn')) as counts
    from matching
  )
  select jsonb_build_object('role','administrator',
    'items',(select coalesce(jsonb_agg(to_jsonb(page) order by page."submittedAt" desc,page.id desc),'[]') from (select * from matching order by "submittedAt" desc,id desc limit 25 offset p_offset) page),
    'nextOffset',case when p_offset+25<stats.total then p_offset+25 else null end,
    'queue',jsonb_build_object('filters',filters,'total',stats.total,'statusCounts',stats.counts),
    'evaluators',coalesce((select jsonb_agg(private.evaluation_person(s.user_id) order by u.email,s.user_id)
      from public.staff_memberships s join auth.users u on u.id=s.user_id where s.role in ('evaluator','administrator') and s.status='active'
      and u.email_confirmed_at is not null and exists(select 1 from auth.identities i where i.user_id=s.user_id and i.provider='google')),'[]'))
    into result from stats;
  return result;
end;
$$;

create or replace function public.admin_application_export(p_filters jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  search text; state text; filter_track text; opportunity text; assignment text; review text; filters jsonb; result jsonb;
begin
  perform private.require_staff_admin();
  if jsonb_typeof(p_filters) is distinct from 'object' or octet_length(p_filters::text)>2048 then
    raise exception using errcode='22023',message='Invalid application queue request'; end if;
  if exists(select 1 from jsonb_each(p_filters) f where f.key not in ('search','status','track','opportunityId','assignment','review') or jsonb_typeof(f.value)<>'string') then
    raise exception using errcode='22023',message='Invalid application queue filters'; end if;
  search:=coalesce(p_filters->>'search',''); state:=coalesce(p_filters->>'status','all'); filter_track:=coalesce(p_filters->>'track','all');
  opportunity:=coalesce(p_filters->>'opportunityId',''); assignment:=coalesce(p_filters->>'assignment','all'); review:=coalesce(p_filters->>'review','all');
  if char_length(search)>100 or state not in ('all','Submitted','Under Review','Accepted','Waitlisted','Not Selected','Withdrawn')
    or filter_track not in ('all','CORE_TEAM','COMMITTEE') or assignment not in ('all','assigned','unassigned') or review not in ('all','saved','missing')
    or (opportunity<>'' and not exists(select 1 from public.draft_opportunities d where d.id=opportunity and (filter_track='all' or d.track=filter_track))) then
    raise exception using errcode='22023',message='Invalid status, track, opportunity, assignment or review filter'; end if;
  filters:=jsonb_build_object('search',search,'status',state,'track',filter_track,'opportunityId',opportunity,'assignment',assignment,'review',review);
  with matching as materialized (
    select a.id,a.submitted_at,jsonb_build_object(
      'reference',a.reference,'email',a.email,'status',a.status,'submittedAt',a.submitted_at,'withdrawnAt',a.withdrawn_at,
      'formVersion',coalesce((a.data->>'formVersion')::int,1),'profile',a.data->'profile','track',a.data->>'track','opportunityId',a.data->>'opportunityId','answers',a.data->'answers',
      'accuracy',a.data->'accuracy','processingConsent',a.data->'processingConsent','updatesConsent',a.data->'updatesConsent') as row
    from public.applications a join public.draft_opportunities d on d.id=a.data->>'opportunityId'
    left join lateral (select e.* from public.evaluation_assignments e where e.application_id=a.id and e.superseded_at is null order by e.generation desc limit 1) s on true
    left join public.evaluation_reviews r on r.assignment_id=s.id
    where (search='' or position(lower(search) in lower(a.reference||' '||a.email||' '||coalesce(a.data->'profile'->>'fullName','')))>0)
      and (state='all' or a.status=state) and (filter_track='all' or d.track=filter_track) and (opportunity='' or d.id=opportunity)
      and (assignment='all' or assignment='assigned' and s.id is not null or assignment='unassigned' and s.id is null)
      and (review='all' or review='saved' and s.id is not null and not exists(select 1 from public.evaluation_assignments e left join public.evaluation_reviews er on er.assignment_id=e.id where e.application_id=a.id and e.superseded_at is null and er.assignment_id is null) or review='missing' and (s.id is null or exists(select 1 from public.evaluation_assignments e left join public.evaluation_reviews er on er.assignment_id=e.id where e.application_id=a.id and e.superseded_at is null and er.assignment_id is null)))
  ), stats as (
    select count(*) as total,coalesce(sum(octet_length(row::text)+1),0) as bytes from matching
  )
  select case when stats.bytes>67108864 then null else jsonb_build_object(
    'filters',filters,'generatedAt',statement_timestamp(),'total',stats.total,
    'rows',(select coalesce(jsonb_agg(row order by submitted_at desc,id desc),'[]'::jsonb) from matching)) end into result from stats;
  if result is null then raise exception using errcode='PT413',message='Export is too large; narrow the queue filters'; end if;
  return result;
end;
$$;

create or replace function public.evaluation_detail(p_application_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare staff_role text:=private.evaluation_access(p_application_id); a public.applications; s public.evaluation_assignments; r public.evaluation_reviews; own_assignment public.evaluation_assignments; own_review public.evaluation_reviews; reviewers jsonb;
begin
  select * into strict a from public.applications where id=p_application_id;
  select * into s from public.evaluation_assignments where application_id=a.id and superseded_at is null and (staff_role='administrator' or evaluator_id=auth.uid()) order by generation desc limit 1;
  select * into r from public.evaluation_reviews where assignment_id=s.id;
  select * into own_assignment from public.evaluation_assignments where application_id=a.id and evaluator_id=auth.uid() and superseded_at is null;
  select * into own_review from public.evaluation_reviews where assignment_id=own_assignment.id;
  select coalesce(jsonb_agg(jsonb_build_object('assignment',private.evaluation_assignment_json(e),'review',case when er.assignment_id is null then null else jsonb_build_object('version',er.version,'recommendation',er.recommendation,'notes',er.notes,'updatedAt',er.updated_at) end) order by e.generation),'[]'::jsonb) into reviewers
    from public.evaluation_assignments e left join public.evaluation_reviews er on er.assignment_id=e.id
    where e.application_id=a.id and e.superseded_at is null and (staff_role='administrator' or e.evaluator_id=auth.uid());
  return jsonb_build_object('role',staff_role,'application',private.application_json(a),
    'assignment',case when s.id is null then null else private.evaluation_assignment_json(s) end,
    'review',case when r.assignment_id is null then null else jsonb_build_object('version',r.version,'recommendation',r.recommendation,'notes',r.notes,'updatedAt',r.updated_at) end,
    'myAssignment',case when own_assignment.id is null then null else private.evaluation_assignment_json(own_assignment) end,
    'myReview',case when own_review.assignment_id is null then null else jsonb_build_object('version',own_review.version,'recommendation',own_review.recommendation,'notes',own_review.notes,'updatedAt',own_review.updated_at) end,
    'assignments',reviewers,'canEdit',a.status in ('Submitted','Under Review'));
end;
$$;

create or replace function public.evaluation_history(p_application_id uuid,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare staff_role text:=private.evaluation_access(p_application_id); page jsonb;
begin
  if p_offset is null or p_offset<0 or p_offset>100000 then raise exception using errcode='22023',message='Invalid history request'; end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t."createdAt" desc,t.id desc),'[]'::jsonb) into page from (
    select h.id,'review'::text as kind,s.generation,private.evaluation_person(s.evaluator_id) as evaluator,
      private.evaluation_person(h.actor_id) as actor,h.created_at as "createdAt",null::text as reason,h.recommendation,h.notes,h.version as "reviewVersion"
    from public.evaluation_review_history h join public.evaluation_assignments s on s.id=h.assignment_id
    join public.evaluation_reviews r on r.assignment_id=s.id
    where s.application_id=p_application_id and (staff_role='administrator' or (s.superseded_at is not null and h.version=r.version))
    union all
    select s.id,'assignment',s.generation,private.evaluation_person(s.evaluator_id),private.evaluation_person(s.assigned_by),s.assigned_at,s.reason,null,null,null
    from public.evaluation_assignments s where s.application_id=p_application_id and staff_role='administrator'
    union all
    select x.id,'removal',s.generation,private.evaluation_person(s.evaluator_id),private.evaluation_person(x.actor_id),x.removed_at,x.reason,null,null,null
    from public.evaluation_assignment_removals x join public.evaluation_assignments s on s.id=x.assignment_id where s.application_id=p_application_id and staff_role='administrator'
    order by "createdAt" desc,id desc limit 26 offset p_offset
  ) t;
  return jsonb_build_object('items',(select coalesce(jsonb_agg(v order by n),'[]'::jsonb) from jsonb_array_elements(page) with ordinality t(v,n) where n<=25),
    'nextOffset',case when jsonb_array_length(page)>25 then p_offset+25 else null end);
end;
$$;

create or replace function public.manage_evaluation(p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); staff_role text; action text; app_id uuid; mutation uuid; target uuid; expected_assignment uuid;
  expected integer; current_review integer; generation integer; changed_at timestamptz; request_hash text;
  a public.applications; s public.evaluation_assignments; r public.evaluation_reviews; receipt public.evaluation_commands;
  result jsonb; keys text[];
begin
  -- Shared order with staff grants: authority lock, applicant account, application, assignment/review.
  perform pg_advisory_xact_lock(20261019,1);
  staff_role:=private.evaluation_role();
  if jsonb_typeof(p_request) is distinct from 'object' or octet_length(p_request::text)>32768 then raise exception using errcode='22023',message='Invalid evaluation request'; end if;
  action:=p_request->>'action';
  select array_agg(k order by k) into keys from jsonb_object_keys(p_request) k;
  if action='assign' and staff_role='administrator' then
    if keys is distinct from array['action','applicationId','evaluatorId','expectedApplicationVersion','expectedAssignmentId','mutationId','reason'] then raise exception using errcode='22023',message='Invalid assignment request'; end if;
    if jsonb_typeof(p_request->'reason') is distinct from 'string' or char_length(p_request->>'reason')>500
      or jsonb_typeof(p_request->'expectedApplicationVersion') is distinct from 'number' then raise exception using errcode='22023',message='Invalid assignment fields'; end if;
    expected:=(p_request->>'expectedApplicationVersion')::integer;
    if expected<1 then raise exception using errcode='22023',message='Invalid application revision'; end if;
    target:=(p_request->>'evaluatorId')::uuid;
    expected_assignment:=(p_request->>'expectedAssignmentId')::uuid;
    if target is null or (jsonb_typeof(p_request->'expectedAssignmentId') not in ('string','null')) then raise exception using errcode='22023',message='Invalid assignment'; end if;
  elsif action='remove' and staff_role='administrator' then
    if keys is distinct from array['action','applicationId','assignmentId','expectedApplicationVersion','mutationId','reason'] or jsonb_typeof(p_request->'reason') is distinct from 'string' or private.application_trim(p_request->>'reason')='' or char_length(p_request->>'reason')>500 or jsonb_typeof(p_request->'expectedApplicationVersion') is distinct from 'number' then raise exception using errcode='22023',message='Invalid removal request'; end if;
    expected:=(p_request->>'expectedApplicationVersion')::integer;
    expected_assignment:=(p_request->>'assignmentId')::uuid;
    if expected<1 or expected_assignment is null then raise exception using errcode='22023',message='Invalid removal revision'; end if;
  elsif action='save_review' and staff_role in ('administrator','evaluator') then
    if keys is distinct from array['action','applicationId','assignmentId','expectedVersion','mutationId','notes','recommendation'] then raise exception using errcode='22023',message='Invalid recommendation request'; end if;
    if jsonb_typeof(p_request->'notes') is distinct from 'string' or char_length(p_request->>'notes')>5000
      or jsonb_typeof(p_request->'expectedVersion') is distinct from 'number'
      or coalesce(p_request->>'recommendation','') not in ('Accepted','Waitlisted','Not Selected') then raise exception using errcode='22023',message='Invalid recommendation fields'; end if;
    expected:=(p_request->>'expectedVersion')::integer;
    if expected<0 or expected>=2147483647 then raise exception using errcode='22023',message='Invalid review revision'; end if;
    expected_assignment:=(p_request->>'assignmentId')::uuid;
    if expected_assignment is null then raise exception using errcode='22023',message='Assignment required'; end if;
  else raise exception using errcode='42501',message='This staff role cannot perform that operation'; end if;
  app_id:=(p_request->>'applicationId')::uuid; mutation:=(p_request->>'mutationId')::uuid;
  if app_id is null or mutation is null then raise exception using errcode='22023',message='Application and operation required'; end if;
  perform 1 from auth.users where id=(select owner_id from public.applications where id=app_id) for update;
  select * into a from public.applications where id=app_id for update;
  if not found then
    if staff_role='evaluator' then raise exception using errcode='42501',message='This assignment is no longer available'; end if;
    raise exception using errcode='P0002',message='Application unavailable';
  end if;
  if action='save_review' then
    select * into s from public.evaluation_assignments where application_id=app_id and id=expected_assignment and evaluator_id=actor and superseded_at is null for update;
  elsif action='remove' then
    select * into s from public.evaluation_assignments where application_id=app_id and id=expected_assignment and superseded_at is null for update;
  else
    select * into s from public.evaluation_assignments where application_id=app_id and superseded_at is null order by generation desc limit 1 for update;
  end if;
  if action='save_review' and (s.id is null or s.evaluator_id<>actor or s.id<>expected_assignment or a.status='Withdrawn' or a.owner_id=actor) then
    raise exception using errcode='42501',message='This assignment is no longer available'; end if;
  if a.status not in ('Submitted','Under Review') then raise exception using errcode='PT409',message='This application is read-only'; end if;
  if action='assign' and target=a.owner_id then raise exception using errcode='22023',message='Choose an evaluator separate from the applicant account'; end if;
  request_hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
  select * into receipt from public.evaluation_commands where actor_id=actor and mutation_id=mutation;
  if found then
    if receipt.request_hash<>request_hash or receipt.application_id<>app_id then raise exception using errcode='22023',message='Operation identifier reused'; end if;
    return receipt.result;
  end if;
  changed_at:=clock_timestamp();
  if action='assign' then
    if a.version<>expected or s.id is distinct from expected_assignment then raise exception using errcode='PT409',message='Assignment changed in another session'; end if;
    if not exists(select 1 from public.staff_memberships m join auth.users u on u.id=m.user_id
      where m.user_id=target and m.role in ('evaluator','administrator') and m.status='active' and u.email_confirmed_at is not null
      and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google')) then
      raise exception using errcode='22023',message='Choose an active evaluator'; end if;
    select * into s from public.evaluation_assignments where application_id=app_id and evaluator_id=target and superseded_at is null;
    if s.id is null then
      select coalesce(max(e.generation),0)+1 into generation from public.evaluation_assignments e where e.application_id=app_id;
      insert into public.evaluation_assignments(application_id,generation,evaluator_id,assigned_by,reason,assigned_at)
        values(app_id,generation,target,actor,btrim(p_request->>'reason'),changed_at) returning * into s;
    end if;
    if a.status='Submitted' then
      update public.applications set status='Under Review',version=version+1 where id=app_id returning * into a;
      insert into public.application_public_history(application_id,version,status,created_at) values(a.id,a.version,a.status,changed_at);
    end if;
    select * into r from public.evaluation_reviews where assignment_id=s.id;
    current_review:=coalesce(r.version,0);
  elsif action='remove' then
    if a.version<>expected or s.id is null then raise exception using errcode='PT409',message='Assignment changed in another session'; end if;
    update public.evaluation_assignments set superseded_at=changed_at where id=s.id;
    insert into public.evaluation_assignment_removals(assignment_id,actor_id,reason,removed_at) values(s.id,actor,private.application_trim(p_request->>'reason'),changed_at);
    select * into r from public.evaluation_reviews where assignment_id=s.id;
    current_review:=coalesce(r.version,0);
  else
    select * into r from public.evaluation_reviews where assignment_id=s.id for update;
    current_review:=coalesce(r.version,0);
    if current_review<>expected then raise exception using errcode='PT409',message='Recommendation changed in another session'; end if;
    insert into public.evaluation_reviews(assignment_id,recommendation,notes,version,updated_at)
      values(s.id,p_request->>'recommendation',p_request->>'notes',current_review+1,changed_at)
      on conflict(assignment_id) do update set recommendation=excluded.recommendation,notes=excluded.notes,version=excluded.version,updated_at=excluded.updated_at;
    current_review:=current_review+1;
    insert into public.evaluation_review_history(assignment_id,version,recommendation,notes,actor_id,created_at)
      values(s.id,current_review,p_request->>'recommendation',p_request->>'notes',actor,changed_at);
  end if;
  result:=jsonb_build_object('applicationId',app_id,'applicationVersion',a.version,'status',a.status,
    'assignmentId',s.id,'generation',s.generation,'reviewVersion',current_review,'updatedAt',changed_at);
  insert into public.evaluation_commands(actor_id,mutation_id,application_id,request_hash,result) values(actor,mutation,app_id,request_hash,result);
  return result;
exception when invalid_text_representation or numeric_value_out_of_range then raise exception using errcode='22023',message='Invalid evaluation identifiers or revisions';
end;
$$;

create or replace function public.decision_state(p_application_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a public.applications; s public.evaluation_assignments; r public.evaluation_reviews; maximum integer; accepted integer;
begin
  perform private.require_staff_admin();
  select * into a from public.applications where id=p_application_id;
  if not found then raise exception using errcode='P0002',message='Application unavailable'; end if;
  select * into s from public.evaluation_assignments where application_id=a.id and superseded_at is null order by generation desc limit 1;
  select * into r from public.evaluation_reviews where assignment_id=s.id;
  select capacity into strict maximum from public.opportunity_capacities where opportunity_id=a.data->>'opportunityId';
  select count(*)::integer into accepted from public.applications where status='Accepted' and data->>'opportunityId'=a.data->>'opportunityId';
  return jsonb_build_object('applicationId',a.id,'applicationVersion',a.version,'status',a.status,
    'assignmentId',s.id,'assignmentGeneration',coalesce(s.generation,0),'reviewVersion',coalesce(r.version,0),'recommendation',r.recommendation,
    'reviewSet',encode(sha256(convert_to(private.evaluation_review_set(a.id)::text,'UTF8')),'hex'),
    'assignedCount',(select count(*) from public.evaluation_assignments e where e.application_id=a.id and e.superseded_at is null),
    'reviewedCount',(select count(*) from public.evaluation_assignments e join public.evaluation_reviews er on er.assignment_id=e.id where e.application_id=a.id and e.superseded_at is null),
    'capacity',maximum,'accepted',accepted,'canPublish',a.status='Under Review' and s.id is not null and not exists(select 1 from public.evaluation_assignments e left join public.evaluation_reviews er on er.assignment_id=e.id where e.application_id=a.id and e.superseded_at is null and er.assignment_id is null),
    'canAmend',a.status in ('Accepted','Waitlisted','Not Selected'));
end;
$$;

create or replace function public.manage_decision(p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); app_id uuid; mutation uuid; assignment uuid; expected integer; review_revision integer;
  action text; outcome text; reason text; keys text[]; request_hash text; maximum integer; accepted integer; changed_at timestamptz;
  decision_id uuid; active_count integer; a public.applications; s public.evaluation_assignments; r public.evaluation_reviews; receipt public.decision_commands; result jsonb; previous text;
begin
  -- Same authority/account/application order as staff and evaluation commands.
  perform pg_advisory_xact_lock(20261019,1);
  perform private.require_staff_admin();
  if jsonb_typeof(p_request) is distinct from 'object' or octet_length(p_request::text)>8192 then raise exception using errcode='22023',message='Invalid decision request'; end if;
  select array_agg(k order by k) into keys from jsonb_object_keys(p_request) k;
  if keys not in (array['action','applicationId','assignmentId','expectedApplicationVersion','expectedReviewVersion','mutationId','outcome','reason'],array['action','applicationId','assignmentId','expectedApplicationVersion','expectedReviewSet','expectedReviewVersion','mutationId','outcome','reason']) then raise exception using errcode='22023',message='Invalid decision fields'; end if;
  action:=p_request->>'action'; outcome:=p_request->>'outcome'; reason:=p_request->>'reason';
  if coalesce(action,'') not in ('publish','amend') or coalesce(outcome,'') not in ('Accepted','Waitlisted','Not Selected')
    or jsonb_typeof(p_request->'reason') is distinct from 'string' or char_length(reason)>500
    or (action='publish' and reason<>'') or (action='amend' and private.application_trim(reason)='')
    or jsonb_typeof(p_request->'expectedApplicationVersion') is distinct from 'number'
    or jsonb_typeof(p_request->'expectedReviewVersion') is distinct from 'number' then raise exception using errcode='22023',message='Invalid outcome, reason or revision'; end if;
  app_id:=(p_request->>'applicationId')::uuid; mutation:=(p_request->>'mutationId')::uuid; assignment:=(p_request->>'assignmentId')::uuid;
  expected:=(p_request->>'expectedApplicationVersion')::integer; review_revision:=(p_request->>'expectedReviewVersion')::integer;
  if app_id is null or mutation is null or assignment is null or expected<1 or review_revision<1 then raise exception using errcode='22023',message='Application, current review and operation required'; end if;
  perform 1 from auth.users where id=(select owner_id from public.applications where id=app_id) for update;
  select * into a from public.applications where id=app_id for update;
  if not found then raise exception using errcode='P0002',message='Application unavailable'; end if;
  request_hash:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
  select * into receipt from public.decision_commands where actor_id=actor and mutation_id=mutation;
  if found then
    if receipt.application_id<>app_id or receipt.request_hash<>request_hash then raise exception using errcode='22023',message='Operation identifier reused'; end if;
    return receipt.result;
  end if;
  perform 1 from public.evaluation_assignments where application_id=app_id and superseded_at is null order by id for update;
  select count(*) into active_count from public.evaluation_assignments where application_id=app_id and superseded_at is null;
  if active_count>1 and coalesce(p_request->>'expectedReviewSet','') !~ '^[a-f0-9]{64}$' then raise exception using errcode='PT409',message='Refresh all recommendations before publication'; end if;
  if p_request ? 'expectedReviewSet' and (p_request->>'expectedReviewSet') is distinct from encode(sha256(convert_to(private.evaluation_review_set(app_id)::text,'UTF8')),'hex') then raise exception using errcode='PT409',message='Assigned recommendations changed'; end if;
  if active_count=0 or exists(select 1 from public.evaluation_assignments e left join public.evaluation_reviews er on er.assignment_id=e.id where e.application_id=app_id and e.superseded_at is null and er.assignment_id is null) then raise exception using errcode='PT409',message='All assigned reviewers must save a recommendation'; end if;
  select * into s from public.evaluation_assignments where application_id=app_id and superseded_at is null order by generation desc limit 1;
  select * into r from public.evaluation_reviews where assignment_id=s.id for update;
  if a.version<>expected or s.id is distinct from assignment or r.version is distinct from review_revision then raise exception using errcode='PT409',message='Application, assignment or review changed'; end if;
  if (action='publish' and a.status<>'Under Review') or (action='amend' and a.status not in ('Accepted','Waitlisted','Not Selected')) then raise exception using errcode='PT409',message='This application cannot accept that decision'; end if;
  if outcome=a.status then raise exception using errcode='22023',message='Choose a different outcome'; end if;
  -- Publication and withdrawal lock this row after their application lock. Count
  -- current accepted statuses after locking; no mutable counters can drift.
  select capacity into strict maximum from public.opportunity_capacities where opportunity_id=a.data->>'opportunityId' for update;
  select count(*)::integer into accepted from public.applications where status='Accepted' and data->>'opportunityId'=a.data->>'opportunityId';
  if outcome='Accepted' and a.status<>'Accepted' and accepted>=maximum then raise exception using errcode='PT409',message='No accepted places remain for this opportunity',detail='CAPACITY_FULL'; end if;
  previous:=a.status; changed_at:=clock_timestamp();
  update public.applications set status=outcome,version=version+1 where id=app_id returning * into a;
  insert into public.application_public_history(application_id,version,status,created_at) values(a.id,a.version,a.status,changed_at);
  insert into public.decision_history(application_id,application_version,action,previous_status,outcome,reason,assignment_id,review_version,actor_id,created_at)
    values(app_id,a.version,action,previous,outcome,private.application_trim(reason),s.id,r.version,actor,changed_at) returning id into decision_id;
  insert into public.decision_review_basis(decision_id,assignment_id,review_version)
    select decision_id,e.id,er.version from public.evaluation_assignments e join public.evaluation_reviews er on er.assignment_id=e.id where e.application_id=app_id and e.superseded_at is null;
  result:=jsonb_build_object('applicationId',app_id,'applicationVersion',a.version,'status',a.status,'updatedAt',changed_at);
  insert into public.decision_commands(actor_id,mutation_id,application_id,request_hash,result) values(actor,mutation,app_id,request_hash,result);
  return result;
exception when invalid_text_representation or numeric_value_out_of_range then raise exception using errcode='22023',message='Invalid decision identifiers or revisions';
end;
$$;
commit;
