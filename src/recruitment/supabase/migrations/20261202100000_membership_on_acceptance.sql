begin;

-- Issue a card only from a published decision, never from a draft recommendation.
create function private.alpha_issue_accepted_card(p_application uuid, p_actor uuid, p_published_at timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare m public.alpha_members;
begin
 insert into public.alpha_members(owner_id,application_id,full_name,position,joined_on)
 select a.owner_id,a.id,private.application_trim(a.data#>>'{profile,fullName}'),
  case a.data->>'opportunityId'
   when 'core-finance' then 'Co-Finance Head'
   when 'core-secretariat' then 'Executive Secretary'
   when 'core-operations' then 'Operations Secretary'
   when 'core-creatives' then 'Vice Chief Creatives Officer'
   when 'core-marketing' then 'Marketing Secretary'
   when 'core-relations' then 'Vice Chief Relations Officer'
   when 'committee-finance' then 'Finance Committee Member'
   when 'committee-secretariat' then 'Secretariat Committee Member'
   when 'committee-operations' then 'Operations and Events Committee Member'
   when 'committee-creatives' then 'Creatives and Graphics Committee Member'
   when 'committee-marketing' then 'Marketing and Management Committee Member'
   when 'committee-relations' then 'Relations and Communications Committee Member'
   when 'skillbuilders-cloud' then 'SkillBuilders Committee Member (Cloud)'
   when 'skillbuilders-ai' then 'SkillBuilders Committee Member (AI/ML)'
   when 'skillbuilders-web' then 'SkillBuilders Committee Member (Web Development)'
   when 'buildher' then 'BuildHer+ Ambassador'
   else 'Alpha Member'
  end,(p_published_at at time zone 'Asia/Manila')::date
 from public.applications a where a.id=p_application and a.status='Accepted'
 on conflict(owner_id) do nothing
 returning * into m;
 if found then
  insert into public.alpha_membership_history(member_id,actor_id,reason,position,joined_on,status)
  values(m.id,p_actor,'Published recruitment acceptance',m.position,m.joined_on,m.status);
  insert into public.alpha_audit_events(actor_id,action,object_id)
  values(p_actor,'membership.active',m.id);
 end if;
end;
$$;

create function private.alpha_issue_card_on_decision()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform private.alpha_issue_accepted_card(new.application_id,new.actor_id,new.created_at);
 return new;
end;
$$;
revoke all on function private.alpha_issue_accepted_card(uuid,uuid,timestamptz), private.alpha_issue_card_on_decision() from public,anon,authenticated;
create trigger alpha_issue_card_on_decision after insert on public.decision_history for each row
 when (new.outcome='Accepted') execute function private.alpha_issue_card_on_decision();

-- Restore missing cards for current published acceptances without replacing
-- an existing ID, portrait, staff override, or explicitly revoked membership.
do $$
declare accepted record;
begin
 for accepted in
  select distinct on (a.owner_id) d.application_id,d.actor_id,d.created_at
  from public.applications a cross join lateral (
   select application_id,actor_id,created_at from public.decision_history
   where application_id=a.id and outcome='Accepted' order by application_version desc limit 1
  ) d
  where a.status='Accepted' and not exists(select 1 from public.alpha_members m where m.owner_id=a.owner_id)
  order by a.owner_id,d.created_at,a.id
 loop
  perform private.alpha_issue_accepted_card(accepted.application_id,accepted.actor_id,accepted.created_at);
 end loop;
end;
$$;

commit;
