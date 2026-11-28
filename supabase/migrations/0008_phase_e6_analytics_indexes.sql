-- Phase E6: Composite Date-Range Indexes & Consented Research Flag
-- Additive indexes only; avoids duplicating existing analytics or session records.

ALTER TABLE public.learner_profiles
  ADD COLUMN IF NOT EXISTS study_consent BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_vocab_user_next_review
  ON public.vocabulary_records(user_id, next_review_at ASC);

CREATE INDEX IF NOT EXISTS idx_mistakes_user_observed
  ON public.grammar_mistake_records(user_id, last_observed_at DESC);

CREATE INDEX IF NOT EXISTS idx_grammar_attempts_user_attempted
  ON public.grammar_exercise_attempts(user_id, attempted_at DESC);

CREATE INDEX IF NOT EXISTS idx_bridge_user_created
  ON public.bridge_practice_records(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pron_user_attempted
  ON public.pronunciation_practice_attempts(user_id, attempted_at DESC);
