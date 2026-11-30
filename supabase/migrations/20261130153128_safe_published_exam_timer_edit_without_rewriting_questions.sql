-- Published exam metadata is authoritative: source drafts may predate new imported questions.
-- Time changes never rewrite published questions or snapshots.
CREATE OR REPLACE FUNCTION private.admin_past_exams(bank_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_active_role('ADMIN') then raise exception 'Admin required' using errcode='42501'; end if;
  return jsonb_build_object('exams',coalesce((select jsonb_agg(d.content || jsonb_build_object('status',e.status,'timeLimitMinutes',coalesce(e.time_limit_minutes,60),'publishedQuestionCount',
      (select count(*) from public.past_exam_questions pe where pe.exam_id=e.id)) order by e.exam_year desc nulls last,e.created_at desc)
    from public.past_exams e join private.past_exam_drafts d on d.exam_id=e.id where e.question_bank_id=bank_id),'[]'),
    'sources',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'filename',s.filename,'storagePath',s.storage_path)) from public.exam_sources s where s.question_bank_id=bank_id),'[]'));
end $function$;
CREATE OR REPLACE FUNCTION private.save_past_exam(payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare current_status text;
        eid uuid:=nullif(payload->>'id','')::uuid;
begin
  perform private.require_exam_material(payload->>'bankId');
  select status into current_status from public.past_exams
  where id=eid and question_bank_id=payload->>'bankId' for update;
  if current_status='PUBLISHED' then
    if payload->>'status'='ARCHIVED' then
      if not private.is_active_role('ADMIN'::public.user_role) then
        raise exception 'Admin required' using errcode='42501';
      end if;
      update public.past_exams set status='ARCHIVED',updated_at=now() where id=eid;
      update private.past_exam_drafts set content=jsonb_set(content,'{status}','"ARCHIVED"'::jsonb,true) where exam_id=eid;
      return eid;
    end if;
    raise exception 'Published exam question sets are locked; use set_past_exam_timer to change duration'
      using errcode='23514';
  end if;
  return private.pretyped_save_past_exam(
    jsonb_set(payload,'{timeLimitMinutes}',
      to_jsonb(coalesce((payload->>'timeLimitMinutes')::integer,60)),true)
  );
end $function$;
create or replace function private.set_past_exam_timer(target_exam_id uuid, target_minutes integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not private.is_active_role('ADMIN'::public.user_role) then
    raise exception 'Admin required' using errcode='42501';
  end if;
  if target_exam_id is null or target_minutes is null or target_minutes not between 1 and 1440 then
    raise exception 'Exam duration must be between 1 and 1440 minutes' using errcode='23514';
  end if;
  update public.past_exams
    set time_limit_minutes=target_minutes,updated_at=now()
    where id=target_exam_id;
  if not found then raise exception 'Exam not found' using errcode='23514'; end if;
  update private.past_exam_drafts
    set content=jsonb_set(content,'{timeLimitMinutes}',to_jsonb(target_minutes),true)
    where exam_id=target_exam_id;
end $$;
create or replace function public.set_past_exam_timer(target_exam_id uuid, target_minutes integer)
returns void language sql set search_path='' as $$
  select private.set_past_exam_timer(target_exam_id,target_minutes);
$$;
revoke all on function public.set_past_exam_timer(uuid,integer) from public,anon;
grant execute on function public.set_past_exam_timer(uuid,integer) to authenticated;
