-- Automatically grade timed exams that expired but remained IN_PROGRESS so an old attempt cannot lock the course.
-- Do not discard unexpired attempts. Give students an explicit, owned, audited option to end an unfinished attempt.
CREATE OR REPLACE FUNCTION private.original_exam_bank_data(bank_id text, subject_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare target uuid:=coalesce(subject_id,auth.uid()); bank public.question_banks; eligible integer;
begin
  if subject_id is not null then
    if not private.is_active_role('ADMIN') or not exists(select 1 from public.profiles where id=target and role='STUDENT') then
      raise exception 'Access denied' using errcode='42501'; end if;
    if not exists(select 1 from public.user_bank_access where user_id=target and question_bank_id=bank_id and status='ACTIVE')
       and not exists(
         select 1 from public.course_package_access a
         join public.question_banks b on b.specialty_id=a.specialty_id
         where a.user_id=target and b.id=bank_id and a.status='ACTIVE'
       ) then
      raise exception 'Access denied' using errcode='42501'; end if;
  elsif not private.can_open_bank(bank_id) then raise exception 'Access denied' using errcode='42501'; end if;
  select * into bank from public.question_banks where id=bank_id and status='active';
  if not found then raise exception 'Bank unavailable' using errcode='42501'; end if;
  select count(*)::integer into eligible from public.bank_questions b join private.question_solutions s on s.question_id=b.id
    where b.question_bank_id=bank_id and b.status='active' and jsonb_array_length(b.options) between 2 and 10
      and exists(select 1 from jsonb_array_elements(b.options) o where o->>'id'=s.correct_option_id);
  return jsonb_build_object('id',bank.id,'name',bank.name,'description',bank.description,'available',eligible,
    'examCount',least(eligible,30),
    'cases',coalesce((select jsonb_agg(jsonb_build_object('id',sec.id,'title',sec.title,'description',sec.description,
      'displayOrder',sec.display_order,'questionCount',(select count(*)::integer from public.bank_questions b
        join private.question_solutions s on s.question_id=b.id where b.section_id=sec.id and b.question_bank_id=bank_id
          and b.status='active' and jsonb_array_length(b.options) between 2 and 10
          and exists(select 1 from jsonb_array_elements(b.options) o where o->>'id'=s.correct_option_id)))
      order by sec.display_order,sec.id) from public.question_sections sec where sec.question_bank_id=bank_id),'[]'::jsonb),
    'attempts',coalesce((select jsonb_agg(jsonb_build_object('id',id,'status',status,'mode',mode,'startedAt',started_at,
      'submittedAt',submitted_at,'deadlineAt',deadline_at,'totalQuestions',total_questions,
      'score',case when status='COMPLETED' then score_percentage else null end) order by started_at desc,id)
      from public.question_attempts where student_id=target and question_bank_id=bank_id),'[]'::jsonb));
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
 -- A timed attempt that already expired must not prevent another exam from starting.
 -- Its saved choices are graded using the immutable server answer snapshot.
 if a.id is not null and a.deadline_at is not null and a.deadline_at <= clock_timestamp() then
   if a.mode='EXAM' then
     perform private.submit_exam(a.id);
   else
     update public.question_attempts
       set status='ABANDONED', submitted_at=clock_timestamp(), updated_at=clock_timestamp()
       where id=a.id;
   end if;
   a:=null;
 end if;
 if a.id is not null and a.mode='EXAM' then
  if a.setup_signature is distinct from config then raise exception 'Continue your unfinished attempt first' using errcode='23514'; end if;
  return a.id;
 end if;
 if a.id is not null then update public.question_attempts set status='ABANDONED',submitted_at=now() where id=a.id; end if;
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
CREATE OR REPLACE FUNCTION private.start_legacy_nonshared_learning_exam(config jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare bid text:=config->>'bankId'; kind text:=config->>'source'; learning text:=config->>'mode'; a public.question_attempts;
  e public.past_exams; selected jsonb; q record; size integer; minutes integer:=(config->>'timeLimitMinutes')::integer; count_limit integer:=(config->>'count')::integer;
begin
  perform private.lock_exam_access(bid);
  if kind is null or learning is null or count_limit is null or kind not in ('RANDOM','ALL','CASE','PAST') or learning not in ('PRACTICE','EXAM')
    or count_limit not between 1 and 30 or (minutes is not null and minutes not between 1 and 1440) then raise exception 'Invalid setup' using errcode='23514'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||bid,0));
  select * into a from public.question_attempts where student_id=auth.uid() and question_bank_id=bid and status='IN_PROGRESS' for update;
 -- A timed attempt that already expired must not prevent another exam from starting.
 -- Its saved choices are graded using the immutable server answer snapshot.
 if a.id is not null and a.deadline_at is not null and a.deadline_at <= clock_timestamp() then
   if a.mode='EXAM' then
     perform private.submit_exam(a.id);
   else
     update public.question_attempts
       set status='ABANDONED', submitted_at=clock_timestamp(), updated_at=clock_timestamp()
       where id=a.id;
   end if;
   a:=null;
 end if;
  if a.id is not null and a.mode='EXAM' then
    if (a.setup_signature is not null and a.setup_signature<>config) or (a.setup_signature is null and (kind<>'RANDOM' or learning<>'EXAM' or minutes is not null or count_limit<>30)) then raise exception 'Continue your unfinished attempt first' using errcode='23514'; end if;
    return a.id;
  end if;
  if a.id is not null then update public.question_attempts set status='ABANDONED',submitted_at=now() where id=a.id; end if;
  if kind='PAST' then
    select * into e from public.past_exams where id=(config->>'sourceId')::uuid and question_bank_id=bid and status='PUBLISHED' for share;
    if not found then raise exception 'Exam unavailable' using errcode='42501'; end if;
  elsif kind='CASE' and not exists(select 1 from public.question_sections where id=config->>'sourceId' and question_bank_id=bid) then
    raise exception 'Case unavailable' using errcode='42501';
  end if;
  select jsonb_agg(to_jsonb(pool) order by position) into selected from (
    select chosen.*,row_number() over(order by chosen.random_order,chosen.exam_order,chosen.case_order,chosen.question_order,chosen.id) as position from (
      select b.id,b.text,b.options,s.correct_option_id,b.section_id as section_id_snapshot,
        sec.title as case_title_snapshot,sec.description as case_description_snapshot,
        case when kind='RANDOM' then random() else 0 end as random_order,eq.position as exam_order,
        sec.display_order as case_order,b.display_order as question_order
      from public.bank_questions b join private.question_solutions s on s.question_id=b.id
      left join public.question_sections sec on sec.id=b.section_id and sec.question_bank_id=bid
      left join public.past_exam_questions eq on eq.question_id=b.id and eq.exam_id=e.id
      where b.question_bank_id=bid and b.status='active' and jsonb_array_length(b.options) between 2 and 10
        and exists(select 1 from jsonb_array_elements(b.options) o where o->>'id'=s.correct_option_id)
        and (case when kind='PAST' then eq.exam_id is not null else b.include_in_complete_bank end)
        and (kind<>'CASE' or b.section_id=config->>'sourceId')
      order by random_order,eq.position,sec.display_order,b.display_order,b.id
      limit case when kind='RANDOM' then count_limit else null end
    ) chosen
  ) pool;
  size:=coalesce(jsonb_array_length(selected),0);
  if size=0 then raise exception 'No eligible questions' using errcode='23514'; end if;
  if kind='PAST' and size<>(select count(*) from public.past_exam_questions where exam_id=e.id) then raise exception 'An exam question is unavailable; admin review required' using errcode='23514'; end if;
  insert into public.question_attempts(student_id,question_bank_id,total_questions,mode,bank_name_snapshot,past_exam_id,
    exam_title_snapshot,exam_year_snapshot,learning_mode,source_kind,setup_signature,deadline_at)
    select auth.uid(),id,size,'EXAM',name,e.id,coalesce(e.title,case kind when 'ALL' then 'Complete question bank' when 'CASE' then 'Clinical case practice' else 'Random question bank' end),
      e.exam_year,learning,kind,config,case when minutes is not null then now()+make_interval(mins=>minutes) end
    from public.question_banks where id=bid returning * into a;
  for q in select * from jsonb_to_recordset(selected) as r(id text,text text,options jsonb,correct_option_id text,
    section_id_snapshot text,case_title_snapshot text,case_description_snapshot text,position integer) loop
    insert into public.question_attempt_questions(attempt_id,question_id,display_order,text,options,section_id_snapshot,case_title_snapshot,case_description_snapshot)
      values(a.id,q.id,q.position,q.text,(select jsonb_agg(jsonb_build_object('id',o->>'id','text',o->>'text')) from jsonb_array_elements(q.options) o),q.section_id_snapshot,q.case_title_snapshot,q.case_description_snapshot);
    insert into private.exam_question_solutions values(a.id,q.id,q.correct_option_id);
  end loop;
  return a.id;
