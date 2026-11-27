import { useEffect, useRef, useState } from 'react';
import {
  CORRECTION_MODES,
  NATIVE_LANGUAGES,
  TUTOR_PROFILES,
  getTutorProfile,
  type CorrectionModeId,
  type LearnerProfile,
  type NativeLanguage,
  type TutorId,
} from '../../shared/personalization.mjs';
import { DiagnosticsPanel } from '../components/DiagnosticsPanel.tsx';
import {
  LanguagesIcon,
  MicIcon,
  MicOffIcon,
  PhoneIcon,
  PhoneOffIcon,
} from '../components/ui/Icons.tsx';
import {
  Badge,
  Button,
  Card,
  SelectInput,
} from '../components/ui/Primitives.tsx';
import { AudioWaveform } from '../components/voice/AudioWaveform.tsx';
import { ConversationStatusBadge } from '../components/voice/ConversationStatusBadge.tsx';
import { TutorPortrait } from '../components/voice/TutorPortrait.tsx';
import type { ConnectionStatus, ControllerSnapshot } from '../types/voice.ts';

interface LiveRoomPageProps {
  snapshot: ControllerSnapshot;
  isCallActive: boolean;
  activeCallProfile: LearnerProfile | null;
  storedProfile: LearnerProfile;
  onStartCall: () => void;
  onEndCall: () => void;
  onToggleMute: () => void;
  onUpdateProfile: (patch: Partial<LearnerProfile>) => void;
  onCopyDiagnostics: () => string;
}

const CONNECTION_PILL: Record<ConnectionStatus, { label: string; dot: string; tone: 'slate' | 'amber' | 'emerald' | 'rose' }> = {
  disconnected: { label: 'Disconnected', dot: 'bg-slate-500', tone: 'slate' },
  connecting: { label: 'Connecting', dot: 'bg-amber-400 animate-pulse', tone: 'amber' },
  connected: { label: 'Connected', dot: 'bg-emerald-400', tone: 'emerald' },
  error: { label: 'Connection Error', dot: 'bg-rose-500', tone: 'rose' },
};

