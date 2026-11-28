import { useEffect, useRef, useState, type FormEvent } from 'react';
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
import type { RoleplayRuntimeContext } from '../../shared/roleplayAndAdaptive.mjs';
import { SessionAnalyticsCard } from '../components/analytics/SessionAnalyticsCard.tsx';
import { SessionFeedbackCard } from '../components/feedback/SessionFeedbackCard.tsx';
import type { InteractionModality, SessionAnalyticsRecord } from '../analytics/types.ts';
import type { SessionFeedbackRecord } from '../feedback/types.ts';
import {
  EyeIcon,
  LanguagesIcon,
  MaximizeIcon,
  MicIcon,
  MicOffIcon,
  MinimizeIcon,
  PhoneIcon,
  PhoneOffIcon,
  SendIcon,
  SettingsIcon,
  VideoIcon,
  VideoOffIcon,
  VolumeIcon,
} from '../components/ui/Icons.tsx';
import { Badge, Button, Card, SelectInput, TextInput } from '../components/ui/Primitives.tsx';
import { AudioWaveform } from '../components/voice/AudioWaveform.tsx';
import { ConversationStatusBadge } from '../components/voice/ConversationStatusBadge.tsx';
import { TutorPortrait } from '../components/voice/TutorPortrait.tsx';
import type { ConnectionStatus, ControllerSnapshot } from '../types/voice.ts';
import type { CameraSnapshot } from '../video/cameraController.ts';

type InteractionMode = 'voice' | 'video' | 'text' | 'multimodal';
type PipCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

interface LiveRoomPageProps {
  snapshot: ControllerSnapshot;
  camera: CameraSnapshot;
  isCallActive: boolean;
  activeCallProfile: LearnerProfile | null;
  storedProfile: LearnerProfile;
  activeRoleplayContext?: RoleplayRuntimeContext | null;
  latestAnalytics?: {
    record: SessionAnalyticsRecord;
    cloudSynced: boolean;
    ephemeralOnly: boolean;
  } | null;
  latestFeedback?: {
    sessionId: string;
    record: SessionFeedbackRecord | null;
    loading: boolean;
    error: string | null;
    cloudSynced: boolean;
    ephemeralOnly: boolean;
  } | null;
  onRetryFeedback?: () => void;
  onDismissLatestAnalytics?: () => void;
  onDismissLatestFeedback?: () => void;
  onSaveVocabWord?: (vocab: SessionFeedbackRecord['vocabularyRecommendations'][number]) => void;
  onAnalyticsModalityChange?: (opts: { mode?: InteractionModality; videoActive?: boolean }) => void;
  onStartCall: (options?: {
    requireMic?: boolean;
    modality?: InteractionModality;
    videoActive?: boolean;
  }) => void;
  onEndCall: () => void;
  onToggleMute: () => void;
  onEnableMicrophone: () => Promise<boolean>;
  onSendText: (text: string) => boolean;
  onEnableCamera: () => Promise<boolean>;
  onDisableCamera: () => void;
  onSwitchCamera: (deviceId: string) => Promise<boolean>;
  onToggleVisualAwareness: (enabled: boolean) => void;
  onAttachVideoElement: (el: HTMLVideoElement | null) => void;
  onSetSpeakerDevice: (deviceId: string) => Promise<boolean>;
  onUpdateProfile: (patch: Partial<LearnerProfile>) => void;
  onCopyDiagnostics: () => string;
}

const CONNECTION_PILL: Record<
  ConnectionStatus,
  { label: string; dot: string; tone: 'slate' | 'amber' | 'emerald' | 'rose' }
> = {
  disconnected: { label: 'Disconnected', dot: 'bg-[#8A94A3]', tone: 'slate' },
  connecting: { label: 'Connecting', dot: 'bg-[#D99B26] animate-pulse', tone: 'amber' },
  connected: { label: 'Connected', dot: 'bg-[#15803D]', tone: 'emerald' },
  error: { label: 'Connection Error', dot: 'bg-[#C83746]', tone: 'rose' },
};

const PIP_CORNER_CLASSES: Record<PipCorner, string> = {
  'bottom-right': 'bottom-4 right-4',
  'bottom-left': 'bottom-4 left-4',
  'top-right': 'top-4 right-4',
  'top-left': 'top-4 left-4',
};

