-- =====================================================================
-- LUMINA CRAFT — Project Showcase Migration (Safe & Non-Destructive)
-- Run manually in Supabase SQL Editor AFTER inspecting your live schema.
-- Compatible with existing supabase/project_showcase.sql tables.
-- =====================================================================

create extension if not exists "pgcrypto";

-- 1) Extend public.registrations with Lumina Craft fields
alter table public.registrations
  add column if not exists participation_type text not null default 'Individual'
    check (participation_type in ('Individual', 'Team')),
  add column if not exists team_members text default '',
  add column if not exists tech_stack text default '',
  add column if not exists project_link text default '',
  add column if not exists pass_id text,
  add column if not exists qr_token uuid not null default gen_random_uuid(),
  add column if not exists checked_in boolean not null default false,
  add column if not exists checked_in_at timestamptz,
  add column if not exists checked_in_by uuid;

-- Normalize unique constraints so a student cannot claim BOTH Day 1 and Day 2 slots
create unique index if not exists registrations_pass_id_unique
  on public.registrations (pass_id)
  where pass_id is not null;

create unique index if not exists registrations_qr_token_unique
  on public.registrations (qr_token);

create unique index if not exists registrations_showcase_reg_unique_global
  on public.registrations (upper(trim(reg_no)))
  where event_id in ('project_showcase_community_2025', 'project_showcase_community_2025_day2');

-- Sequence for human-friendly Pass IDs (LUM-2027-0001, ...)
create sequence if not exists public.lumina_pass_seq start 1;

-- 2) Event settings (open / close registration + editable pass metadata)
create table if not exists public.event_settings (
  id text primary key,
  registration_open boolean not null default true,
  event_title text not null default 'Project Showcase',
  event_date text not null default 'TBA · 2027',
  event_time text not null default '05:00 PM – 07:00 PM IST',
  venue text not null default 'Main Auditorium / Hall',
  updated_at timestamptz default now()
);

insert into public.event_settings (id, registration_open)
values ('lumina_craft_showcase', true)
on conflict (id) do nothing;

-- 3) Organisers allowlist (add your Supabase Auth user UUIDs here!)
create table if not exists public.organisers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz default now()
);

-- 4) Hardened atomic slot + Pass ID + open/close trigger
create or replace function public.assign_random_slot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_slot record;
  target_event_id text;
  is_open boolean;
begin
  -- Enforce open/close toggle server-side
  select registration_open into is_open
  from public.event_settings
  where id = 'lumina_craft_showcase';

  if coalesce(is_open, true) = false then
    raise exception 'Project Showcase registrations are currently closed'
      using errcode = 'P0002';
  end if;

  -- Normalize identifiers server-side
  new.reg_no := upper(trim(new.reg_no));
  new.email := lower(trim(new.email));
  if new.qr_token is null then
    new.qr_token := gen_random_uuid();
  end if;
  if new.pass_id is null then
    new.pass_id := 'LUM-2027-' || lpad(nextval('public.lumina_pass_seq')::text, 4, '0');
  end if;

  if new.slot is not null then
    return new;
  end if;

  -- Atomically claim Day 1 slot (prevents race conditions across simultaneous submits)
  target_event_id := 'project_showcase_community_2025';
  select id, slot_label, event_id
  into selected_slot
  from public.event_slots
  where event_id = target_event_id
    and assigned_registration is null
  order by random()
  limit 1
  for update skip locked;

  -- Fallback to Day 2 overflow if Day 1 (20/20) is full
  if selected_slot is null then
    target_event_id := 'project_showcase_community_2025_day2';
    select id, slot_label, event_id
    into selected_slot
    from public.event_slots
    where event_id = target_event_id
      and assigned_registration is null
    order by random()
    limit 1
    for update skip locked;
  end if;

  if selected_slot is null then
    raise exception 'No slots remaining for Project Showcase (both days full)'
      using errcode = 'P0001';
  end if;

  new.event_id := selected_slot.event_id;
  new.slot := selected_slot.slot_label;
  return new;
end;
$$;

drop trigger if exists registrations_assign_slot on public.registrations;
create trigger registrations_assign_slot
before insert on public.registrations
for each row
execute function public.assign_random_slot();

-- 5) Safe public aggregate stats RPC (ZERO email / reg_no PII exposed!)
create or replace function public.get_showcase_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total int;
  v_day1 int;
  v_day2 int;
  v_clans jsonb;
  v_settings record;
