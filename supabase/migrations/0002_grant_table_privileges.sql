-- ENE 2.0 — Grant Schema & Table Privileges for Authenticated Users and Service Role
-- Run this in Supabase SQL Editor if authenticated or service_role queries return
-- PostgreSQL 42501 ("permission denied for table ...").
-- Row Level Security policies remain enabled on all 8 tables (auth.uid() = user_id).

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