end $function$;
CREATE OR REPLACE FUNCTION private.start_nonshared_learning_exam(config jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare bid text:=config->>'bankId'; kind text:=config->>'source'; learning text:=config->>'mode'; a public.question_attempts;
 selected jsonb; q record; chapter public.bank_chapters; size integer; minutes integer:=(config->>'timeLimitMinutes')::integer;
 count_limit integer:=coalesce((config->>'count')::integer,30); prefer_wrong boolean;
begin
 if kind is null or kind not in ('RANDOM','CHAPTER') then return private.start_legacy_nonshared_learning_exam(config); end if;
 perform private.lock_exam_access(bid);
 if learning is null or learning not in ('EXAM','PRACTICE') or count_limit not between 1 and 30
  or (minutes is not null and minutes not between 1 and 1440) or (config ? 'prioritizeIncorrect' and jsonb_typeof(config->'prioritizeIncorrect')<>'boolean') then raise exception 'Invalid setup' using errcode='23514'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||bid,0));
 select * into a from public.question_attempts where student_id=auth.uid() and question_bank_id=bid and status='IN_PROGRESS' for update;
 -- A timed attempt that already expired must not prevent another exam from starting.
 -- Its saved choices are graded using the immutable server answer snapshot.
 if a.id is not null and a.deadline_at is not null and a.deadline_at <= clock_timestamp() then
   if a.mode='EXAM' then
     perform private.submit_exam(a.id);
   else
     update public.question_attempts
       set status='ABANDONED', submitted_at=clock_timestamp(), updated_at=clock_timestamp()
       where id=a.id;
   end if;
   a:=null;
 end if;
 if a.id is not null and a.mode='EXAM' then
  if a.setup_signature is distinct from config and not(a.setup_signature is null and kind='RANDOM' and learning='EXAM' and minutes is null and count_limit=30) then raise exception 'Continue your unfinished attempt first' using errcode='23514'; end if;
  return a.id;
 end if;
 if a.id is not null then update public.question_attempts set status='ABANDONED',submitted_at=now() where id=a.id; end if;
 if kind='CHAPTER' then
  select * into chapter from public.bank_chapters where id=(config->>'sourceId')::uuid and question_bank_id=bid and published for share;
  if not found then raise exception 'Chapter unavailable' using errcode='42501'; end if;
 end if;
 prefer_wrong:=coalesce((config->>'prioritizeIncorrect')::boolean,(select prioritize_incorrect from public.bank_generation_settings where question_bank_id=bid),false);
 with eligible as (
  select b.id,b.text,b.options,s.correct_option_id,b.section_id as section_id_snapshot,sec.title as case_title_snapshot,sec.description as case_description_snapshot,
   b.display_order,sec.display_order as case_order,
   coalesce((select min(c.id::text) from public.chapter_questions cq join public.bank_chapters c on c.id=cq.chapter_id where cq.question_id=b.id and c.published),'unassigned') as chapter_bucket,
   coalesce((select min(e.exam_year)::text from public.past_exam_questions eq join public.past_exams e on e.id=eq.exam_id where eq.question_id=b.id and e.question_bank_id=bid and e.status='PUBLISHED'),'unknown') as year_bucket,
   coalesce(b.difficulty,'unknown') as difficulty_bucket,
   prefer_wrong and exists(select 1 from public.question_attempt_answers ans join public.question_attempts atp on atp.id=ans.attempt_id
    where atp.student_id=auth.uid() and atp.status='COMPLETED' and ans.question_id=b.id and ans.is_correct=false) as missed
  from public.bank_questions b join private.question_solutions s on s.question_id=b.id
  left join public.question_sections sec on sec.id=b.section_id and sec.question_bank_id=bid
  where b.question_bank_id=bid and b.status='active' and b.include_in_complete_bank and jsonb_array_length(b.options) between 2 and 10
   and exists(select 1 from jsonb_array_elements(b.options) o where o->>'id'=s.correct_option_id)
   and (kind<>'CHAPTER' or exists(select 1 from public.chapter_questions cq where cq.chapter_id=chapter.id and cq.question_id=b.id))
 ), ranked as (
  select eligible.*,row_number() over(partition by chapter_bucket,year_bucket,difficulty_bucket order by missed desc,random()) as bucket_rank,random() as tie from eligible
 ), chosen as (
  select * from ranked order by case when kind='RANDOM' then bucket_rank end,case when kind='RANDOM' then tie end,case_order,display_order,id
   limit case when kind='RANDOM' then count_limit else null end
 ), ordered as (
  select chosen.*,row_number() over(order by case when kind='RANDOM' then bucket_rank end,case when kind='RANDOM' then tie end,case_order,display_order,id) as position from chosen
 ) select jsonb_agg(to_jsonb(ordered) order by position) into selected from ordered;
 size:=coalesce(jsonb_array_length(selected),0);
 if size=0 then raise exception 'No eligible questions' using errcode='23514'; end if;
 insert into public.question_attempts(student_id,question_bank_id,total_questions,mode,bank_name_snapshot,chapter_id,exam_title_snapshot,learning_mode,source_kind,setup_signature,deadline_at)
  select auth.uid(),id,size,'EXAM',name,chapter.id,case when kind='CHAPTER' then chapter.title else 'AI-Generated Exam' end,learning,kind,config,
   case when minutes is not null then now()+make_interval(mins=>minutes) end from public.question_banks where id=bid returning * into a;
 for q in select * from jsonb_to_recordset(selected) as r(id text,text text,options jsonb,correct_option_id text,section_id_snapshot text,case_title_snapshot text,case_description_snapshot text,position integer) loop
  insert into public.question_attempt_questions(attempt_id,question_id,display_order,text,options,section_id_snapshot,case_title_snapshot,case_description_snapshot)
   values(a.id,q.id,q.position,q.text,(select jsonb_agg(jsonb_build_object('id',o->>'id','text',o->>'text') order by n) from jsonb_array_elements(q.options) with ordinality t(o,n)),q.section_id_snapshot,q.case_title_snapshot,q.case_description_snapshot);
  insert into private.exam_question_solutions values(a.id,q.id,q.correct_option_id);
 end loop;
 return a.id;
