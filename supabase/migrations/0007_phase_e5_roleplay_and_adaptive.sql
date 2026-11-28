-- Phase E5: Roleplay Studio and Adaptive Learning Intelligence
-- Run in Supabase Dashboard -> SQL Editor if migrating manually.

CREATE TABLE IF NOT EXISTS public.custom_roleplay_scenarios (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  ai_role_title TEXT NOT NULL,
  default_difficulty TEXT NOT NULL DEFAULT 'Intermediate',
  suggested_duration_minutes INTEGER NOT NULL DEFAULT 7,
  learning_objective TEXT NOT NULL DEFAULT '',
  objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_behavioral_guidance TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.roleplay_sessions (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scenario_id TEXT NOT NULL,
  scenario_title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'everyday',
  difficulty TEXT NOT NULL DEFAULT 'Intermediate',
  interaction_modality TEXT NOT NULL DEFAULT 'voice',
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
  feedback_available BOOLEAN NOT NULL DEFAULT FALSE,
  feedback_summary JSONB,
  analytics_summary JSONB,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_roleplay_sessions_user_completed
  ON public.roleplay_sessions(user_id, completed_at DESC);

CREATE TABLE IF NOT EXISTS public.learner_adaptive_state (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  selected_pathway_id TEXT,
  completed_activity_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  unfinished_activity JSONB,
  difficulty_override TEXT,
  dismissed_recommendation_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.custom_roleplay_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roleplay_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_adaptive_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own custom roleplay scenarios" ON public.custom_roleplay_scenarios;
CREATE POLICY "Users manage own custom roleplay scenarios"
  ON public.custom_roleplay_scenarios FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own roleplay sessions" ON public.roleplay_sessions;
CREATE POLICY "Users manage own roleplay sessions"
  ON public.roleplay_sessions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own adaptive state" ON public.learner_adaptive_state;
CREATE POLICY "Users manage own adaptive state"
  ON public.learner_adaptive_state FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.custom_roleplay_scenarios TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.roleplay_sessions TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learner_adaptive_state TO authenticated, service_role;
