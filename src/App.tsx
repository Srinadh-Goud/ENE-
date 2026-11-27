import { useEffect, useRef, useState } from 'react';
import { getTutorProfile, type LearnerProfile } from '../shared/personalization.mjs';
import { DiagnosticsPanel } from './components/DiagnosticsPanel.tsx';
import { PersonalizationPanel } from './components/PersonalizationPanel.tsx';
import {
  appendGenuineObservation,
  buildGenuineSessionObservation,
  clearLearnerObservations,
  loadLearnerMemory,
  resetLearnerMemory,
  updateLearnerProfile,
  type LearnerMemoryState,
} from './storage/learnerMemory.ts';
import type { ConnectionStatus, ControllerSnapshot, ConversationState } from './types/voice.ts';
import { ConversationController } from './voice/conversationController.ts';

const STATE_BADGE_STYLES: Record<ConversationState, string> = {
  IDLE: 'bg-slate-800 text-slate-300 border-slate-700',
  CONNECTING: 'bg-amber-950/60 text-amber-300 border-amber-700/60',
  READY: 'bg-sky-950/60 text-sky-300 border-sky-700/60',
  GREETING: 'bg-indigo-950/60 text-indigo-300 border-indigo-700/60',
  LISTENING: 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60',
  THINKING: 'bg-violet-950/60 text-violet-300 border-violet-700/60',
  SPEAKING: 'bg-cyan-950/60 text-cyan-300 border-cyan-700/60',
  INTERRUPTED: 'bg-orange-950/60 text-orange-300 border-orange-700/60',
  ERROR: 'bg-rose-950/70 text-rose-300 border-rose-700/60',
  ENDED: 'bg-slate-800 text-slate-300 border-slate-700',
};

const CONNECTION_LABELS: Record<ConnectionStatus, { label: string; dot: string }> = {
  disconnected: { label: 'Disconnected', dot: 'bg-slate-500' },
  connecting: { label: 'Connecting', dot: 'bg-amber-400 animate-pulse' },
  connected: { label: 'Connected', dot: 'bg-emerald-400' },
  error: { label: 'Error', dot: 'bg-rose-500' },
};

