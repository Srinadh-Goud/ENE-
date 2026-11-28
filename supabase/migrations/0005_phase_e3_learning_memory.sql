-- ENE 2.0 — Phase E3 Learning Memory, Vocabulary Vault SRS, Mistake Memory, and Exercise Attempts
-- Extends vocabulary_records and grammar_mistake_records from 0001 cleanly and adds
-- grammar_exercise_attempts + learner_learning_state with strict Row Level Security.

alter table public.vocabulary_records
  add column if not exists meaning_key text,
  add column if not exists part_of_speech text not null default 'expression',
  add column if not exists native_meaning text,
  add column if not exists category text not null default 'everyday',
  add column if not exists source_type text not null default 'manual',
  add column if not exists proficiency_fit text not null default 'Intermediate',
  add column if not exists ease_factor real not null default 2.5,
  add column if not exists interval_days integer not null default 0,
  add column if not exists repetitions integer not null default 0,
  add column if not exists last_reviewed_at timestamptz,
  add column if not exists next_review_at timestamptz not null default now(),
  add column if not exists revision_history jsonb not null default '[]'::jsonb;

create unique index if not exists idx_vocabulary_user_meaning_key
  on public.vocabulary_records(user_id, meaning_key)
  where meaning_key is not null;

alter table public.grammar_mistake_records
  add column if not exists concept_key text,
  add column if not exists topic_id text not null default 'verb_tense',
  add column if not exists grammar_concept text not null default '',
  add column if not exists first_observed_at timestamptz not null default now(),
  add column if not exists last_observed_at timestamptz not null default now(),
  add column if not exists source_session_ids jsonb not null default '[]'::jsonb,
  add column if not exists examples jsonb not null default '[]'::jsonb,
  add column if not exists practice_attempts integer not null default 0,
  add column if not exists successful_corrections integer not null default 0,
  add column if not exists status text not null default 'isolated';

create unique index if not exists idx_mistake_user_concept_key
  on public.grammar_mistake_records(user_id, concept_key)
  where concept_key is not null;

create table if not exists public.grammar_exercise_attempts (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id text not null,
  exercise_type text not null,
  prompt text not null,
  correct boolean not null default false,
  attempted_at timestamptz not null default now()
);

alter table public.grammar_exercise_attempts enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'grammar_exercise_attempts'
      and policyname = 'Users manage own exercise attempts'
  ) then
    create policy "Users manage own exercise attempts"
      on public.grammar_exercise_attempts for all
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

create table if not exists public.learner_learning_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  educational_memory_consent boolean not null default true,
  processed_session_ids jsonb not null default '[]'::jsonb,
  dismissed_recommendation_ids jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.learner_learning_state enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'learner_learning_state'
      and policyname = 'Users manage own learning state'
  ) then
    create policy "Users manage own learning state"
      on public.learner_learning_state for all
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on table
  public.vocabulary_records,
  public.grammar_mistake_records,
  public.grammar_exercise_attempts,
  public.learner_learning_state
to authenticated;

grant all privileges on table
  public.vocabulary_records,
  public.grammar_mistake_records,
  public.grammar_exercise_attempts,
  public.learner_learning_state
to service_role;
