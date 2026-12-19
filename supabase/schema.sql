-- Consistency To-Do App — Supabase Postgres Schema
-- Run this in Supabase SQL Editor (Project -> SQL Editor -> New query).
-- Every user-owned table has Row Level Security (RLS) so users can only
-- read and write their own rows.

create extension if not exists "pgcrypto";

-- Helper trigger function to keep updated_at current
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. Profiles (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  timezone text not null default 'UTC',
  theme_mode text not null default 'system' check (theme_mode in ('system', 'light', 'dark')),
  reminder_prefs jsonb not null default '{
    "notifications_enabled": true,
    "morning_enabled": true,
    "morning_time": "07:30",
    "evening_enabled": true,
    "evening_time": "21:00",
    "weekly_review_enabled": true,
    "weekly_review_day": 0,
    "weekly_review_time": "18:00",
    "monthly_plan_enabled": true,
    "monthly_plan_day": 1,
    "monthly_plan_time": "09:00",
    "quiet_hours": { "enabled": true, "start": "22:00", "end": "07:00" }
  }'::jsonb,
  streak_freezes_available integer not null default 2 check (streak_freezes_available >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Auto-create a profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  color text not null default '#4F7CAC',
  icon text not null default 'ellipse-outline',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

-- 3. Long-term Goals
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  title text not null,
  description text not null default '',
  target_date date,
  status text not null default 'active' check (status in ('active', 'completed', 'paused', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

-- 4. Tasks & Habits (includes fallback habit & energy level)
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  title text not null,
  notes text not null default '',
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  energy_level text not null default 'medium' check (energy_level in ('low', 'medium', 'high')),
  estimated_min integer not null default 25 check (estimated_min >= 0),
  scheduled_date date,
  scheduled_time text, -- Local wall-clock HH:mm (DST-safe)
  slot text not null default 'anytime' check (slot in ('morning', 'work', 'evening', 'anytime')),
  is_habit boolean not null default false,
  fallback_title text, -- Minimum viable 2-min fallback version
  fallback_min integer check (fallback_min is null or fallback_min >= 1),
  recurrence_rule jsonb, -- null | { freq: 'daily'|'weekly'|'monthly'|'custom', interval, daysOfWeek?, dayOfMonth?, startDate, endDate? }
  reminder_enabled boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

-- 5. Sub-tasks / Checklists
create table if not exists public.subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  is_done boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

-- 6. Task Instances (per local calendar date — prevents duplicate occurrences)
create table if not exists public.task_instances (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  scheduled_at_utc timestamptz,
  status text not null default 'pending' check (status in ('pending', 'done', 'skipped', 'carried_over')),
  completed_as_fallback boolean not null default false,
  actual_min integer not null default 0 check (actual_min >= 0),
  completed_at_utc timestamptz,
  carried_from_date date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (task_id, local_date)
);

-- 7. Routine Templates
create table if not exists public.routine_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  slot text not null check (slot in ('morning', 'work', 'evening', 'anytime')),
  task_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

-- 8. Focus Sessions (Pomodoro & time tracking)
create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  task_instance_id uuid references public.task_instances (id) on delete set null,
  task_id uuid references public.tasks (id) on delete set null,
  mode text not null default 'pomodoro' check (mode in ('pomodoro', 'custom', 'stopwatch')),
  duration_min integer not null default 0 check (duration_min >= 0),
  started_at_utc timestamptz not null,
  ended_at_utc timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 9. Daily Reflections / Journal
create table if not exists public.daily_reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  mood text check (mood in ('great', 'good', 'okay', 'low', 'tough')),
  note text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, local_date)
);

-- 10. Streak Grace Days (Skip day / Streak freeze)
create table if not exists public.streak_grace_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  type text not null check (type in ('skip', 'freeze')),
  reason text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, local_date)
);

-- 11. Reminder Logs (deduplication key prevents duplicate notifications)
create table if not exists public.reminder_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  dedupe_key text not null,
  scheduled_for_utc timestamptz not null,
  delivered_at_utc timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, dedupe_key)
);

-- 12. Unlocked Badges & Milestones
create table if not exists public.badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  unlocked_at_utc timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, code)
);

-- Helpful indexes
create index if not exists idx_tasks_user_updated on public.tasks (user_id, updated_at);
create index if not exists idx_instances_user_date on public.task_instances (user_id, local_date);
create index if not exists idx_subtasks_task on public.subtasks (task_id);
create index if not exists idx_focus_user_started on public.focus_sessions (user_id, started_at_utc);
create index if not exists idx_reflections_user_date on public.daily_reflections (user_id, local_date);
create index if not exists idx_grace_user_date on public.streak_grace_days (user_id, local_date);

-- Updated-at triggers
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'categories', 'goals', 'tasks', 'subtasks',
    'task_instances', 'routine_templates', 'focus_sessions',
    'daily_reflections', 'streak_grace_days', 'reminder_logs', 'badges'
  ]
  loop
    execute format('drop trigger if exists set_updated_at_%I on public.%I', t, t);
    execute format(
      'create trigger set_updated_at_%I before update on public.%I for each row execute function public.handle_updated_at()',
      t, t
    );
  end loop;
end;
$$;

-- Enable Row Level Security & owner-only policies
alter table public.profiles enable row level security;
drop policy if exists "profiles_own_all" on public.profiles;
create policy "profiles_own_all" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare
  t text;
begin
  foreach t in array array[
    'categories', 'goals', 'tasks', 'subtasks',
    'task_instances', 'routine_templates', 'focus_sessions',
    'daily_reflections', 'streak_grace_days', 'reminder_logs', 'badges'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_own_all', t);
    execute format(
      'create policy %I on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_own_all', t
    );
  end loop;
end;
$$;

-- One-tap account & data deletion RPC (App Store & Google Play compliant)
-- Cascades all user rows via foreign keys on auth.users.
create or replace function public.delete_user_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_user_account() from public;
grant execute on function public.delete_user_account() to authenticated;