function formatDuration(startedAt: number | null, now: number): string {
  if (!startedAt) return '00:00';
  const totalSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const secs = String(totalSeconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function App() {
  const controllerRef = useRef<ConversationController | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const activeCallProfileRef = useRef<LearnerProfile | null>(null);
  const [snapshot, setSnapshot] = useState<ControllerSnapshot>(() =>
    new ConversationController().getSnapshot()
  );
  const [memory, setMemory] = useState<LearnerMemoryState>(() => loadLearnerMemory());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const controller = new ConversationController();
    controllerRef.current = controller;
    const unsubscribe = controller.subscribe(setSnapshot);
    void controller.refreshHealth();

    return () => {
      unsubscribe();
      controller.dispose();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, []);

  const isCallActive =
    snapshot.state === 'CONNECTING' ||
    snapshot.state === 'READY' ||
    snapshot.state === 'GREETING' ||
    snapshot.state === 'LISTENING' ||
    snapshot.state === 'THINKING' ||
    snapshot.state === 'SPEAKING' ||
    snapshot.state === 'INTERRUPTED';

  useEffect(() => {
    if (!isCallActive) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isCallActive]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [snapshot.transcripts]);

  const handleStartCall = () => {
    const callProfile = { ...memory.profile };
    activeCallProfileRef.current = callProfile;
    void controllerRef.current?.startCall({
      profile: callProfile,
      observations: memory.observations,
    });
  };

  const handleEndCall = () => {
    const latestTranscripts = controllerRef.current?.getSnapshot().transcripts ?? snapshot.transcripts;
    const callProfile = activeCallProfileRef.current ?? memory.profile;
    const observation = buildGenuineSessionObservation(latestTranscripts, callProfile);
    controllerRef.current?.endCall();
    activeCallProfileRef.current = null;
    if (observation) {
      setMemory((prev) => appendGenuineObservation(prev, observation));
    }
  };

  const displayProfile = isCallActive && activeCallProfileRef.current ? activeCallProfileRef.current : memory.profile;
  const activeTutor = getTutorProfile(displayProfile.tutorId);
  const conn = CONNECTION_LABELS[snapshot.connectionStatus];
  const micBarPercent = Math.min(100, Math.round(snapshot.micLevel * 320));
  const tutorBarPercent = Math.min(100, Math.round(snapshot.tutorLevel * 320));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-6 sm:px-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 px-5 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-semibold tracking-tight text-white">ENE 2.0</h1>
              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-300">
                Personalized Voice Companion
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Ee Nagaraniki Emaindi — Adaptive multilingual English conversation
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs">
              <span className={`h-2 w-2 rounded-full ${conn.dot}`} />
              <span>{conn.label}</span>
            </div>

            <span
              className={`rounded-full border px-3 py-1 font-mono text-xs font-medium ${STATE_BADGE_STYLES[snapshot.state]}`}
            >
              {snapshot.state}
            </span>

            {isCallActive && (
              <span className="rounded-full border border-slate-800 bg-slate-950 px-3 py-1 font-mono text-xs text-slate-300">
                {formatDuration(snapshot.callStartedAt, now)}
              </span>
            )}
          </div>
        </header>

        {/* Personalization Panel */}
        <PersonalizationPanel
          profile={memory.profile}
          observations={memory.observations}
          isCallActive={isCallActive}
          onChangeProfile={(patch) => setMemory((prev) => updateLearnerProfile(prev, patch))}
          onClearObservations={() => setMemory((prev) => clearLearnerObservations(prev))}
          onResetPreferences={() => setMemory(resetLearnerMemory())}
        />

        {/* Error banner */}
        {snapshot.state === 'ERROR' && snapshot.diagnostics.lastSanitizedError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-800/70 bg-rose-950/40 px-5 py-4 text-sm text-rose-200"
          >
            <div>
              <p className="font-medium text-rose-100">Session error</p>
              <p className="mt-0.5 text-rose-200/90">{snapshot.diagnostics.lastSanitizedError}</p>
            </div>
            <button
              type="button"
              onClick={handleStartCall}
              className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-rose-500"
            >
              Retry Call
            </button>
          </div>
        )}

        {/* Main Tutor & Call Controls Card */}
        <main className="grid grid-cols-1 gap-5 md:grid-cols-5">
          <section className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-5 md:col-span-2">
            <div className="flex flex-col items-center text-center">
              {/* Simple tutor portrait emblem with real audio energy ring */}
              <div className="relative my-3 flex h-28 w-28 items-center justify-center">
                <div
                  className="absolute inset-0 rounded-full border-2 border-cyan-400/50 transition-transform duration-100"
                  style={{
                    transform: `scale(${1 + Math.min(0.28, snapshot.tutorLevel * 1.4)})`,
                    opacity: snapshot.state === 'SPEAKING' || snapshot.state === 'GREETING' ? 0.9 : 0.2,
                  }}
                />
                <div className="flex h-24 w-24 items-center justify-center rounded-full border border-slate-700 bg-gradient-to-br from-slate-800 to-slate-900 shadow-inner">
                  <span className="text-xl font-semibold tracking-wide text-cyan-300">
                    {activeTutor.name}
                  </span>
                </div>
              </div>

              <h2 className="text-base font-semibold text-white">{activeTutor.name}</h2>
              <p className="mt-0.5 text-xs text-cyan-300/90">{activeTutor.title}</p>
              <p className="mt-1 text-xs text-slate-400">
                {displayProfile.nativeLanguage} · {displayProfile.englishLevel} · Voice {activeTutor.voiceName}
              </p>

              {/* Audio activity indicators */}
              <div className="mt-5 w-full space-y-3 text-left">
                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-400">
                    <span>Microphone {snapshot.diagnostics.micMuted ? '(Muted)' : ''}</span>
                    <span className="font-mono">{micBarPercent}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-75"
                      style={{ width: `${micBarPercent}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-400">
                    <span>Tutor Audio</span>
                    <span className="font-mono">{tutorBarPercent}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-cyan-400 transition-all duration-75"
                      style={{ width: `${tutorBarPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Call Action Buttons */}
            <div className="mt-6 flex flex-col gap-2.5">
              {!isCallActive ? (
                <button
                  type="button"
                  onClick={handleStartCall}
                  className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 active:scale-[0.99]"
                >
                  Start Call with {activeTutor.name}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.toggleMute()}
                    className={`w-full rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                      snapshot.diagnostics.micMuted
                        ? 'border-amber-600 bg-amber-950/60 text-amber-200 hover:bg-amber-900/60'
                        : 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                    }`}
                  >
                    {snapshot.diagnostics.micMuted ? 'Unmute Microphone' : 'Mute Microphone'}
                  </button>

                  <button
                    type="button"
                    onClick={handleEndCall}
                    className="w-full rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500"
                  >
                    End Call
                  </button>
                </>
              )}
            </div>
          </section>

          {/* Live Transcript */}
          <section className="flex h-[420px] flex-col rounded-2xl border border-slate-800 bg-slate-900/70 md:col-span-3">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-200">Live Transcript</h2>
              <span className="text-xs text-slate-400">
                {snapshot.transcripts.length} {snapshot.transcripts.length === 1 ? 'turn' : 'turns'}
              </span>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {snapshot.transcripts.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center text-sm text-slate-500">
                  {isCallActive
                    ? `Waiting for ${activeTutor.name}'s greeting or speech transcription...`
                    : `Click Start Call with ${activeTutor.name}. Your tutor will greet you first and listen automatically.`}
                </div>
              ) : (
                snapshot.transcripts.map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex flex-col ${entry.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <span className="mb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      {entry.role === 'user' ? displayProfile.learnerName || 'You' : activeTutor.name}
                      {entry.interrupted ? ' · interrupted' : !entry.finalized ? ' · live' : ''}
                    </span>
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        entry.role === 'user'
                          ? 'border border-emerald-800/50 bg-emerald-950/70 text-emerald-100'
                          : 'border border-slate-700/60 bg-slate-800/90 text-slate-100'
                      }`}
                    >
                      {entry.text}
                    </div>
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>
          </section>
        </main>

        {/* Expandable Runtime Diagnostics */}
        <DiagnosticsPanel
          diagnostics={snapshot.diagnostics}
          onCopyReport={() => controllerRef.current?.buildDiagnosticReport() ?? '{}'}
        />
      </div>
    </div>
  );
}
