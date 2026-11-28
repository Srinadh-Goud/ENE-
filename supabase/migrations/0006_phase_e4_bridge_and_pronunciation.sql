-- Phase E4: Pronunciation Lab, Native Language Bridge, and Progressive Bilingual Modes
-- Run in Supabase Dashboard -> SQL Editor if migrating manually, or via Supabase CLI.

ALTER TABLE public.learner_profiles
  ADD COLUMN IF NOT EXISTS bilingual_mode TEXT NOT NULL DEFAULT 'balanced_bilingual';

CREATE TABLE IF NOT EXISTS public.bridge_practice_records (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_language TEXT NOT NULL DEFAULT 'Telugu',
  input_modality TEXT NOT NULL DEFAULT 'text',
  original_thought TEXT NOT NULL,
  intended_meaning TEXT NOT NULL DEFAULT '',
  simple_english TEXT NOT NULL DEFAULT '',
  natural_english TEXT NOT NULL DEFAULT '',
  professional_english TEXT NOT NULL DEFAULT '',
  spoken_attempt TEXT,
  semantically_equivalent BOOLEAN,
  bilingual_mode TEXT NOT NULL DEFAULT 'balanced_bilingual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pronunciation_practice_attempts (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'everyday_phrases',
  target_text TEXT NOT NULL,
  recognized_transcript TEXT NOT NULL DEFAULT '',
  alignment_status TEXT NOT NULL DEFAULT 'partial',
  mismatched_words JSONB NOT NULL DEFAULT '[]'::jsonb,
  speech_metrics JSONB,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.learner_practice_state (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  bridge_saved_count INTEGER NOT NULL DEFAULT 0,
  recent_mismatch_words JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.bridge_practice_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pronunciation_practice_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_practice_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own bridge records" ON public.bridge_practice_records;
CREATE POLICY "Users read own bridge records"
  ON public.bridge_practice_records FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own bridge records" ON public.bridge_practice_records;
CREATE POLICY "Users insert own bridge records"
  ON public.bridge_practice_records FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own bridge records" ON public.bridge_practice_records;
CREATE POLICY "Users update own bridge records"
  ON public.bridge_practice_records FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own bridge records" ON public.bridge_practice_records;
CREATE POLICY "Users delete own bridge records"
  ON public.bridge_practice_records FOR DELETE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own pronunciation attempts" ON public.pronunciation_practice_attempts;
CREATE POLICY "Users read own pronunciation attempts"
  ON public.pronunciation_practice_attempts FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own pronunciation attempts" ON public.pronunciation_practice_attempts;
CREATE POLICY "Users insert own pronunciation attempts"
  ON public.pronunciation_practice_attempts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own pronunciation attempts" ON public.pronunciation_practice_attempts;
CREATE POLICY "Users update own pronunciation attempts"
  ON public.pronunciation_practice_attempts FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own pronunciation attempts" ON public.pronunciation_practice_attempts;
CREATE POLICY "Users delete own pronunciation attempts"
  ON public.pronunciation_practice_attempts FOR DELETE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own practice state" ON public.learner_practice_state;
CREATE POLICY "Users read own practice state"
  ON public.learner_practice_state FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own practice state" ON public.learner_practice_state;
CREATE POLICY "Users insert own practice state"
  ON public.learner_practice_state FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own practice state" ON public.learner_practice_state;
CREATE POLICY "Users update own practice state"
  ON public.learner_practice_state FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own practice state" ON public.learner_practice_state;
CREATE POLICY "Users delete own practice state"
  ON public.learner_practice_state FOR DELETE
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bridge_practice_records TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pronunciation_practice_attempts TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learner_practice_state TO authenticated, service_role;
