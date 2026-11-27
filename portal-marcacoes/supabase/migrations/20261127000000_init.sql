-- =====================================================================
-- Portal de Marcações — esquema inicial
-- Datas de calendário (date/time) estão no fuso de Lisboa; instantes em timestamptz (UTC).
-- Nunca se apagam marcações: mudam apenas de estado.
-- =====================================================================

create schema if not exists private;

create type public.module as enum ('massage', 'medical');
create type public.booking_status as enum ('confirmed', 'cancelled', 'done', 'no_show');
create type public.admin_role as enum ('massage_admin', 'medical_admin', 'super_admin');

-- ---------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------

-- Configuração global (uma única linha). Sobrepõe-se aos valores das variáveis de ambiente.
create table public.app_settings (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into public.app_settings (id, data) values (1, '{}'::jsonb);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (email = lower(email)),
  full_name text check (char_length(full_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Perfis de administração atribuídos por email (podem existir antes do primeiro login).
create table public.admin_roles (
  email text not null check (email = lower(email)),
  role public.admin_role not null,
  created_at timestamptz not null default now(),
  created_by text,
  primary key (email, role)
);

-- Dias de tolerância e encerramentos extra (os feriados nacionais são calculados na aplicação).
create table public.closures (
  date date primary key,
  name text not null check (char_length(name) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.session_days (
  id uuid primary key default gen_random_uuid(),
  module public.module not null,
  date date not null,
  start_time time not null,
  end_time time not null,
  slot_minutes integer not null check (slot_minutes between 5 and 240),
  capacity integer not null check (capacity between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  check (end_time > start_time)
);
-- Só pode existir uma data ativa por módulo (as removidas ficam para histórico).
create unique index session_days_module_date_active on public.session_days (module, date) where removed_at is null;

create table public.blocked_slots (
  day_id uuid not null references public.session_days (id) on delete cascade,
  start_time time not null,
  reason text,
  created_at timestamptz not null default now(),
  primary key (day_id, start_time)
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  module public.module not null,
  day_id uuid not null references public.session_days (id),
  user_id uuid references auth.users (id) on delete set null,
  email text not null,
  full_name text not null,
  slot_date date not null,
  slot_time time not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.booking_status not null default 'confirmed',
  override_reason text,
  created_at timestamptz not null default now(),
  created_by text,
  cancelled_at timestamptz,
  cancelled_by text,
  cancel_reason text,
  status_changed_at timestamptz,
  reminder_sent_at timestamptz,
  anonymized_at timestamptz
);
create index bookings_day_slot on public.bookings (day_id, slot_time) where status <> 'cancelled';
create index bookings_email_module on public.bookings (email, module, status);
create index bookings_user on public.bookings (user_id);
create index bookings_starts_at on public.bookings (starts_at);
-- A mesma pessoa não pode ocupar duas vezes a mesma vaga.
create unique index bookings_unique_person_slot on public.bookings (email, day_id, slot_time) where status <> 'cancelled';

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_email text,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_at on public.audit_log (created_at desc);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (key, window_start)
);

-- ---------------------------------------------------------------------
-- Funções auxiliares (schema privado, não exposto pela API)
-- ---------------------------------------------------------------------

-- Verdadeiro se o utilizador autenticado tem o perfil indicado (o super-admin tem todos).
create or replace function private.has_role(p_role public.admin_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_roles ar
    join public.profiles p on p.email = ar.email
    where p.id = (select auth.uid())
      and (ar.role = p_role or ar.role = 'super_admin')
  );
$$;

create or replace function private.is_any_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_roles ar
    join public.profiles p on p.email = ar.email
    where p.id = (select auth.uid())
  );
$$;

create or replace function private.month_index(d date)
returns integer
language sql
immutable
as $$ select (extract(year from d)::int * 12 + extract(month from d)::int); $$;

-- Cria o perfil no primeiro login e recusa domínios não autorizados (defesa em profundidade:
-- a aplicação já valida antes de enviar o código).
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_domains jsonb;
  v_domain text;
begin
  select data -> 'allowedDomains' into v_domains from public.app_settings where id = 1;
  v_domain := lower(split_part(new.email, '@', 2));
  if v_domains is not null and jsonb_typeof(v_domains) = 'array' and jsonb_array_length(v_domains) > 0 then
    if not exists (
      select 1 from jsonb_array_elements_text(v_domains) d where lower(ltrim(d, '@')) = v_domain
    ) then
      raise exception using errcode = 'P0001', message = 'DOMAIN_NOT_ALLOWED';
    end if;
  end if;
  insert into public.profiles (id, email) values (new.id, lower(new.email))
  on conflict (id) do nothing;
  -- Liga marcações criadas manualmente pelo admin antes do primeiro login.
  update public.bookings set user_id = new.id where email = lower(new.email) and user_id is null;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- Operações atómicas (executadas apenas pelo servidor com service_role)
-- ---------------------------------------------------------------------

-- Cria uma marcação garantindo capacidade e rotação mensal dentro da mesma transação.
-- Os prazos (dias úteis, janela de meses) são validados antes, no servidor, pela
-- biblioteca de regras partilhada.
-- Erros: DAY_NOT_FOUND, SLOT_INVALID, SLOT_BLOCKED, ALREADY_BOOKED, ROTATION, LIMIT, FULL
create or replace function public.book_slot(
  p_user_id uuid,
  p_email text,
  p_full_name text,
  p_day_id uuid,
  p_slot_time time,
  p_actor_email text,
  p_override_reason text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_day public.session_days%rowtype;
  v_email text := lower(trim(p_email));
  v_settings jsonb;
  v_rotation boolean;
  v_max int;
  v_taken int;
  v_minutes int;
  v_id uuid;
begin
  if v_email = '' or coalesce(trim(p_full_name), '') = '' then
    raise exception using errcode = 'P0001', message = 'INVALID_INPUT';
  end if;

  -- 1) Bloqueio por pessoa: serializa as marcações do mesmo colaborador (regra de rotação).
  perform pg_advisory_xact_lock(hashtextextended('booking-person:' || v_email, 0));

  -- 2) Bloqueio do dia: serializa as marcações concorrentes para as vagas deste dia.
  select * into v_day from public.session_days where id = p_day_id and removed_at is null for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'DAY_NOT_FOUND';
  end if;

  v_minutes := extract(epoch from (p_slot_time - v_day.start_time))::int / 60;
  if p_slot_time < v_day.start_time
     or p_slot_time + make_interval(mins => v_day.slot_minutes) > v_day.end_time
     or v_minutes % v_day.slot_minutes <> 0 then
    raise exception using errcode = 'P0001', message = 'SLOT_INVALID';
  end if;

  if exists (select 1 from public.blocked_slots where day_id = p_day_id and start_time = p_slot_time) then
    raise exception using errcode = 'P0001', message = 'SLOT_BLOCKED';
  end if;

  if exists (
    select 1 from public.bookings
    where email = v_email and day_id = p_day_id and slot_time = p_slot_time and status <> 'cancelled'
  ) then
    raise exception using errcode = 'P0001', message = 'ALREADY_BOOKED';
  end if;

  select data into v_settings from public.app_settings where id = 1;

  if v_day.module = 'massage' and p_override_reason is null then
    v_rotation := coalesce((v_settings -> 'massage' ->> 'rotationEnabled')::boolean, true);
    if v_rotation and exists (
      select 1 from public.bookings b
      where b.email = v_email
        and b.module = 'massage'
        and b.status in ('confirmed', 'done', 'no_show')
        and abs(private.month_index(b.slot_date) - private.month_index(v_day.date)) <= 1
    ) then
      raise exception using errcode = 'P0001', message = 'ROTATION';
    end if;
  end if;

  if v_day.module = 'medical' and p_override_reason is null then
    v_max := nullif(v_settings -> 'medical' ->> 'maxFutureBookings', '')::int;
    if v_max is not null and (
      select count(*) from public.bookings
      where email = v_email and module = 'medical' and status = 'confirmed' and starts_at > now()
    ) >= v_max then
      raise exception using errcode = 'P0001', message = 'LIMIT';
    end if;
  end if;

  select count(*) into v_taken from public.bookings
  where day_id = p_day_id and slot_time = p_slot_time and status <> 'cancelled';
  if v_taken >= v_day.capacity then
    raise exception using errcode = 'P0001', message = 'FULL';
  end if;

  insert into public.bookings (
    module, day_id, user_id, email, full_name, slot_date, slot_time, starts_at, ends_at,
    override_reason, created_by
  ) values (
    v_day.module, v_day.id, p_user_id, v_email, trim(p_full_name), v_day.date, p_slot_time,
    (v_day.date + p_slot_time) at time zone 'Europe/Lisbon',
    (v_day.date + p_slot_time + make_interval(mins => v_day.slot_minutes)) at time zone 'Europe/Lisbon',
    p_override_reason, lower(p_actor_email)
  )
  returning id into v_id;

  insert into public.audit_log (actor_email, action, entity, entity_id, details)
  values (
    lower(p_actor_email),
    case when p_override_reason is null then 'booking.create' else 'booking.override' end,
    'booking', v_id::text,
    jsonb_build_object('module', v_day.module, 'date', v_day.date, 'time', p_slot_time,
                       'email', v_email, 'override_reason', p_override_reason)
  );
  return v_id;
end;
$$;

-- Cancela uma marcação confirmada (os prazos para colaboradores são validados no servidor).
create or replace function public.cancel_booking(p_booking_id uuid, p_actor_email text, p_reason text default null)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_found boolean;
begin
  update public.bookings
  set status = 'cancelled', cancelled_at = now(), cancelled_by = lower(p_actor_email),
      cancel_reason = p_reason, status_changed_at = now()
  where id = p_booking_id and status = 'confirmed';
  v_found := found;
  if v_found then
    insert into public.audit_log (actor_email, action, entity, entity_id, details)
    values (lower(p_actor_email), 'booking.cancel', 'booking', p_booking_id::text,
            jsonb_build_object('reason', p_reason));
  end if;
  return v_found;
end;
$$;

-- Ocupação das vagas sem dados pessoais (para o calendário do colaborador).
create or replace function public.slot_occupancy(p_module public.module, p_from date, p_to date)
returns table (day_id uuid, slot_time time, taken integer)
language sql
stable
security definer
set search_path = ''
as $$
  select b.day_id, b.slot_time, count(*)::int
  from public.bookings b
  join public.session_days d on d.id = b.day_id and d.removed_at is null
  where b.module = p_module and b.slot_date between p_from and p_to and b.status <> 'cancelled'
    and (select auth.uid()) is not null
  group by b.day_id, b.slot_time;
$$;

-- Limite de pedidos por janela fixa. Devolve true se o pedido é permitido.
create or replace function public.hit_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count int;
begin
  insert into public.rate_limits (key, window_start, count) values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = public.rate_limits.count + 1
  returning count into v_count;
  delete from public.rate_limits where window_start < now() - interval '1 day';
  return v_count <= p_max;
end;
$$;

-- Anonimiza dados pessoais de marcações com mais de N meses (RGPD).
create or replace function public.anonymize_old_bookings(p_months integer)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count int;
begin
  update public.bookings
  set email = 'anonimizado-' || id::text, full_name = 'Anonimizado', user_id = null, anonymized_at = now()
  where anonymized_at is null and starts_at < now() - make_interval(months => p_months);
  get diagnostics v_count = row_count;

  update public.audit_log
  set details = details - 'email' - 'full_name'
  where created_at < now() - make_interval(months => p_months) and (details ? 'email' or details ? 'full_name');

  if v_count > 0 then
    insert into public.audit_log (actor_email, action, entity, details)
    values ('sistema', 'retention.anonymize', 'booking', jsonb_build_object('count', v_count, 'months', p_months));
  end if;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- Privilégios: o browser só lê; todas as escritas passam pelo servidor (service_role)
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant usage on schema private to authenticated;
grant execute on function private.has_role(public.admin_role) to authenticated;
grant execute on function private.is_any_admin() to authenticated;

grant select on public.app_settings, public.closures, public.session_days, public.blocked_slots to authenticated;
grant select on public.profiles, public.bookings, public.admin_roles, public.audit_log to authenticated;
grant update (full_name, updated_at) on public.profiles to authenticated;
grant execute on function public.slot_occupancy(public.module, date, date) to authenticated;

grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
grant usage on schema private to service_role;
grant execute on all functions in schema private to service_role;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.closures enable row level security;
alter table public.session_days enable row level security;
alter table public.blocked_slots enable row level security;
alter table public.bookings enable row level security;
alter table public.audit_log enable row level security;
alter table public.rate_limits enable row level security;

create policy "Configuração visível para autenticados" on public.app_settings
  for select to authenticated using (true);
create policy "Encerramentos visíveis para autenticados" on public.closures
  for select to authenticated using (true);
create policy "Datas visíveis para autenticados" on public.session_days
  for select to authenticated using (true);
create policy "Vagas bloqueadas visíveis para autenticados" on public.blocked_slots
  for select to authenticated using (true);

create policy "Cada um vê o seu perfil; admins veem todos" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_any_admin()));
create policy "Cada um edita o seu perfil" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Cada um vê os seus perfis de admin; super-admin vê todos" on public.admin_roles
  for select to authenticated
  using (
    email = (select p.email from public.profiles p where p.id = (select auth.uid()))
    or (select private.has_role('super_admin'))
  );

-- Marcações: o próprio; o admin do módulo; o super-admin (incluído em has_role).
-- As consultas médicas nunca são visíveis para o admin de massagens.
create policy "Marcações visíveis ao próprio e ao admin do módulo" on public.bookings
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (module = 'massage' and (select private.has_role('massage_admin')))
    or (module = 'medical' and (select private.has_role('medical_admin')))
  );

create policy "Auditoria só para super-admin" on public.audit_log
  for select to authenticated
  using ((select private.has_role('super_admin')));
-- rate_limits: sem políticas → inacessível a anon/authenticated.
