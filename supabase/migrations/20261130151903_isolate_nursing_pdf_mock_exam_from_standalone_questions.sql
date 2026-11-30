
-- Separate Nursing's 75-question PDF Mock Exam from its original 100 standalone questions.
-- Clinical case study and answer snapshots remain available inside the published mock exam.
set lock_timeout='5s';
set statement_timeout='120s';
create temporary table _ncase on commit drop as select id::text,title::text,description::text,display_order::int from jsonb_to_recordset('[{"id":"nursing-pdf-20261129-c04","title":"Nursing Mock Exam — COPD exacerbation","description":"Mr. J, 73 years old, is admitted to the intensive care unit (ICU) with a diagnosis of exacerbation of chronic bronchitis. He is restless, dyspneic with productive cough and he is a chronic smoker since 30 years and has a history of COPD.","display_order":24},{"id":"nursing-pdf-20261129-c05","title":"Nursing Mock Exam — Ischemic cerebrovascular accident","description":"A 50 year old female patient known to have uncontrolled Diabetes Mellitus, atherosclerosis, and hypertension, is presented to the Emergency Room complaining of hemiplegia, aphasia and confusion. Her son denied that she had headache or vomiting. She was diagnosed with Ischemic cerebrovascular accident (CVA).","display_order":25}]'::jsonb) as z(id text,title text,description text,display_order integer);
create temporary table _nquestion on commit drop as select position::int,old_id::text,id::text,section_id::text,display_order::int,text::text,options::jsonb,key::text from jsonb_to_recordset('[{"position":16,"old_id":"cff86c88-354b-40da-8cb3-d56f50f26719","id":"nursing-pdf-20261129-c04-q1","section_id":"nursing-pdf-20261129-c04","display_order":1,"text":"The main cause of dyspnea for this patient is:","options":[{"id":"a","text":"Excessive production of mucoide sputum"},{"id":"b","text":"Accumulation of fluid in pleura space"},{"id":"c","text":"Accumulation of fluid in alveolar spaces"},{"id":"d","text":"Increased pulmonary pressure"}],"key":"a"},{"position":17,"old_id":"8d941625-f80f-439d-9483-0099cf9f3100","id":"nursing-pdf-20261129-c04-q2","section_id":"nursing-pdf-20261129-c04","display_order":2,"text":"In order to facilitate maximum air exchange, the nurse should position Mr. J in:","options":[{"id":"a","text":"Supine position"},{"id":"b","text":"Orthopneic position"},{"id":"c","text":"Low-Fowler''s position"},{"id":"d","text":"Semi-Fowler''s position"}],"key":"b"},{"position":18,"old_id":"2953f1d2-6f12-484d-b652-56f2b60fb6fc","id":"nursing-pdf-20261129-c04-q3","section_id":"nursing-pdf-20261129-c04","display_order":3,"text":"Mr. J has the following arterial blood gas results: pH=7.31, PaO2=60 mmHg, PaCO2=50 mmHg, HCO3=26 mmol/L. The correct interpretation of this result is:","options":[{"id":"a","text":"Metabolic acidosis"},{"id":"b","text":"Metabolic alkalosis"},{"id":"c","text":"Respiratory acidosis"},{"id":"d","text":"Respiratory alkalosis"}],"key":"c"},{"position":19,"old_id":"b7c92cb2-b93f-4b15-9aa9-c7a935ce8f6a","id":"nursing-pdf-20261129-c04-q4","section_id":"nursing-pdf-20261129-c04","display_order":4,"text":"The physician orders administration of 50% oxygen by face mask to Mr. J. The nurse knows that this would most likely result in:","options":[{"id":"a","text":"Resolution of the problem"},{"id":"b","text":"A decrease in the PCO2"},{"id":"c","text":"Oxygen toxicity"},{"id":"d","text":"Hypoventilation"}],"key":"d"},{"position":20,"old_id":"0b445a1d-d180-4b4e-beca-ece60297135c","id":"nursing-pdf-20261129-c04-q5","section_id":"nursing-pdf-20261129-c04","display_order":5,"text":"The arterial blood gases of Mr. J deteriorated, and respiratory failure is about to happen. The clinical indicator the nurse should first assess is:","options":[{"id":"a","text":"Cyanosis"},{"id":"b","text":"Bradycardia"},{"id":"c","text":"Mental confusion"},{"id":"d","text":"Distended neck veins"}],"key":"c"},{"position":21,"old_id":"52197d45-66d1-469f-b261-f4ff08a0eca4","id":"nursing-pdf-20261129-c05-q1","section_id":"nursing-pdf-20261129-c05","display_order":1,"text":"The immediate nursing goal to be achieved for this patient is to maintain:","options":[{"id":"a","text":"Physical activity"},{"id":"b","text":"Normal skin integrity"},{"id":"c","text":"Patent airway"},{"id":"d","text":"Adequate Nutrition status"}],"key":"c"},{"position":22,"old_id":"e1695e51-dcec-44ff-9c02-da6d8ef523c6","id":"nursing-pdf-20261129-c05-q2","section_id":"nursing-pdf-20261129-c05","display_order":2,"text":"In the Emergency Room, the diagnostic test that should be performed first is:","options":[{"id":"a","text":"Positron Emission Tomography (PET scan)"},{"id":"b","text":"Computed Tomography Scan"},{"id":"c","text":"Trans Carotid Doppler"},{"id":"d","text":"Magnetic Resonance Imaging Page 3"}],"key":"b"},{"position":23,"old_id":"6ef09b01-7991-4509-ae10-09939645f978","id":"nursing-pdf-20261129-c05-q3","section_id":"nursing-pdf-20261129-c05","display_order":3,"text":"The risk factor contributing to this patient''s ischemic cerebrovascular accident is:","options":[{"id":"a","text":"Gender"},{"id":"b","text":"Age"},{"id":"c","text":"Diabetes Mellitus"},{"id":"d","text":"Chronic Obstructive Pulmonary Disease"}],"key":"c"},{"position":24,"old_id":"60410aca-5e1b-4e3d-a447-76c4be839112","id":"nursing-pdf-20261129-c05-q4","section_id":"nursing-pdf-20261129-c05","display_order":4,"text":"For thrombolytic therapy to be effective, it must be given within a specific time after the onset of symptoms. Which is:","options":[{"id":"a","text":"3 – 4 hours"},{"id":"b","text":"6 – 7 hours"},{"id":"c","text":"8 – 9 hours"},{"id":"d","text":"10 -14 hours"}],"key":"a"},{"position":25,"old_id":"0ab39ae2-9f96-41a0-9854-5f307ed228dd","id":"nursing-pdf-20261129-c05-q5","section_id":"nursing-pdf-20261129-c05","display_order":5,"text":"In aphasia, brain injury has most likely occurred in which brain lobe?","options":[{"id":"a","text":"Frontal"},{"id":"b","text":"Occipital"},{"id":"c","text":"Temporal"},{"id":"d","text":"Parietal"}],"key":"a"}]'::jsonb) as z(position integer,old_id text,id text,section_id text,display_order integer,text text,options jsonb,key text);
do $p$
begin
 if (select count(*) from public.question_attempts where past_exam_id='8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid)<>0 then raise exception 'Student attempts already exist';end if;
 if (select count(*) from public.bank_questions where question_bank_id='d7e37b48-8afc-4df0-ad5e-a1c08dc65eb4' and include_in_complete_bank)<>165 then raise exception 'Existing Nursing pool differs';end if;
 if (select count(*) from public.bank_questions where question_bank_id='d7e37b48-8afc-4df0-ad5e-a1c08dc65eb4' and id like 'nursing-pdf-20261129-%')<>65 then raise exception 'Existing PDF import differs';end if;
 if (select count(*) from public.past_exam_questions where exam_id='8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid)<>75 then raise exception 'Mock exam length differs';end if;
 if (select count(*) from private.past_exam_snapshots where exam_id='8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid)<>75 then raise exception 'Mock snapshot count differs';end if;
 if (select count(*) from _nquestion)<>10 or (select count(*) from _ncase)<>2 then raise exception 'Missing clone sources';end if;
 if exists(select 1 from public.bank_questions b join _nquestion c on c.id=b.id) or exists(select 1 from public.question_sections s join _ncase c on c.id=s.id) then raise exception 'Clone ID collision';end if;
 if exists(select 1 from _nquestion c left join public.past_exam_questions p on p.exam_id='8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid and p.position=c.position
 left join private.past_exam_snapshots snap on snap.exam_id=p.exam_id and snap.question_id=p.question_id
 left join public.bank_questions q on q.id=c.old_id left join private.question_solutions sol on sol.question_id=q.id
 where p.question_id is distinct from c.old_id or snap.question_id is null or q.question_bank_id is distinct from 'd7e37b48-8afc-4df0-ad5e-a1c08dc65eb4' or q.include_in_complete_bank is distinct from true or sol.correct_option_id is distinct from c.key)
 then raise exception 'Existing question mapping differs';end if;
 if (select count(*) from public.bank_questions where question_bank_id='92a5084b-b67a-c656-da29-360d7781dc0b')<>120 then raise exception 'Dentistry unexpectedly changed';end if;
end $p$;
insert into public.question_sections(id,question_bank_id,title,description,display_order) select id,'d7e37b48-8afc-4df0-ad5e-a1c08dc65eb4',title,description,display_order from _ncase;
insert into public.bank_questions(id,question_bank_id,text,status,options,section_id,display_order,include_in_complete_bank) select id,'d7e37b48-8afc-4df0-ad5e-a1c08dc65eb4',text,'active',options,section_id,display_order,false from _nquestion;
insert into private.question_solutions(question_id,correct_option_id) select id,key from _nquestion;
insert into private.question_answer_reviews(question_id,answer_status,correct_option_id,source_evidence,explanation,approval_status,explanation_origin)
select id,'MISSING_IN_SOURCE',key,'PDF Nursing Mock Exam 2026-11-29. No official answer key. Exam-only PDF version of existing question '||old_id||'. Answer provisionally copied from the existing question. Clinical review required.',
 'Provisional answer copied from pre-existing Nursing question; not certified by the PDF.','PENDING','UNKNOWN' from _nquestion;
-- The capture_past_snapshot trigger automatically records case and answer data
-- for each newly inserted past_exam_questions row. Retain these snapshots.
insert into public.past_exam_questions(exam_id,question_id,position,source_number)
select '8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid,id,position+75,concat(case when position<=20 then '4.' else '5.' end,((position-1)%5)+1) from _nquestion;
-- Removing only the old exam references cascades their 10 historical snapshots;
-- the original 100 bank questions and answers remain untouched.
delete from public.past_exam_questions p using _nquestion n where p.exam_id='8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid and p.position=n.position and p.question_id=n.old_id;
update public.past_exam_questions p set position=n.position from _nquestion n where p.exam_id='8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid and p.question_id=n.id and p.position=n.position+75;
update public.bank_questions set include_in_complete_bank=false,updated_at=statement_timestamp() where question_bank_id='d7e37b48-8afc-4df0-ad5e-a1c08dc65eb4' and id like 'nursing-pdf-20261129-%' and include_in_complete_bank;
update public.past_exams set updated_at=statement_timestamp(), provenance=provenance||E'\n2026-11-30: Separated all 75 PDF mock questions from Nursing standalone Question Bank. Ten reused questions were duplicated as PDF-specific exam records and relinked with their automatically captured exam snapshots. All 100 original Nursing question bank entries and their answer keys retained. Mock-only records marked include_in_complete_bank=false; unrelated specialties unaffected.'
where id='8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid;
CREATE OR REPLACE FUNCTION private.admin_bank_data()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not private.is_active_role('ADMIN') then raise exception 'Administrator access required' using errcode='42501'; end if;
 return jsonb_build_object(
  'banks',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'description',b.description,'status',b.status,
   'displayOrder',b.display_order,'imageUrl',b.image_url,'price',b.price,'createdAt',b.created_at,'updatedAt',b.updated_at) order by b.display_order)
   from public.question_banks b where b.material_kind='EXAM_TRACK'),'[]'::jsonb),
  'sections',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'bankId',s.question_bank_id,'title',s.title,
   'description',s.description,'displayOrder',s.display_order,'createdAt',s.created_at,'updatedAt',s.updated_at)
   order by s.question_bank_id,s.display_order) from public.question_sections s
   join public.question_banks b on b.id=s.question_bank_id where b.material_kind='EXAM_TRACK'
   and (not exists(select 1 from public.bank_questions q where q.section_id=s.id) or exists(select 1 from public.bank_questions q where q.section_id=s.id and q.include_in_complete_bank))),'[]'::jsonb),
  'questions',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'bankId',q.question_bank_id,'sectionId',q.section_id,
   'displayOrder',q.display_order,'text',q.text,'status',q.status,'type','QCU','createdAt',q.created_at,'updatedAt',q.updated_at,
   'answers',(select jsonb_agg(o||jsonb_build_object('isCorrect',o->>'id'=s.correct_option_id)) from jsonb_array_elements(q.options) o))
   order by q.question_bank_id,coalesce(sec.display_order,2147483647),coalesce(q.display_order,2147483647),q.created_at)
   from public.bank_questions q join private.question_solutions s on s.question_id=q.id
   join public.question_banks b on b.id=q.question_bank_id
   left join public.question_sections sec on sec.id=q.section_id and sec.question_bank_id=q.question_bank_id
   where b.material_kind='EXAM_TRACK' and q.include_in_complete_bank),'[]'::jsonb));
