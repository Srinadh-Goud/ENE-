-- ENE 2.0 — Initial Authentication, User Profile, and Learning Schema
-- Run this migration in your Supabase SQL Editor or via `supabase db push`.
-- All user-specific tables enforce strict Row Level Security (auth.uid() = user_id).

create extension if not exists "pgcrypto";

-- 1. Learner Profiles & Tutor Preferences
create table if not exists public.learner_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferred_name text not null default '',
  native_language text not null default 'Telugu',
  english_level text not null default 'Intermediate',
  confidence_level text not null default 'Building everyday comfort',
  learning_goal text not null default 'Everyday fluency & confidence',
  interests text not null default '',
  preferred_tutor_id text not null default 'maya',
  correction_mode text not null default 'balanced',
  onboarding_completed boolean not null default false,
  transcript_consent boolean not null default true,
  observations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.learner_profiles enable row level security;

create policy "Users can view own profile"
  on public.learner_profiles for select
  using (auth.uid() = user_id);

create policy "Users can insert own profile"
  on public.learner_profiles for insert
  with check (auth.uid() = user_id);

create policy "Users can update own profile"
  on public.learner_profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own profile"
  on public.learner_profiles for delete
  using (auth.uid() = user_id);

-- 2. Conversation Sessions
create table if not exists public.conversation_sessions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  tutor_id text not null,
  tutor_name text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  status text not null default 'completed' check (status in ('completed', 'error')),
  session_observation text,
  created_at timestamptz not null default now()
);

create index if not exists idx_conversation_sessions_user_started
  on public.conversation_sessions(user_id, started_at desc);

alter table public.conversation_sessions enable row level security;

create policy "Users can view own sessions"
  on public.conversation_sessions for select
  using (auth.uid() = user_id);

create policy "Users can insert own sessions"
  on public.conversation_sessions for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own sessions"
  on public.conversation_sessions for delete
  using (auth.uid() = user_id);

-- 3. Conversation Transcripts (stored only when user grants transcript_consent)
create table if not exists public.conversation_transcripts (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references public.conversation_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  turn_id integer not null,
  role text not null check (role in ('user', 'tutor')),
  content text not null,
  interrupted boolean not null default false,
  spoken_at timestamptz not null default now()
);

create index if not exists idx_conversation_transcripts_session
  on public.conversation_transcripts(session_id, turn_id asc);

alter table public.conversation_transcripts enable row level security;

create policy "Users can view own transcripts"
  on public.conversation_transcripts for select
  using (auth.uid() = user_id);

create policy "Users can insert own transcripts"
  on public.conversation_transcripts for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own transcripts"
  on public.conversation_transcripts for delete
  using (auth.uid() = user_id);

-- 4. Learning Goals
create table if not exists public.learning_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  target_language text not null default 'English',
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.learning_goals enable row level security;

create policy "Users manage own learning goals"
  on public.learning_goals for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. Future Phase E: Vocabulary Records
create table if not exists public.vocabulary_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id text references public.conversation_sessions(id) on delete set null,
  word_or_phrase text not null,
  meaning text not null,
  conversation_context text,
  natural_example text,
  learning_status text not null default 'new' check (learning_status in ('new', 'practicing', 'mastered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.vocabulary_records enable row level security;

create policy "Users manage own vocabulary records"
  on public.vocabulary_records for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. Future Phase E: Grammar Mistake Records
create table if not exists public.grammar_mistake_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id text references public.conversation_sessions(id) on delete set null,
  original_utterance text not null,
  corrected_expression text not null,
  explanation text not null,
  category text not null default 'general',
  frequency integer not null default 1 check (frequency >= 1),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.grammar_mistake_records enable row level security;

create policy "Users manage own grammar mistakes"
  on public.grammar_mistake_records for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. Future Phase E & HAI Study: Session Feedback
create table if not exists public.session_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id text not null references public.conversation_sessions(id) on delete cascade,
  confidence_rating integer check (confidence_rating between 1 and 5),
  naturalness_rating integer check (naturalness_rating between 1 and 5),
  relevance_rating integer check (relevance_rating between 1 and 5),
  satisfaction_rating integer check (satisfaction_rating between 1 and 5),
  notes text,
  created_at timestamptz not null default now()
);

alter table public.session_feedback enable row level security;

create policy "Users manage own session feedback"
  on public.session_feedback for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 8. Future Phase E: Learning Progress Summary
create table if not exists public.learning_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  completed_sessions integer not null default 0 check (completed_sessions >= 0),
  total_duration_seconds integer not null default 0 check (total_duration_seconds >= 0),
  vocabulary_learned integer not null default 0 check (vocabulary_learned >= 0),
  mistakes_identified integer not null default 0 check (mistakes_identified >= 0),
  mistakes_resolved integer not null default 0 check (mistakes_resolved >= 0),
  updated_at timestamptz not null default now()
);

alter table public.learning_progress enable row level security;

create policy "Users manage own learning progress"
  on public.learning_progress for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Automatically provision empty profile and progress rows when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.learner_profiles (user_id, preferred_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'preferred_name', new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (user_id) do nothing;

  insert into public.learning_progress (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Ensure authenticated and service_role can access tables (RLS enforces per-user isolation).
grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on table
  public.learner_profiles,
  public.conversation_sessions,
  public.conversation_transcripts,
  public.learning_goals,
  public.vocabulary_records,
  public.grammar_mistake_records,
  public.session_feedback,
  public.learning_progress
to authenticated;

grant all privileges on table
  public.learner_profiles,
  public.conversation_sessions,
  public.conversation_transcripts,
  public.learning_goals,
  public.vocabulary_records,
  public.grammar_mistake_records,
  public.session_feedback,
  public.learning_progress
to service_role;

revoke all privileges on table
  public.learner_profiles,
  public.conversation_sessions,
  public.conversation_transcripts,
  public.learning_goals,
  public.vocabulary_records,
  public.grammar_mistake_records,
  public.session_feedback,
  public.learning_progress
from anon;
