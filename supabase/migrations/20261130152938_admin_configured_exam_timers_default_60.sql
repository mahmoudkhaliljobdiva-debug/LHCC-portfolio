-- Fixed, administrator-owned duration on every published Past / Shared Exam.
-- New exams default to 60 minutes; existing explicit 90/120/etc values remain.
-- Remove legacy Dentistry/Medical hardcoding so admins can set the real time.
alter table public.past_exams alter column time_limit_minutes set default 60;
alter table public.shared_exams alter column time_limit_minutes set default 60;
CREATE OR REPLACE FUNCTION private.fix_mock_exam_timer()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF NEW.time_limit_minutes IS NULL THEN
   NEW.time_limit_minutes:=60;
 END IF;
 IF NEW.time_limit_minutes NOT BETWEEN 1 AND 1440 THEN
   RAISE EXCEPTION 'Exam timer must be between 1 and 1440 minutes' USING errcode='23514';
 END IF;
 RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION private.save_past_exam(payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.require_exam_material(payload->>'bankId');
  return private.pretyped_save_past_exam(
    jsonb_set(payload,'{timeLimitMinutes}',
      to_jsonb(coalesce((payload->>'timeLimitMinutes')::integer,60)),true)
  );
end $function$;
CREATE OR REPLACE FUNCTION private.start_learning_exam(config jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare bid text:=config->>'bankId'; kind text:=config->>'source'; e record; a public.question_attempts; q record;
 learning text:=config->>'mode'; minutes integer:=(config->>'timeLimitMinutes')::integer;
 specialty_slug text; bank_name text; published_minutes integer;
begin

 -- Published Past / Shared Exams always use the administrator's configured
 -- duration (default 60); the student cannot override time or learning mode.
 if kind in ('SHARED','PAST') then
   if kind='PAST' then
     select p.time_limit_minutes into minutes
     from public.past_exams p where p.id=(config->>'sourceId')::uuid
       and p.question_bank_id=bid and p.status='PUBLISHED';
   else
     select s.time_limit_minutes into minutes
     from public.shared_exams s where s.id=(config->>'sourceId')::uuid
       and s.question_bank_id=bid and s.status='PUBLISHED';
   end if;
   minutes:=coalesce(minutes,60);
   learning:='EXAM';
   config:=config||jsonb_build_object('mode','EXAM','timeLimitMinutes',minutes);
 end if;
 if kind is null or kind not in ('SHARED','PAST') then return private.start_nonshared_learning_exam(config); end if;
 perform private.lock_exam_access(bid);
 if learning is null or learning not in ('EXAM','PRACTICE') or (config->>'count')::integer is null
  or (config->>'count')::integer not between 1 and 30 or (minutes is not null and minutes not between 1 and 1440) then
  raise exception 'Invalid setup' using errcode='23514'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||bid,0));
 select * into a from public.question_attempts where student_id=auth.uid() and question_bank_id=bid and status='IN_PROGRESS' for update;
 if found and a.mode='EXAM' then
  if a.setup_signature is distinct from config then raise exception 'Continue your unfinished attempt first' using errcode='23514'; end if;
  return a.id;
 end if;
 if found then update public.question_attempts set status='ABANDONED',submitted_at=now() where id=a.id; end if;
 if kind='SHARED' then
  select id,title,question_count,null::integer as exam_year into e from public.shared_exams
  where id=(config->>'sourceId')::uuid and question_bank_id=bid and status='PUBLISHED' for share;
 else
  perform 1 from public.past_exams where id=(config->>'sourceId')::uuid and question_bank_id=bid and status='PUBLISHED' for share;
  if not found then raise exception 'Exam unavailable' using errcode='42501'; end if;
  select id,title,(select count(*)::integer from public.past_exam_questions where exam_id=p.id) as question_count,exam_year into e
  from public.past_exams p where id=(config->>'sourceId')::uuid;
 end if;
 if not found then raise exception 'Exam unavailable' using errcode='42501'; end if;
 -- Server-owned, published timer: ignore a student's request payload.
 select s.slug,b.name into specialty_slug,bank_name
 from public.question_banks b join public.specialties s on s.id=b.specialty_id where b.id=bid;
 if kind='PAST' then
   select p.time_limit_minutes into published_minutes from public.past_exams p where p.id=e.id;
 else
   select x.time_limit_minutes into published_minutes from public.shared_exams x where x.id=e.id;
 end if;
 minutes:=coalesce(published_minutes,60);
 if e.question_count=0 or (kind='PAST' and e.question_count<>(select count(*) from private.past_exam_snapshots where exam_id=e.id))
  or (kind='SHARED' and e.question_count<>(select count(*) from private.shared_exam_questions where exam_id=e.id)) then
  raise exception 'Definition requires review' using errcode='23514'; end if;
 insert into public.question_attempts(student_id,question_bank_id,total_questions,mode,bank_name_snapshot,shared_exam_id,past_exam_id,
  exam_title_snapshot,exam_year_snapshot,learning_mode,source_kind,setup_signature,deadline_at)
 select auth.uid(),id,e.question_count,'EXAM',name,case when kind='SHARED' then e.id end,case when kind='PAST' then e.id end,e.title,e.exam_year,learning,kind,config,
  case when minutes is not null then now()+make_interval(mins=>minutes) end from public.question_banks where id=bid returning * into a;
 for q in select question_id,position,snapshot from private.shared_exam_questions where exam_id=e.id and kind='SHARED'
  union all select s.question_id,eq.position,s.snapshot from private.past_exam_snapshots s
  join public.past_exam_questions eq on eq.exam_id=s.exam_id and eq.question_id=s.question_id where s.exam_id=e.id and kind='PAST' order by position loop
  insert into public.question_attempt_questions(attempt_id,question_id,display_order,text,options,section_id_snapshot,case_title_snapshot,case_description_snapshot,source_number_snapshot)
  values(a.id,q.question_id,q.position,q.snapshot->>'text',
   (select jsonb_agg(jsonb_build_object('id',o->>'id','text',o->>'text') order by n) from jsonb_array_elements(q.snapshot->'options') with ordinality t(o,n)),
   q.snapshot->>'section_id',q.snapshot->>'case_title',q.snapshot->>'case_description',
   case when kind='PAST' then (select source_number from public.past_exam_questions where exam_id=e.id and question_id=q.question_id) end);
  insert into private.exam_question_solutions values(a.id,q.question_id,q.snapshot->>'correct_option_id');
 end loop;
 return a.id;
end $function$;