end $function$;
CREATE OR REPLACE FUNCTION private.archive_exam_bank_data(bank_id text, subject_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; eligible integer; target uuid:=coalesce(subject_id,auth.uid());
begin
  result:=private.original_exam_bank_data(bank_id,subject_id);
  select count(*) into eligible from public.bank_questions b join private.question_solutions s on s.question_id=b.id where b.question_bank_id=bank_id
    and b.status='active' and b.include_in_complete_bank and jsonb_array_length(b.options) between 2 and 10 and exists(select 1 from jsonb_array_elements(b.options) o where o->>'id'=s.correct_option_id);
  return result || jsonb_build_object('available',eligible,'examCount',least(eligible,30),
    'cases',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'description',c.description,'displayOrder',c.display_order,
      'questionCount',(select count(*) from public.bank_questions b join private.question_solutions s on s.question_id=b.id
        where b.section_id=c.id and b.question_bank_id=bank_id and b.status='active' and b.include_in_complete_bank
        and jsonb_array_length(b.options) between 2 and 10 and exists(select 1 from jsonb_array_elements(b.options) o where o->>'id'=s.correct_option_id)))
        order by c.display_order,c.id) from public.question_sections c where c.question_bank_id=bank_id and exists(select 1 from public.bank_questions q where q.section_id=c.id and q.include_in_complete_bank and q.status='active')),'[]'),
    'pastExams',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,'year',e.exam_year,'session',e.session,
      'timeLimitMinutes',e.time_limit_minutes,'questionCount',(select count(*) from public.past_exam_questions where exam_id=e.id),
      'completed',(select count(*) from public.question_attempts where student_id=target and past_exam_id=e.id and status='COMPLETED'),
      'bestScore',(select max(score_percentage) from public.question_attempts where student_id=target and past_exam_id=e.id and status='COMPLETED')) order by e.exam_year desc,e.session,e.title)
      from public.past_exams e where e.question_bank_id=bank_id and e.status='PUBLISHED'),'[]'));
