import { useEffect, useRef, useState } from 'react';
import { getTutorProfile, type LearnerProfile } from '../shared/personalization.mjs';
import { AppShell } from './components/layout/AppShell.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import {
  GrammarStudioPage,
  MistakeMemoryPage,
  NativeBridgePage,
  ProgressAnalyticsPage,
  PronunciationLabPage,
  RoleplayStudioPage,
  VocabularyVaultPage,
} from './pages/EducationalModules.tsx';
import { HistoryPage } from './pages/HistoryPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LiveRoomPage } from './pages/LiveRoomPage.tsx';
import { OnboardingPage } from './pages/OnboardingPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import {
  appendGenuineObservation,
  buildGenuineSessionObservation,
  clearLearnerObservations,
  clearRecordedSessions,
  completeOnboarding,
  deleteRecordedSession,
  loadLearnerMemory,
  recordCompletedSession,
  resetLearnerMemory,
  updateLearnerProfile,
  type LearnerMemoryState,
} from './storage/learnerMemory.ts';
import type { AppRoute } from './types/navigation.ts';
import type { ControllerSnapshot } from './types/voice.ts';
import { CameraController, type CameraSnapshot } from './video/cameraController.ts';
import { ConversationController } from './voice/conversationController.ts';

export default function App() {
  const controllerRef = useRef<ConversationController | null>(null);
  const cameraRef = useRef<CameraController | null>(null);
  const activeCallProfileRef = useRef<LearnerProfile | null>(null);
  const recordedCallStartRef = useRef<number | null>(null);

  const [memory, setMemory] = useState<LearnerMemoryState>(() => loadLearnerMemory());
  const [route, setRoute] = useState<AppRoute>(() =>
    memory.onboardingCompleted ? 'home' : 'landing'
  );
  const [snapshot, setSnapshot] = useState<ControllerSnapshot>(() =>
    new ConversationController().getSnapshot()
  );
  const [cameraSnap, setCameraSnap] = useState<CameraSnapshot>(() =>
    new CameraController(null).getSnapshot()
  );

  useEffect(() => {
    const controller = new ConversationController();
    const camera = new CameraController();
    controllerRef.current = controller;
    cameraRef.current = camera;

    camera.setFrameHandler((base64Jpeg) => {
      controller.sendVideoFrame(base64Jpeg);
    });

    const unsubVoice = controller.subscribe(setSnapshot);
    const unsubCam = camera.subscribe(setCameraSnap);
    void controller.refreshHealth();

    return () => {
      unsubVoice();
      unsubCam();
      camera.dispose();
      controller.dispose();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
      if (cameraRef.current === camera) {
        cameraRef.current = null;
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

  // Ensure visual awareness frame sharing stops whenever a call ends or errors.
  useEffect(() => {
    if (!isCallActive && cameraSnap.visualAwareness) {
      cameraRef.current?.setVisualAwareness(false);
    }
  }, [isCallActive, cameraSnap.visualAwareness]);

  useEffect(() => {
    if (
      snapshot.state === 'ERROR' &&
      snapshot.callStartedAt &&
      recordedCallStartRef.current !== snapshot.callStartedAt
    ) {
      recordedCallStartRef.current = snapshot.callStartedAt;
      const callProfile = activeCallProfileRef.current ?? memory.profile;
      const endedAt = Date.now();
      const observation = buildGenuineSessionObservation(snapshot.transcripts, callProfile);
      setMemory((prev) => {
        let next = recordCompletedSession(prev, {
          startedAtMs: snapshot.callStartedAt!,
          endedAtMs: endedAt,
          profile: callProfile,
          transcripts: snapshot.transcripts,
          status: 'error',
        });
        if (observation) {
          next = appendGenuineObservation(next, observation);
        }
        return next;
      });
      activeCallProfileRef.current = null;
    }
  }, [snapshot.state, snapshot.callStartedAt, snapshot.transcripts, memory.profile]);

  const handleStartCall = () => {
    if (isCallActive) {
      setRoute('live');
      return;
    }
    const callProfile = { ...memory.profile };
    activeCallProfileRef.current = callProfile;
    recordedCallStartRef.current = null;
    setRoute('live');
    void controllerRef.current?.startCall({
      profile: callProfile,
      observations: memory.observations,
    });
  };

  const handleEndCall = () => {
    const current = controllerRef.current?.getSnapshot() ?? snapshot;
    const callProfile = activeCallProfileRef.current ?? memory.profile;
    const startedAtMs = current.callStartedAt ?? Date.now();
    const endedAtMs = Date.now();

    cameraRef.current?.disableCamera();
    controllerRef.current?.endCall();
    activeCallProfileRef.current = null;

    if (recordedCallStartRef.current !== startedAtMs) {
      recordedCallStartRef.current = startedAtMs;
      const observation = buildGenuineSessionObservation(current.transcripts, callProfile);
      setMemory((prev) => {
        let next = recordCompletedSession(prev, {
          startedAtMs,
          endedAtMs,
          profile: callProfile,
          transcripts: current.transcripts,
          status: 'completed',
        });
        if (observation) {
          next = appendGenuineObservation(next, observation);
        }
        return next;
      });
    }
  };

  const activeTutor = getTutorProfile(
    (isCallActive && activeCallProfileRef.current ? activeCallProfileRef.current : memory.profile).tutorId
  );

  if (route === 'landing') {
    return (
      <LandingPage
        onboardingCompleted={memory.onboardingCompleted}
        onStartLearning={() => setRoute(memory.onboardingCompleted ? 'home' : 'onboarding')}
        onStartConversation={() => setRoute('live')}
        onOpenDashboard={() => setRoute('home')}
      />
    );
  }

  if (route === 'onboarding') {
    return (
      <OnboardingPage
        initialProfile={memory.profile}
        onComplete={(profile) => {
          setMemory((prev) => completeOnboarding(prev, profile));
          setRoute('home');
        }}
        onSkip={() => {
          setMemory((prev) => completeOnboarding(prev));
          setRoute('home');
        }}
      />
    );
  }

  return (
    <AppShell
      route={route}
      onNavigate={setRoute}
      isCallActive={isCallActive}
      callState={snapshot.state}
      activeTutorName={activeTutor.name}
      onEndCall={handleEndCall}
    >
      {route === 'home' && (
        <DashboardPage
          memory={memory}
          isCallActive={isCallActive}
          onNavigate={setRoute}
          onStartLiveCall={handleStartCall}
        />
      )}

      {route === 'live' && (
        <LiveRoomPage
          snapshot={snapshot}
          camera={cameraSnap}
          isCallActive={isCallActive}
          activeCallProfile={activeCallProfileRef.current}
          storedProfile={memory.profile}
          onStartCall={handleStartCall}
          onEndCall={handleEndCall}
          onToggleMute={() => controllerRef.current?.toggleMute()}
          onSendText={(text) => controllerRef.current?.sendTextMessage(text) ?? false}
          onEnableCamera={() => cameraRef.current?.enableCamera() ?? Promise.resolve(false)}
          onDisableCamera={() => cameraRef.current?.disableCamera()}
          onSwitchCamera={(id) => cameraRef.current?.switchCamera(id) ?? Promise.resolve(false)}
          onToggleVisualAwareness={(enabled) => cameraRef.current?.setVisualAwareness(enabled)}
          onAttachVideoElement={(el) => cameraRef.current?.attachVideoElement(el)}
          onSetSpeakerDevice={(id) => controllerRef.current?.setSpeakerSinkId(id) ?? Promise.resolve(false)}
          onUpdateProfile={(patch) => setMemory((prev) => updateLearnerProfile(prev, patch))}
          onCopyDiagnostics={() => controllerRef.current?.buildDiagnosticReport() ?? '{}'}
        />
      )}

      {route === 'roleplay' && <RoleplayStudioPage onStartLiveCall={() => setRoute('live')} />}
      {route === 'bridge' && <NativeBridgePage defaultLanguage={memory.profile.nativeLanguage} />}
      {route === 'grammar' && <GrammarStudioPage />}
      {route === 'vocabulary' && <VocabularyVaultPage />}
      {route === 'pronunciation' && <PronunciationLabPage />}
      {route === 'mistakes' && <MistakeMemoryPage />}
      {route === 'analytics' && <ProgressAnalyticsPage memory={memory} />}

      {route === 'history' && (
        <HistoryPage
          sessions={memory.sessions}
          onDeleteSession={(id) => setMemory((prev) => deleteRecordedSession(prev, id))}
          onClearAll={() => setMemory((prev) => clearRecordedSessions(prev))}
          onStartLiveCall={handleStartCall}
        />
      )}

      {route === 'settings' && (
        <SettingsPage
          memory={memory}
          isCallActive={isCallActive}
          onUpdateProfile={(patch) => setMemory((prev) => updateLearnerProfile(prev, patch))}
          onClearObservations={() => setMemory((prev) => clearLearnerObservations(prev))}
          onClearHistory={() => setMemory((prev) => clearRecordedSessions(prev))}
          onResetAll={() => setMemory(resetLearnerMemory())}
          onRerunOnboarding={() => setRoute('onboarding')}
        />
      )}
    </AppShell>
  );
}
