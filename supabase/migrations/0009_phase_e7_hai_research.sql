-- Phase E7: HAI Research Lab, Non-AI Baseline, and Comparative Study
-- Execute sequentially after 0001..0008 in Supabase Dashboard -> SQL Editor.

CREATE TABLE IF NOT EXISTS public.research_study_configs (
  id TEXT PRIMARY KEY,
  study_version TEXT NOT NULL DEFAULT 'pilot-2026.1',
  task_version TEXT NOT NULL DEFAULT 'parallel-v1',
  config_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.research_participants (
  participant_code TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  study_version TEXT NOT NULL DEFAULT 'pilot-2026.1',
  task_version TEXT NOT NULL DEFAULT 'parallel-v1',
  condition_order TEXT NOT NULL CHECK (condition_order IN ('AB', 'BA')),
  locked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  interaction_modality TEXT NOT NULL DEFAULT 'voice',
  consented BOOLEAN NOT NULL DEFAULT FALSE,
  adult_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  institutional_approval_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  transcript_consent BOOLEAN NOT NULL DEFAULT FALSE,
  consented_at TIMESTAMPTZ,
  condition_progress JSONB NOT NULL DEFAULT '{}'::jsonb,
  pre_study_responses JSONB,
  post_non_ai_responses JSONB,
  post_ai_responses JSONB,
  final_comparative_responses JSONB,
  protocol_deviations JSONB NOT NULL DEFAULT '[]'::jsonb,
  withdrawn BOOLEAN NOT NULL DEFAULT FALSE,
  withdrawn_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, study_version)
);

CREATE TABLE IF NOT EXISTS public.research_assessments (
  id TEXT PRIMARY KEY,
  participant_code TEXT NOT NULL REFERENCES public.research_participants(participant_code) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  condition TEXT NOT NULL CHECK (condition IN ('non_ai', 'ai')),
  timing TEXT NOT NULL CHECK (timing IN ('pre', 'post')),
  task_id TEXT NOT NULL,
  modality TEXT NOT NULL DEFAULT 'voice',
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  transcript TEXT,
  speech_measurements JSONB,
  transcript_measurements JSONB,
  audio_measurements JSONB,
  availability TEXT NOT NULL DEFAULT 'available',
  rubric JSONB,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (participant_code, condition, timing, task_id)
);

ALTER TABLE public.research_study_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.research_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.research_assessments ENABLE ROW LEVEL SECURITY;

-- Participants can only view/manage their own enrollment & assessments; cross-participant researcher access goes via backend service_role authorization.
DROP POLICY IF EXISTS "Participants read study config" ON public.research_study_configs;
CREATE POLICY "Participants read study config"
  ON public.research_study_configs FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Participants manage own research record" ON public.research_participants;
CREATE POLICY "Participants manage own research record"
  ON public.research_participants FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Participants manage own assessments" ON public.research_assessments;
CREATE POLICY "Participants manage own assessments"
  ON public.research_assessments FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT ON TABLE public.research_study_configs TO authenticated;
GRANT ALL ON TABLE public.research_study_configs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.research_participants TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.research_assessments TO authenticated, service_role;