end $function$;
do $v$
declare tot bigint;pool bigint;mock bigint;n bigint;overlap bigint;
begin
 select count(*),count(*) filter(where include_in_complete_bank),count(*) filter(where not include_in_complete_bank) into tot,pool,mock from public.bank_questions where question_bank_id='d7e37b48-8afc-4df0-ad5e-a1c08dc65eb4';
 if tot<>175 or pool<>100 or mock<>75 then raise exception 'Wrong pool/mock split %/%/%',tot,pool,mock;end if;
 select count(*),count(*) filter(where b.include_in_complete_bank) into n,overlap from public.past_exam_questions p join public.bank_questions b on b.id=p.question_id where p.exam_id='8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid;
 if n<>75 or overlap<>0 then raise exception 'Exam not isolated %/%',n,overlap;end if;
 if (select count(*) from private.past_exam_snapshots where exam_id='8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid)<>75 then raise exception 'Wrong snapshot count';end if;
 if (select count(*) from private.question_solutions s join public.bank_questions b on b.id=s.question_id where b.question_bank_id='d7e37b48-8afc-4df0-ad5e-a1c08dc65eb4')<>175 then raise exception 'Missing answer keys';end if;
 if exists(select 1 from public.past_exam_questions p join public.bank_questions b on b.id=p.question_id where p.exam_id='8fa16c30-fbf5-43ff-85d1-ac507c6cdf70'::uuid and b.question_bank_id<>'d7e37b48-8afc-4df0-ad5e-a1c08dc65eb4') then raise exception 'Cross-specialty link';end if;
 if (select count(*) from public.bank_questions where question_bank_id='92a5084b-b67a-c656-da29-360d7781dc0b')<>120 then raise exception 'Dentistry was modified';end if;
end $v$;