-- =====================================================================
-- Dados de exemplo para desenvolvimento local (NÃO correr em produção).
-- Cria colaboradores fictícios, datas de massagens e consultas e algumas marcações.
-- As datas são relativas a hoje para o portal ter sempre conteúdo para testar.
-- =====================================================================

update public.app_settings set data = jsonb_build_object(
  'allowedDomains', jsonb_build_array('atlascopco.com', 'external.atlascopco.com')
) where id = 1;

insert into public.admin_roles (email, role, created_by) values
  ('diogo.pereira@external.atlascopco.com', 'super_admin', 'seed'),
  ('massagens.demo@atlascopco.com', 'massage_admin', 'seed'),
  ('medico.demo@atlascopco.com', 'medical_admin', 'seed')
on conflict do nothing;

-- Colaboradores fictícios (o trigger cria os perfis).
insert into auth.users (id, email, aud, role, email_confirmed_at, created_at, updated_at, instance_id, raw_app_meta_data, raw_user_meta_data)
select gen_random_uuid(), e, 'authenticated', 'authenticated', now(), now(), now(),
       '00000000-0000-0000-0000-000000000000', '{"provider":"email","providers":["email"]}', '{}'
from unnest(array[
  'ana.silva@atlascopco.com', 'bruno.costa@atlascopco.com', 'carla.santos@external.atlascopco.com',
  'duarte.ferreira@atlascopco.com', 'eva.martins@external.atlascopco.com'
]) as e
where not exists (select 1 from auth.users u where u.email = e);

update public.profiles p set full_name = n.name
from (values
  ('ana.silva@atlascopco.com', 'Ana Silva'),
  ('bruno.costa@atlascopco.com', 'Bruno Costa'),
  ('carla.santos@external.atlascopco.com', 'Carla Santos'),
  ('duarte.ferreira@atlascopco.com', 'Duarte Ferreira'),
  ('eva.martins@external.atlascopco.com', 'Eva Martins')
) as n(email, name)
where p.email = n.email;

-- Massagens: todas as terças e quintas das próximas 12 semanas (09:00–12:30, 30 min, 1 pessoa).
insert into public.session_days (module, date, start_time, end_time, slot_minutes, capacity)
select 'massage', d::date, '09:00', '12:30', 30, 1
from generate_series(current_date + 1, current_date + 84, interval '1 day') d
where extract(isodow from d) in (2, 4)
on conflict do nothing;

-- Consultas: todas as quartas das próximas 12 semanas (09:00–13:00, 30 min, 1 pessoa).
insert into public.session_days (module, date, start_time, end_time, slot_minutes, capacity)
select 'medical', d::date, '09:00', '13:00', 30, 1
from generate_series(current_date + 1, current_date + 84, interval '1 day') d
where extract(isodow from d) = 3
on conflict do nothing;

-- Algumas marcações (através da função atómica, que aplica capacidade e rotação).
do $$
declare
  v_day uuid;
  v_user record;
  v_i int := 0;
begin
  for v_user in
    select p.id, p.email, p.full_name from public.profiles p where p.full_name is not null order by p.email limit 3
  loop
    select id into v_day from public.session_days
      where module = 'massage' and removed_at is null and date > current_date + 20 order by date limit 1;
    perform public.book_slot(v_user.id, v_user.email, v_user.full_name, v_day,
                             ('09:00'::time + make_interval(mins => 30 * v_i)), 'seed');
    select id into v_day from public.session_days
      where module = 'medical' and removed_at is null and date > current_date + 7 order by date limit 1;
    perform public.book_slot(v_user.id, v_user.email, v_user.full_name, v_day,
                             ('10:00'::time + make_interval(mins => 30 * v_i)), 'seed');
    v_i := v_i + 1;
  end loop;
end $$;

insert into public.closures (date, name) values
  (make_date(extract(year from current_date)::int + 1, 2, 16), 'Tolerância de Carnaval (exemplo)')
on conflict do nothing;
