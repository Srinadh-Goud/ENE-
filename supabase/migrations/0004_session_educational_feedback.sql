-- ENE 2.0 — Phase E2 Educational Feedback Storage Extension
-- Adds optional structured feedback_summary storage on conversation_sessions.
-- Strictly governed by Row Level Security (auth.uid() = user_id) and user consent.

alter table public.conversation_sessions
  add column if not exists feedback_summary jsonb;