begin
  select count(*) filter (where event_id in ('project_showcase_community_2025', 'project_showcase_community_2025_day2')),
         count(*) filter (where event_id = 'project_showcase_community_2025'),
         count(*) filter (where event_id = 'project_showcase_community_2025_day2')
  into v_total, v_day1, v_day2
  from public.registrations;

  select coalesce(jsonb_object_agg(clan, cnt), '{}'::jsonb)
  into v_clans
  from (
    select clan, count(*)::int as cnt
    from public.registrations
    where event_id in ('project_showcase_community_2025', 'project_showcase_community_2025_day2')
    group by clan
  ) s;

  select registration_open, event_date, event_time, venue
  into v_settings
  from public.event_settings
  where id = 'lumina_craft_showcase';

  return jsonb_build_object(
    'total', coalesce(v_total, 0),
    'day1', coalesce(v_day1, 0),
    'day2', coalesce(v_day2, 0),
    'clans', v_clans,
    'registration_open', coalesce(v_settings.registration_open, true),
    'event_date', coalesce(v_settings.event_date, 'TBA · 2027'),
    'event_time', coalesce(v_settings.event_time, '05:00 PM – 07:00 PM IST'),
    'venue', coalesce(v_settings.venue, 'Main Auditorium / Hall')
  );
end;
$$;

grant execute on function public.get_showcase_stats() to anon, authenticated;

-- 6) Verified pass retrieval RPC (requires BOTH matching reg_no & email)
create or replace function public.lookup_showcase_pass(p_reg_no text, p_email text)
returns table (
  id uuid,
  event_id text,
  slot text,
  pass_id text,
  qr_token uuid,
  name text,
  reg_no text,
  department text,
  year text,
  section text,
  clan text,
  project_title text,
  category text,
  participation_type text,
  team_members text,
  tech_stack text,
  project_link text,
  checked_in boolean,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    r.id, r.event_id, r.slot, r.pass_id, r.qr_token,
    r.name, r.reg_no, r.department, r.year, r.section,
    r.clan, r.project_title, r.category, r.participation_type,
    r.team_members, r.tech_stack, r.project_link, r.checked_in, r.created_at
  from public.registrations r
  where r.event_id in ('project_showcase_community_2025', 'project_showcase_community_2025_day2')
    and upper(trim(r.reg_no)) = upper(trim(p_reg_no))
    and lower(trim(r.email)) = lower(trim(p_email))
  limit 1;
$$;

grant execute on function public.lookup_showcase_pass(text, text) to anon, authenticated;

-- 7) Server-side QR check-in RPC (organisers only + prevents duplicate check-ins)
create or replace function public.verify_and_checkin_pass(p_qr_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
begin
  if auth.uid() is null or not exists (
    select 1 from public.organisers where user_id = auth.uid()
  ) then
    raise exception 'Unauthorized: organiser account required'
      using errcode = '42501';
  end if;

  select * into v_row
  from public.registrations
  where qr_token = p_qr_token
  for update;

  if v_row is null then
    return jsonb_build_object('status', 'not_found', 'message', 'Invalid QR token.');
  end if;

  if v_row.checked_in then
    return jsonb_build_object(
      'status', 'already_checked_in',
      'message', 'Already checked in earlier.',
      'checked_in_at', v_row.checked_in_at,
      'name', v_row.name,
      'pass_id', v_row.pass_id,
      'clan', v_row.clan,
      'project_title', v_row.project_title,
      'slot', v_row.slot
    );
  end if;

  update public.registrations
  set checked_in = true,
      checked_in_at = now(),
      checked_in_by = auth.uid()
  where id = v_row.id;

  return jsonb_build_object(
    'status', 'checked_in',
    'message', 'Check-in confirmed!',
    'checked_in_at', now(),
    'name', v_row.name,
    'pass_id', v_row.pass_id,
    'clan', v_row.clan,
    'project_title', v_row.project_title,
    'slot', v_row.slot
  );
end;
$$;

grant execute on function public.verify_and_checkin_pass(uuid) to authenticated;

-- 8) Strict Row Level Security (RLS)
alter table public.registrations enable row level security;
alter table public.event_settings enable row level security;
alter table public.organisers enable row level security;

drop policy if exists "allow_public_insert_registrations" on public.registrations;
create policy "allow_public_insert_registrations"
  on public.registrations for insert
  to anon, authenticated
  with check (
    event_id in ('project_showcase_community_2025', 'project_showcase_community_2025_day2')
  );

drop policy if exists "organisers_read_registrations" on public.registrations;
create policy "organisers_read_registrations"
  on public.registrations for select
  to authenticated
  using (exists (select 1 from public.organisers where user_id = auth.uid()));

drop policy if exists "organisers_update_settings" on public.event_settings;
create policy "organisers_update_settings"
  on public.event_settings for update
  to authenticated
  using (exists (select 1 from public.organisers where user_id = auth.uid()));

drop policy if exists "public_read_settings" on public.event_settings;
create policy "public_read_settings"
  on public.event_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "organisers_self_check" on public.organisers;
create policy "organisers_self_check"
  on public.organisers for select
  to authenticated
  using (user_id = auth.uid());

-- Enable Realtime on registrations & event_settings if not already added:
-- alter publication supabase_realtime add table public.registrations;
-- alter publication supabase_realtime add table public.event_settings;