function formatDuration(startedAt: number | null, now: number): string {
  if (!startedAt) return '00:00';
  const totalSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const secs = String(totalSeconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function LiveRoomPage({
  snapshot,
  isCallActive,
  activeCallProfile,
  storedProfile,
  onStartCall,
  onEndCall,
  onToggleMute,
  onUpdateProfile,
  onCopyDiagnostics,
}: LiveRoomPageProps) {
  const [showTranscript, setShowTranscript] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isCallActive) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isCallActive]);

  useEffect(() => {
    if (showTranscript) {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [snapshot.transcripts, showTranscript]);

  const effectiveProfile = isCallActive && activeCallProfile ? activeCallProfile : storedProfile;
  const activeTutor = getTutorProfile(effectiveProfile.tutorId);
  const conn = CONNECTION_PILL[snapshot.connectionStatus];
  const isTutorSpeaking = snapshot.state === 'SPEAKING' || snapshot.state === 'GREETING';

  return (
    <div className="space-y-5">
      {/* Top Status Bar */}
      <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={conn.tone}>
            <span className={`h-2 w-2 rounded-full ${conn.dot}`} />
            {conn.label}
          </Badge>
          <ConversationStatusBadge state={snapshot.state} />
          {isCallActive && (
            <span className="rounded-full border border-slate-800 bg-slate-950 px-3 py-1 font-mono text-xs text-slate-300">
              {formatDuration(snapshot.callStartedAt, now)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowTranscript((prev) => !prev)}
          >
            {showTranscript ? 'Hide Transcript' : `Show Transcript (${snapshot.transcripts.length})`}
          </Button>
        </div>
      </Card>

      {/* Error Alert */}
      {snapshot.state === 'ERROR' && snapshot.diagnostics.lastSanitizedError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/40 px-5 py-4 text-sm text-rose-100"
        >
          <div>
            <p className="font-semibold">Call connection error</p>
            <p className="mt-0.5 text-xs text-rose-200/90">{snapshot.diagnostics.lastSanitizedError}</p>
          </div>
          <Button variant="danger" size="sm" onClick={onStartCall}>
            Retry Call
          </Button>
        </div>
      )}

      {/* Main Call Stage + Transcript */}
      <div className={`grid grid-cols-1 gap-5 ${showTranscript ? 'lg:grid-cols-12' : ''}`}>
        {/* Tutor Stage */}
        <Card
          className={`flex flex-col justify-between bg-gradient-to-b from-[#0f182e] to-[#0c1222] p-6 ${
            showTranscript ? 'lg:col-span-5' : ''
          }`}
        >
          <div className="flex flex-col items-center text-center">
            <div className="my-2">
              <TutorPortrait
                tutor={activeTutor}
                size="xl"
                speaking={isTutorSpeaking}
                audioLevel={snapshot.tutorLevel}
              />
            </div>

            <div className="mt-4 space-y-1">
              <div className="flex items-center justify-center gap-2">
                <h1 className="text-xl font-semibold text-white">{activeTutor.name}</h1>
                <Badge tone="cyan">{activeTutor.voiceName}</Badge>
              </div>
              <p className="text-xs font-medium text-cyan-300">{activeTutor.title}</p>
              <p className="max-w-sm text-xs leading-relaxed text-slate-400">
                {activeTutor.personality} · {effectiveProfile.englishLevel} English
              </p>
            </div>

            {/* Real Audio Visualizations */}
            <div className="mt-6 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <AudioWaveform
                label="Your Microphone"
                level={snapshot.micLevel}
                active={isCallActive && snapshot.diagnostics.providerReady}
                muted={snapshot.diagnostics.micMuted}
                accent="emerald"
              />
              <AudioWaveform
                label={`${activeTutor.name} Audio`}
                level={snapshot.tutorLevel}
                active={isTutorSpeaking}
                accent="cyan"
              />
            </div>
          </div>

          {/* Primary Call Controls */}
          <div className="mt-6 flex flex-wrap gap-3">
            {!isCallActive ? (
              <Button size="lg" className="w-full" onClick={onStartCall}>
                <PhoneIcon className="h-4 w-4" />
                Start Call with {activeTutor.name}
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  size="lg"
                  className={`flex-1 ${
                    snapshot.diagnostics.micMuted
                      ? 'border-amber-500/60 bg-amber-950/60 text-amber-200 hover:bg-amber-900/60'
                      : ''
                  }`}
                  onClick={onToggleMute}
                >
                  {snapshot.diagnostics.micMuted ? (
                    <>
                      <MicOffIcon className="h-4 w-4" />
                      Unmute Mic
                    </>
                  ) : (
                    <>
                      <MicIcon className="h-4 w-4" />
                      Mute Mic
                    </>
                  )}
                </Button>
                <Button variant="danger" size="lg" className="flex-1" onClick={onEndCall}>
                  <PhoneOffIcon className="h-4 w-4" />
                  End Call
                </Button>
              </>
            )}
          </div>
        </Card>

        {/* Live Transcript Panel */}
        {showTranscript && (
          <Card className="flex h-[500px] flex-col lg:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-white">Live Conversation Transcript</h2>
                <p className="text-[11px] text-slate-400">
                  Real-time provider speech transcription · {snapshot.transcripts.length}{' '}
                  {snapshot.transcripts.length === 1 ? 'turn' : 'turns'}
                </p>
              </div>
              <Badge tone="slate">{effectiveProfile.nativeLanguage} Support</Badge>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
              {snapshot.transcripts.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <p className="max-w-sm text-sm text-slate-400">
                    {isCallActive
                      ? `Waiting for ${activeTutor.name} to greet you automatically...`
                      : `Click Start Call. ${activeTutor.name} greets you first and listens hands-free so you can speak naturally.`}
                  </p>
                </div>
              ) : (
                snapshot.transcripts.map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex flex-col ${entry.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <span className="mb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      {entry.role === 'user' ? effectiveProfile.learnerName || 'You' : activeTutor.name}
                      {entry.interrupted ? ' · interrupted' : !entry.finalized ? ' · live' : ''}
                    </span>
                    <div
                      className={`max-w-[86%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        entry.role === 'user'
                          ? 'border border-emerald-500/30 bg-emerald-950/50 text-emerald-50'
                          : 'border border-slate-700/70 bg-slate-800/80 text-slate-100'
                      }`}
                    >
                      {entry.text}
                    </div>
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>
          </Card>
        )}
      </div>

      {/* Live Controls: Tutor, Correction Mode & Native Language Assistance */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="space-y-3 p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Session Preferences</h2>
            {isCallActive && (
              <span className="text-xs text-amber-300">
                Saved for your next call (active call stays uninterrupted)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Tutor</span>
              <SelectInput
                value={storedProfile.tutorId}
                onChange={(e) => onUpdateProfile({ tutorId: e.target.value as TutorId })}
              >
                {TUTOR_PROFILES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.voiceName})
                  </option>
                ))}
              </SelectInput>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Correction Preference</span>
              <SelectInput
                value={storedProfile.correctionMode}
                onChange={(e) =>
                  onUpdateProfile({ correctionMode: e.target.value as CorrectionModeId })
                }
              >
                {CORRECTION_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </SelectInput>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Native Language</span>
              <SelectInput
                value={storedProfile.nativeLanguage}
                onChange={(e) =>
                  onUpdateProfile({ nativeLanguage: e.target.value as NativeLanguage })
                }
              >
                {NATIVE_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </SelectInput>
            </label>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-950/70 text-blue-300">
              <LanguagesIcon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                {effectiveProfile.nativeLanguage} Assistance
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {effectiveProfile.nativeLanguage === 'English'
                  ? 'Ask your tutor anytime to rephrase a sentence more naturally or explain an idiom simply.'
                  : `You can mix ${effectiveProfile.nativeLanguage} words or ask "How do I say this in English?" anytime during the call.`}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Collapsible Runtime Diagnostics */}
      <DiagnosticsPanel diagnostics={snapshot.diagnostics} onCopyReport={onCopyDiagnostics} />
    </div>
  );
}