const PIP_ORDER: PipCorner[] = ['bottom-right', 'bottom-left', 'top-left', 'top-right'];

function formatDuration(startedAt: number | null, now: number): string {
  if (!startedAt) return '00:00';
  const totalSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const secs = String(totalSeconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function LiveRoomPage({
  snapshot,
  camera,
  isCallActive,
  activeCallProfile,
  storedProfile,
  activeRoleplayContext = null,
  latestAnalytics,
  latestFeedback,
  onRetryFeedback,
  onDismissLatestAnalytics,
  onDismissLatestFeedback,
  onSaveVocabWord,
  onAnalyticsModalityChange,
  onStartCall,
  onEndCall,
  onToggleMute,
  onEnableMicrophone,
  onSendText,
  onEnableCamera,
  onDisableCamera,
  onSwitchCamera,
  onToggleVisualAwareness,
  onAttachVideoElement,
  onSetSpeakerDevice,
  onUpdateProfile,
  onCopyDiagnostics,
}: LiveRoomPageProps) {
  const [mode, setMode] = useState<InteractionMode>('voice');
  const [showTranscript, setShowTranscript] = useState(true);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showVisualConsentNotice, setShowVisualConsentNotice] = useState(false);
  const [pipExpanded, setPipExpanded] = useState(false);
  const [pipCorner, setPipCorner] = useState<PipCorner>('bottom-right');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [speakerDevices, setSpeakerDevices] = useState<Array<{ deviceId: string; label: string }>>([]);
  const [selectedSpeaker, setSelectedSpeaker] = useState('');
  const [speakerSupported] = useState(
    () => typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype
  );
  const [now, setNow] = useState(() => Date.now());

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    onAttachVideoElement(videoRef.current);
    return () => onAttachVideoElement(null);
  }, [onAttachVideoElement, camera.status]);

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

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!speakerSupported || !navigator.mediaDevices?.enumerateDevices) return;
    void navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        const outs = devices
          .filter((d) => d.kind === 'audiooutput')
          .map((d, idx) => ({
            deviceId: d.deviceId,
            label: d.label || `Speaker ${idx + 1}`,
          }));
        setSpeakerDevices(outs);
      })
      .catch(() => undefined);
  }, [speakerSupported, isCallActive]);

  const effectiveProfile = isCallActive && activeCallProfile ? activeCallProfile : storedProfile;
  const activeTutor = getTutorProfile(effectiveProfile.tutorId);
  const conn = CONNECTION_PILL[snapshot.connectionStatus];
  const isTutorSpeaking = snapshot.state === 'SPEAKING' || snapshot.state === 'GREETING';
  const latestCaption =
    snapshot.transcripts.length > 0
      ? snapshot.transcripts[snapshot.transcripts.length - 1]
      : null;

  const handleModeSelect = async (nextMode: InteractionMode) => {
    setMode(nextMode);
    let camNow = camera.status === 'active';
    if (nextMode !== 'text' && isCallActive) {
      await onEnableMicrophone();
    }
    if (nextMode === 'video' || nextMode === 'multimodal') {
      if (camera.status !== 'active') {
        camNow = await onEnableCamera();
      }
    }
    if (nextMode === 'voice' || nextMode === 'text') {
      if (camera.visualAwareness) {
        onToggleVisualAwareness(false);
      }
    }
    onAnalyticsModalityChange?.({ mode: nextMode, videoActive: camNow });
  };

  const handleVisualAwarenessClick = async () => {
    if (camera.visualAwareness) {
      onToggleVisualAwareness(false);
      setShowVisualConsentNotice(false);
      return;
    }
    setShowVisualConsentNotice(true);
  };

  const confirmVisualAwareness = async () => {
    setShowVisualConsentNotice(false);
    if (camera.status !== 'active') {
      const ok = await onEnableCamera();
      if (!ok) return;
    }
    onToggleVisualAwareness(true);
    setMode('multimodal');
  };

  const handleFullscreenToggle = async () => {
    if (!stageRef.current) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await stageRef.current.requestFullscreen();
      }
    } catch {
      // Ignore if fullscreen is blocked
    }
  };

  const cyclePipCorner = () => {
    const idx = PIP_ORDER.indexOf(pipCorner);
    setPipCorner(PIP_ORDER[(idx + 1) % PIP_ORDER.length]);
  };

  const handleSendTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!textDraft.trim()) return;
    if (onSendText(textDraft)) {
      setTextDraft('');
    }
  };

  return (
    <div ref={stageRef} className={`space-y-3 ${isFullscreen ? 'min-h-dvh overflow-y-auto bg-[#F9F7F3] p-4 sm:p-5' : ''}`}>
      {/* Top Call Bar */}
      <Card className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Badge tone={conn.tone}>
            <span className={`h-2 w-2 rounded-full ${conn.dot}`} />
            {conn.label}
          </Badge>
          <ConversationStatusBadge state={snapshot.state} />
          {isCallActive && (
            <span className="rounded-full border border-[#E0DCD5] bg-[#F9F7F3] px-3 py-1 font-mono text-xs tabular-nums text-[#172335]">
              {formatDuration(snapshot.callStartedAt, now)}
            </span>
          )}
          {camera.visualAwareness && (
            <Badge tone="amber">
              <EyeIcon className="h-3 w-3" />
              Visual Awareness Active
            </Badge>
          )}
          {activeRoleplayContext && (
            <Badge tone="cyan">
              Roleplay: {activeRoleplayContext.title} ({activeRoleplayContext.difficulty})
            </Badge>
          )}
        </div>

        {/* Mode Switcher (never restarts active call) */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Interaction mode">
          {(
            [
              { id: 'voice', label: 'Voice' },
              { id: 'video', label: 'Video' },
              { id: 'text', label: 'Text' },
              { id: 'multimodal', label: 'Multimodal' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void handleModeSelect(item.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                mode === item.id
                  ? 'bg-[#007D80] text-white'
                  : 'border border-[#E0DCD5] bg-[#F9F7F3] text-[#657080] hover:text-[#172335]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </Card>

      {/* Visual Awareness Separate Consent Prompt */}
      {showVisualConsentNotice && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-[#F2D59F] bg-[#FEF8EC] px-5 py-4">
          <div className="max-w-2xl text-xs leading-relaxed text-[#172335]">
            <p className="font-semibold text-[#94580A]">Enable Visual Awareness?</p>
            <p className="mt-1 text-[#657080]">
              By default your camera is local-only. Enabling Visual Awareness shares periodic
              resized camera snapshots with Gemini Live during this active call so {activeTutor.name}{' '}
              can respond to visible objects you show. Footage is never recorded or stored.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowVisualConsentNotice(false)}>
              Keep Local Only
            </Button>
            <Button size="sm" onClick={() => void confirmVisualAwareness()}>
              Share Camera Context
            </Button>
          </div>
        </Card>
      )}

      {/* Non-fatal Camera Error Alert (never terminates voice) */}
      {camera.status === 'error' && camera.errorMessage && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F2D59F] bg-[#FEF8EC] px-4 py-3 text-xs text-[#94580A]"
        >
          <span>{camera.errorMessage}</span>
          <Button variant="secondary" size="sm" onClick={onDisableCamera}>
            Dismiss
          </Button>
        </div>
      )}

      {/* Voice Session Error Alert */}
      {snapshot.state === 'ERROR' && snapshot.diagnostics.lastSanitizedError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3C2C7] bg-[#FDF1F2] px-5 py-4 text-sm text-[#A42534]"
        >
          <div>
            <p className="font-semibold">Call error</p>
            <p className="mt-0.5 text-xs">{snapshot.diagnostics.lastSanitizedError}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setMode('text');
                onStartCall({ requireMic: false });
              }}
            >
              Start in Text Mode
            </Button>
            <Button variant="danger" size="sm" onClick={() => onStartCall({ requireMic: mode !== 'text' })}>
              Retry Call
            </Button>
          </div>
        </div>
      )}

      {/* Flagship Call Stage + Transcript */}
      <div
        className={`grid min-h-[360px] grid-cols-1 gap-4 lg:h-[clamp(430px,calc(100dvh-10.5rem),660px)] ${
          showTranscript ? 'lg:grid-cols-12' : ''
        }`}
      >
        {/* Video-call Style Tutor Stage */}
        <Card
          className={`relative flex min-h-[360px] min-w-0 flex-col justify-between overflow-hidden bg-[#F3EFE8] p-3.5 sm:p-4 lg:h-full ${
            showTranscript ? 'lg:col-span-7' : ''
          }`}
        >
          {/* Minimal Top Overlay: Tutor Identity */}
          <div className="z-10 flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-editorial text-xl font-semibold text-[#172335]">
                  {activeTutor.name}
                </h1>
                <Badge tone="cyan">AI Companion · {activeTutor.voiceName}</Badge>
              </div>
              <p className="mt-0.5 text-xs text-[#657080]">
                {activeTutor.title} · {effectiveProfile.englishLevel} English ·{' '}
                {effectiveProfile.nativeLanguage} help
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowSettingsDrawer((s) => !s)}
                aria-label="Conversation settings"
              >
                <SettingsIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Settings</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowTranscript((t) => !t)}
              >
                {showTranscript ? 'Hide Transcript' : 'Transcript'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleFullscreenToggle()}
                aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
              >
                {isFullscreen ? (
                  <MinimizeIcon className="h-3.5 w-3.5" />
                ) : (
                  <MaximizeIcon className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          </div>

          {/* Center Tutor Presentation (uncluttered) */}
          <div className="relative my-2 flex min-h-0 flex-1 flex-col items-center justify-center">
            <TutorPortrait
              tutor={activeTutor}
              size="stage"
              rounded="2xl"
              speaking={isTutorSpeaking}
              audioLevel={snapshot.tutorLevel}
            />
            <p className="mt-2.5 text-[11px] text-[#657080]">
              {isTutorSpeaking
                ? `${activeTutor.name} is speaking`
                : snapshot.state === 'THINKING'
                  ? `${activeTutor.name} is thinking...`
                  : snapshot.state === 'LISTENING'
                    ? 'Listening hands-free — speak naturally'
                    : 'Animated portrait reflects real audio energy'}
            </p>
          </div>

          {/* Movable & Expandable Local User Camera PiP */}
          {camera.status === 'active' && (
            <div
              className={`absolute z-20 overflow-hidden rounded-2xl border border-[#E0DCD5] bg-[#172335] shadow-lg transition-all ${PIP_CORNER_CLASSES[pipCorner]} ${
                pipExpanded ? 'h-48 w-64 sm:h-56 sm:w-72' : 'h-28 w-40 sm:h-32 sm:w-44'
              }`}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full scale-x-[-1] object-cover"
              />
              <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-[#172335]/70 px-2 py-1 text-[10px] text-white">
                <span>{camera.visualAwareness ? 'Shared with AI' : 'Local Only'}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={cyclePipCorner}
                    title="Move camera preview corner"
                    className="rounded px-1 py-0.5 hover:bg-white/20"
                  >
                    Move
                  </button>
                  <button
                    type="button"
                    onClick={() => setPipExpanded((e) => !e)}
                    title={pipExpanded ? 'Shrink preview' : 'Expand preview'}
                    className="rounded px-1 py-0.5 hover:bg-white/20"
                  >
                    {pipExpanded ? 'Small' : 'Expand'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Live Captions Bar */}
          {latestCaption && (
            <div className="z-10 mb-2 rounded-xl border border-[#E0DCD5] bg-[#FFFFFF]/95 px-3.5 py-2 text-center shadow-xs">
              <span className="mr-2 text-[10px] font-semibold uppercase tracking-wider text-[#007D80]">
                {latestCaption.role === 'user' ? effectiveProfile.learnerName || 'You' : activeTutor.name}
              </span>
              <span className="text-xs leading-relaxed text-[#172335]">{latestCaption.text}</span>
            </div>
          )}

          {/* Bottom Controls Dock */}
          <div className="z-10 space-y-2.5 rounded-2xl border border-[#E0DCD5] bg-[#FFFFFF] p-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <AudioWaveform
                label="Your Mic"
                level={snapshot.micLevel}
                active={isCallActive && snapshot.diagnostics.providerReady}
                muted={snapshot.diagnostics.micMuted}
                accent="emerald"
              />
              <AudioWaveform
                label={`${activeTutor.name} Voice`}
                level={snapshot.tutorLevel}
                active={isTutorSpeaking}
                accent="cyan"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {!isCallActive ? (
                  <Button
                    size="md"
                    onClick={() =>
                      onStartCall({
                        requireMic: mode !== 'text',
                        modality: mode,
                        videoActive: camera.status === 'active',
                      })
                    }
                  >
                    <PhoneIcon className="h-4 w-4" />
                    {mode === 'text' ? 'Start Text Call' : 'Start Call'}
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={onToggleMute}
                      className={
                        snapshot.diagnostics.micMuted
                          ? 'border-[#F2D59F] bg-[#FEF8EC] text-[#94580A]'
                          : ''
                      }
                    >
                      {snapshot.diagnostics.micMuted ? (
                        <>
                          <MicOffIcon className="h-4 w-4" />
                          Unmute
                        </>
                      ) : (
                        <>
                          <MicIcon className="h-4 w-4" />
                          Mute
                        </>
                      )}
                    </Button>

                    <Button variant="danger" size="md" onClick={onEndCall}>
                      <PhoneOffIcon className="h-4 w-4" />
                      End Call
                    </Button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={camera.status === 'active' ? 'primary' : 'secondary'}
                  size="md"
                  onClick={() => {
                    if (camera.status === 'active') {
                      onDisableCamera();
                    } else {
                      void onEnableCamera().then((ok) => {
                        if (ok) {
                          onAnalyticsModalityChange?.({ videoActive: true });
                        }
                      });
                    }
                  }}
                >
                  {camera.status === 'active' ? (
                    <>
                      <VideoIcon className="h-4 w-4" />
                      Camera On
                    </>
                  ) : (
                    <>
                      <VideoOffIcon className="h-4 w-4" />
                      Camera Off
                    </>
                  )}
                </Button>

                {isCallActive && (
                  <Button
                    variant={camera.visualAwareness ? 'danger' : 'secondary'}
                    size="md"
                    onClick={() => void handleVisualAwarenessClick()}
                    title="Optional: share camera frames with Gemini Live"
                  >
                    <EyeIcon className="h-4 w-4" />
                    {camera.visualAwareness ? 'Stop Visual Share' : 'Visual Awareness'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* Transcript & Text Input Column */}
        {showTranscript && (
          <Card className="flex h-[380px] min-h-0 min-w-0 flex-col lg:col-span-5 lg:h-full">
            <div className="flex items-center justify-between gap-2 border-b border-[#E0DCD5] px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-[#172335]">Conversation Transcript</h2>
                <p className="text-[11px] text-[#657080]">
                  {snapshot.transcripts.length} {snapshot.transcripts.length === 1 ? 'turn' : 'turns'}
                </p>
              </div>
              <Badge tone="slate">{effectiveProfile.nativeLanguage} Help</Badge>
            </div>

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-[#F9F7F3]/60 px-4 py-3">
              {snapshot.transcripts.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center text-sm text-[#657080]">
                  {isCallActive
                    ? `Waiting for ${activeTutor.name} to greet you...`
                    : `Start a call to speak face-to-face with ${activeTutor.name}, or switch to Text input once connected.`}
                </div>
              ) : (
                snapshot.transcripts.map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex flex-col ${entry.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <span className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[#657080]">
                      {entry.role === 'user' ? effectiveProfile.learnerName || 'You' : activeTutor.name}
                      {entry.interrupted ? ' · interrupted' : !entry.finalized ? ' · live' : ''}
                    </span>
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        entry.role === 'user'
                          ? 'bg-[#007D80] text-white'
                          : 'border border-[#E0DCD5] bg-[#FFFFFF] text-[#172335]'
                      }`}
                    >
                      {entry.text}
                    </div>
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>

            {/* Text Mode / Written Turn Input */}
            <form
              onSubmit={handleSendTextSubmit}
              className="flex items-center gap-2 border-t border-[#E0DCD5] bg-[#FFFFFF] p-3"
            >
              <TextInput
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                disabled={!isCallActive || !snapshot.diagnostics.providerReady}
                placeholder={
                  isCallActive
                    ? `Type in English or ${effectiveProfile.nativeLanguage}...`
                    : 'Start a call to send written messages'
                }
              />
              <Button
                type="submit"
                size="md"
                disabled={!isCallActive || !snapshot.diagnostics.providerReady || !textDraft.trim()}
                aria-label="Send message"
              >
                <SendIcon className="h-4 w-4" />
              </Button>
            </form>
          </Card>
        )}
      </div>

      {/* Expandable Conversation, Camera & Speaker Settings */}
      {showSettingsDrawer && (
        <Card className="max-h-[42dvh] space-y-3.5 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#172335]">
              Conversation, Camera & Audio Settings
            </h2>
            {isCallActive && (
              <span className="text-xs text-[#94580A]">
                Tutor, language & correction edits apply on your next call
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[#657080]">Tutor</span>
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
              <span className="mb-1 block text-xs font-medium text-[#657080]">Correction Style</span>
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
              <span className="mb-1 block text-xs font-medium text-[#657080]">Native Language</span>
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

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[#657080]">Camera Device</span>
              <SelectInput
                disabled={camera.devices.length === 0}
                value={camera.selectedDeviceId ?? ''}
                onChange={(e) => void onSwitchCamera(e.target.value)}
              >
                {camera.devices.length === 0 ? (
                  <option value="">Enable camera to list devices</option>
                ) : (
                  camera.devices.map((cam) => (
                    <option key={cam.deviceId} value={cam.deviceId}>
                      {cam.label}
                    </option>
                  ))
                )}
              </SelectInput>
            </label>

            <label className="block">
              <span className="mb-1 flex items-center gap-1 text-xs font-medium text-[#657080]">
                <VolumeIcon className="h-3.5 w-3.5" />
                Speaker Output
              </span>
              <SelectInput
                disabled={!speakerSupported || speakerDevices.length === 0 || !isCallActive}
                value={selectedSpeaker}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedSpeaker(next);
                  void onSetSpeakerDevice(next);
                }}
              >
                {!speakerSupported ? (
                  <option value="">Browser manages default speaker</option>
                ) : speakerDevices.length === 0 ? (
                  <option value="">Default speaker</option>
                ) : (
                  speakerDevices.map((spk) => (
                    <option key={spk.deviceId} value={spk.deviceId}>
                      {spk.label}
                    </option>
                  ))
                )}
              </SelectInput>
            </label>
          </div>
        </Card>
      )}

      {/* Native Language Assistance Strip */}
      <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div className="flex items-center gap-3 text-xs">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E6F3F3] text-[#007D80]">
            <LanguagesIcon className="h-4 w-4" />
          </div>
          <div>
            <span className="font-semibold text-[#172335]">
              {effectiveProfile.nativeLanguage} Assistance:
            </span>{' '}
            <span className="text-[#657080]">
              {effectiveProfile.nativeLanguage === 'English'
                ? 'Ask your tutor anytime to rephrase a sentence more naturally.'
                : `Mix ${effectiveProfile.nativeLanguage} words anytime or ask "How do I say this in English?"`}
            </span>
          </div>
        </div>
        <span className="text-[11px] text-[#657080]">
          Camera: {camera.status === 'active' ? (camera.visualAwareness ? 'Shared' : 'Local Only') : 'Off'}
        </span>
      </Card>

      {/* Collapsible Runtime Diagnostics */}
      <DiagnosticsPanel diagnostics={snapshot.diagnostics} onCopyReport={onCopyDiagnostics} />

      {/* Post-Session Speech Analytics Summary */}
      {!isCallActive && latestAnalytics && (
        <SessionAnalyticsCard
          analytics={latestAnalytics.record}
          cloudSynced={latestAnalytics.cloudSynced}
          ephemeralOnly={latestAnalytics.ephemeralOnly}
          onDismiss={onDismissLatestAnalytics}
        />
      )}

      {/* Post-Session Educational Analysis & Feedback */}
      {!isCallActive && latestFeedback && (
        <SessionFeedbackCard
          feedback={latestFeedback.record}
          loading={latestFeedback.loading}
          errorMessage={latestFeedback.error}
          cloudSynced={latestFeedback.cloudSynced}
          ephemeralOnly={latestFeedback.ephemeralOnly}
          canAnalyze={snapshot.transcripts.some((t) => t.role === 'user')}
          onRetry={onRetryFeedback}
          onDismiss={onDismissLatestFeedback}
          onSaveVocabWord={onSaveVocabWord}
        />
      )}
    </div>
  );
}
