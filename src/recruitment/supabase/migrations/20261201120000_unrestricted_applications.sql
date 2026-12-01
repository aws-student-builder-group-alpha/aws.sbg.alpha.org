-- Allow applications regardless of the previous intake schedule or state.
begin;
create or replace function public.get_application_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.applications; settings public.recruitment_settings; server_time timestamptz := clock_timestamp();
begin
  if not public.is_applicant_account() then raise exception using errcode='42501',message='Applicant access required'; end if;
  select * into strict settings from public.recruitment_settings where id;
  select * into a from public.applications where owner_id=auth.uid() order by submitted_at desc,id desc limit 1;
  return jsonb_build_object('application',case when a.id is null then null else private.application_json(a) end,
    'applications',coalesce((select jsonb_agg(private.application_json(x) order by x.submitted_at desc,x.id desc) from public.applications x where x.owner_id=auth.uid()),'[]'::jsonb),
    'draftSubmitted',exists(select 1 from public.applications x join public.applicant_drafts d on d.owner_id=x.owner_id and d.version=x.source_draft_version where x.owner_id=auth.uid()),
    'intake',jsonb_build_object('opensAt',settings.opens_at,'closesAt',settings.closes_at,'state',settings.intake_state,'serverNow',server_time,
      'accepting',true));
end;
$$;

create or replace function public.submit_applicant_application(p_expected_version integer,p_mutation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid; draft public.applicant_drafts; a public.applications;
  snapshot jsonb; errors jsonb; constraint_name text; attempt integer;
begin
  actor := private.require_applicant();
  if p_expected_version is null or p_expected_version<1 or p_mutation_id is null then raise exception using errcode='22023',message='Invalid submission request'; end if;
  select * into a from public.applications where owner_id=actor and (submit_mutation_id=p_mutation_id or source_draft_version=p_expected_version) order by (submit_mutation_id=p_mutation_id) desc limit 1 for update;
  if found then
    if a.submit_mutation_id=p_mutation_id and a.source_draft_version<>p_expected_version then raise exception using errcode='22023',message='Operation identifier reused'; end if;
    return private.application_json(a);
  end if;
  select * into draft from public.applicant_drafts where owner_id=actor for update;
  if not found or draft.version<>p_expected_version then raise exception using errcode='PT409',message='Draft changed before submission'; end if;
  if exists(select 1 from public.applications where owner_id=actor and data->>'opportunityId'=draft.data->>'opportunityId') then raise exception using errcode='PT409',message='You already applied for this role'; end if;
  snapshot := draft.data;
  if snapshot->>'formVersion'='2' then
    -- Retired text remains in the draft for copying, never in a new submission.
    snapshot := jsonb_set(jsonb_set(jsonb_set(snapshot,'{profile,experience}','""'),'{answers,availability}','""'),'{answers,pathway}','""');
  end if;
  errors := private.submission_errors(snapshot);
  -- New submissions require a resume; legacy CHECK validation and receipts stay valid.
  if coalesce(btrim(draft.data->>'resumeUrl'),'')='' then
    errors := errors || jsonb_build_object('resumeUrl','Add a resume link before submitting.');
  end if;
  if errors<>'{}'::jsonb then raise exception using errcode='PT422',message='Complete your application before submitting',detail=errors::text; end if;
  for attempt in 1..5 loop
    begin
      insert into public.applications(owner_id,reference,email,data,privacy_version,consented_at,source_draft_version,submit_mutation_id)
      values(actor,'ALPHA-2026-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
        (select email from auth.users where id=actor),snapshot,draft.privacy_version,draft.consented_at,draft.version,p_mutation_id) returning * into a;
      exit;
    exception when unique_violation then
      get stacked diagnostics constraint_name = CONSTRAINT_NAME;
      if constraint_name<>'applications_reference_key' or attempt=5 then raise; end if;
    end;
  end loop;
  insert into public.application_public_history(application_id,version,status,created_at) values(a.id,a.version,a.status,a.submitted_at);
  return private.application_json(a);
end;
$$;

commit;
