-- ENE 2.0 — Phase E1 Speech Analytics Storage Extension
-- Adds optional structured analytics_summary storage to conversation_sessions.
-- Raw microphone audio and camera footage are never stored.

alter table public.conversation_sessions
  add column if not exists analytics_summary jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'conversation_sessions'
      and policyname = 'Users can update own sessions'
  ) then
    create policy "Users can update own sessions"
      on public.conversation_sessions for update
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;