end $function$;

-- Student can intentionally end a genuinely unfinished exam, retaining history and saved answers.
-- Expired exams are graded instead of silently abandoned.
create or replace function private.abandon_learning_attempt(target_attempt_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare a public.question_attempts; bid text;
begin
  if not private.is_active_role('STUDENT') or auth.uid() is null then
    raise exception 'Active student required' using errcode='42501';
  end if;
  select question_bank_id into bid from public.question_attempts
  where id=target_attempt_id and student_id=auth.uid();
  if not found then raise exception 'Owned attempt required' using errcode='42501'; end if;
  perform private.lock_exam_access(bid);
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||bid,0));
  select * into a from public.question_attempts where id=target_attempt_id and student_id=auth.uid() for update;
  if a.status<>'IN_PROGRESS' then return; end if;
  if a.deadline_at is not null and a.deadline_at<=clock_timestamp() and a.mode='EXAM' then
    perform private.submit_exam(a.id);
  else
    update public.question_attempts set status='ABANDONED',
      submitted_at=clock_timestamp(), updated_at=clock_timestamp()
      where id=a.id and status='IN_PROGRESS';
  end if;
end $$;
create or replace function public.abandon_learning_attempt(target_attempt_id uuid)
returns void language sql set search_path='' as $$
select private.abandon_learning_attempt(target_attempt_id);
$$;
revoke all on function public.abandon_learning_attempt(uuid) from public,anon;
grant execute on function public.abandon_learning_attempt(uuid) to authenticated;
