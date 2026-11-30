-- Preserve exam-only question isolation while showing true published mock-exam totals in Admin.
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
   'displayOrder',b.display_order,'imageUrl',b.image_url,'price',b.price,'mockExamQuestionCount',
   (select count(distinct pe.question_id) from public.past_exams ex
    join public.past_exam_questions pe on pe.exam_id=ex.id
    where ex.question_bank_id=b.id and ex.status='PUBLISHED'),
   'createdAt',b.created_at,'updatedAt',b.updated_at) order by b.display_order)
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