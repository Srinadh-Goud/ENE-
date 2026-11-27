import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getTutorProfile, type LearnerProfile } from '../shared/personalization.mjs';
import {
  clearRemoteSessions,
  deleteRemoteAccount,
  deleteRemoteSession,
  fetchRemoteProfile,
  fetchRemoteSessions,
  resolveAuthenticatedMemory,
  saveRemoteProfile,
  saveRemoteSession,
} from './auth/accountApi.ts';
import { AppShell } from './components/layout/AppShell.tsx';
import { supabase } from './lib/supabaseClient.ts';
import { AuthPage, type AuthViewMode } from './pages/AuthPage.tsx';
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
  createInitialMemoryState,
  deleteRecordedSession,
  loadLearnerMemory,
  recordCompletedSession,
  resetLearnerMemory,
  saveLearnerMemory,
  updateLearnerProfile,
  type LearnerMemoryState,
} from './storage/learnerMemory.ts';
import type { AppRoute } from './types/navigation.ts';
import type { ControllerSnapshot } from './types/voice.ts';
import { CameraController, type CameraSnapshot } from './video/cameraController.ts';
import { ConversationController } from './voice/conversationController.ts';

type AuthStatus = 'loading' | 'unauthenticated' | 'guest' | 'authenticated';

const GUEST_SESSION_KEY = 'ene2.guestModeActive';

function isProtectedRoute(route: AppRoute): boolean {
  return route !== 'landing' && route !== 'auth';
}

export default function App() {
  const controllerRef = useRef<ConversationController | null>(null);
  const cameraRef = useRef<CameraController | null>(null);
  const activeCallProfileRef = useRef<LearnerProfile | null>(null);
  const recordedCallStartRef = useRef<number | null>(null);

  const [authStatus, setAuthStatus] = useState<AuthStatus>(() =>
    supabase ? 'loading' : sessionStorage.getItem(GUEST_SESSION_KEY) === 'true' ? 'guest' : 'unauthenticated'
  );
  const [session, setSession] = useState<Session | null>(null);
  const [authViewMode, setAuthViewMode] = useState<AuthViewMode>('login');
  const [memory, setMemory] = useState<LearnerMemoryState>(() => loadLearnerMemory());
  const [route, setRoute] = useState<AppRoute>('landing');

  const [snapshot, setSnapshot] = useState<ControllerSnapshot>(() =>
    new ConversationController().getSnapshot()
  );
  const [cameraSnap, setCameraSnap] = useState<CameraSnapshot>(() =>
    new CameraController(null).getSnapshot()
  );

  // Initialize single root Voice & Camera controllers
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

  const hydrateAuthenticatedAccount = useCallback(async (nextSession: Session) => {
    const guestLocal = loadLearnerMemory();
    const preferredHint =
      (nextSession.user.user_metadata?.preferred_name as string | undefined) ||
      (nextSession.user.user_metadata?.full_name as string | undefined) ||
      '';

    try {
      const [remoteProfile, remoteSessions] = await Promise.all([
        fetchRemoteProfile(nextSession.access_token).catch(() => null),
        fetchRemoteSessions(nextSession.access_token).catch(() => []),
      ]);

      const { memory: resolved, shouldSyncCarryover } = resolveAuthenticatedMemory(
        guestLocal,
        remoteProfile,
        remoteSessions,
        preferredHint
      );

      setMemory(resolved);
      if (shouldSyncCarryover) {
        void saveRemoteProfile(nextSession.access_token, resolved).catch(() => undefined);
      }

      sessionStorage.removeItem(GUEST_SESSION_KEY);
      setAuthStatus('authenticated');
      setRoute((prev) => {
        if (prev === 'auth' || prev === 'landing') {
          return resolved.onboardingCompleted ? 'home' : 'onboarding';
        }
        return prev;
      });
    } catch {
      setAuthStatus('authenticated');
      setRoute((prev) => (prev === 'auth' ? 'home' : prev));
    }
  }, []);

  // Subscribe to official Supabase Auth state changes
  useEffect(() => {
    if (!supabase) return;

    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const existing = data.session;
      setSession(existing);
      if (existing) {
        void hydrateAuthenticatedAccount(existing);
      } else {
        const isGuest = sessionStorage.getItem(GUEST_SESSION_KEY) === 'true';
        setAuthStatus(isGuest ? 'guest' : 'unauthenticated');
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);

      if (event === 'PASSWORD_RECOVERY') {
        setAuthViewMode('reset');
        setRoute('auth');
        return;
      }

      if (event === 'SIGNED_OUT' || !nextSession) {
        cameraRef.current?.disableCamera();
        controllerRef.current?.endCall();
        const isGuest = sessionStorage.getItem(GUEST_SESSION_KEY) === 'true';
        setAuthStatus(isGuest ? 'guest' : 'unauthenticated');
        if (!isGuest) {
          setMemory(createInitialMemoryState());
          setRoute((prev) => (isProtectedRoute(prev) ? 'auth' : prev));
        }
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void hydrateAuthenticatedAccount(nextSession);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [hydrateAuthenticatedAccount]);

  const isCallActive =
    snapshot.state === 'CONNECTING' ||
    snapshot.state === 'READY' ||
    snapshot.state === 'GREETING' ||
    snapshot.state === 'LISTENING' ||
    snapshot.state === 'THINKING' ||
    snapshot.state === 'SPEAKING' ||
    snapshot.state === 'INTERRUPTED';

  useEffect(() => {
    if (!isCallActive && cameraSnap.visualAwareness) {
      cameraRef.current?.setVisualAwareness(false);
    }
  }, [isCallActive, cameraSnap.visualAwareness]);

  const persistCompletedSession = useCallback(
    (params: {
      startedAtMs: number;
      endedAtMs: number;
      callProfile: LearnerProfile;
      transcripts: ControllerSnapshot['transcripts'];
      status: 'completed' | 'error';
    }) => {
      const storage = authStatus === 'guest' ? window.localStorage : null;
      setMemory((prev) => {
        const observation = buildGenuineSessionObservation(
          params.transcripts,
          params.callProfile,
          prev.transcriptConsent
        );
        let next = recordCompletedSession(
          prev,
          {
            startedAtMs: params.startedAtMs,
            endedAtMs: params.endedAtMs,
            profile: params.callProfile,
            transcripts: params.transcripts,
            status: params.status,
          },
          storage
        );
        if (observation) {
          next = appendGenuineObservation(next, observation, storage);
        }

        if (authStatus === 'authenticated' && session?.access_token) {
          const newest = next.sessions[0];
          if (newest && newest.id === `sess-${params.startedAtMs}`) {
            void saveRemoteSession(session.access_token, newest, {
              saveTranscripts: next.transcriptConsent,
              observation,
            }).catch(() => undefined);
          }
          if (observation) {
            void saveRemoteProfile(session.access_token, next).catch(() => undefined);
          }
        }
        return next;
      });
    },
    [authStatus, session?.access_token]
  );

  useEffect(() => {
    if (
      snapshot.state === 'ERROR' &&
      snapshot.callStartedAt &&
      recordedCallStartRef.current !== snapshot.callStartedAt
    ) {
      recordedCallStartRef.current = snapshot.callStartedAt;
      const callProfile = activeCallProfileRef.current ?? memory.profile;
      persistCompletedSession({
        startedAtMs: snapshot.callStartedAt,
        endedAtMs: Date.now(),
        callProfile,
        transcripts: snapshot.transcripts,
        status: 'error',
      });
      activeCallProfileRef.current = null;
    }
  }, [snapshot.state, snapshot.callStartedAt, snapshot.transcripts, memory.profile, persistCompletedSession]);

  const syncMemoryUpdate = (updater: (prev: LearnerMemoryState) => LearnerMemoryState) => {
    setMemory((prev) => {
      const storage = authStatus === 'guest' ? window.localStorage : null;
      const next = updater(prev);
      if (storage) {
        saveLearnerMemory(next, storage);
      }
      if (authStatus === 'authenticated' && session?.access_token) {
        void saveRemoteProfile(session.access_token, next).catch(() => undefined);
      }
      return next;
    });
  };

  const handleEnterGuestMode = (targetRoute: AppRoute = 'home') => {
    sessionStorage.setItem(GUEST_SESSION_KEY, 'true');
    setAuthStatus('guest');
    setMemory(loadLearnerMemory());
    setRoute(targetRoute);
  };

  const handleStartCall = (options?: { requireMic?: boolean }) => {
    if (authStatus === 'unauthenticated') {
      setAuthViewMode('login');
      setRoute('auth');
      return;
    }
    if (isCallActive) {
      setRoute('live');
      return;
    }
    const callProfile = { ...memory.profile };
    activeCallProfileRef.current = callProfile;
    recordedCallStartRef.current = null;
    setRoute('live');
    void controllerRef.current?.startCall(
      {
        profile: callProfile,
        observations: memory.observations,
      },
      authStatus === 'authenticated' && session?.access_token
        ? { mode: 'authenticated', authToken: session.access_token }
        : { mode: 'guest' },
      options
    );
  };

  const handleEndCall = () => {
    const current = controllerRef.current?.getSnapshot() ?? snapshot;
    const callProfile = activeCallProfileRef.current ?? memory.profile;
    const startedAtMs = current.callStartedAt ?? Date.now();

    cameraRef.current?.disableCamera();
    controllerRef.current?.endCall();
    activeCallProfileRef.current = null;

    if (recordedCallStartRef.current !== startedAtMs) {
      recordedCallStartRef.current = startedAtMs;
      persistCompletedSession({
        startedAtMs,
        endedAtMs: Date.now(),
        callProfile,
        transcripts: current.transcripts,
        status: 'completed',
      });
    }
  };

  const handleSignOut = async () => {
    cameraRef.current?.disableCamera();
    controllerRef.current?.endCall();
    activeCallProfileRef.current = null;
    sessionStorage.removeItem(GUEST_SESSION_KEY);
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    setSession(null);
    setAuthStatus('unauthenticated');
    setMemory(createInitialMemoryState());
    setAuthViewMode('login');
    setRoute('auth');
  };

  const handleDeleteAccount = async (): Promise<string | null> => {
    cameraRef.current?.disableCamera();
    controllerRef.current?.endCall();
    activeCallProfileRef.current = null;
    if (!session?.access_token) return null;
    try {
      const res = await deleteRemoteAccount(session.access_token);
      resetLearnerMemory();
      sessionStorage.removeItem(GUEST_SESSION_KEY);
      if (supabase) {
        await supabase.auth.signOut().catch(() => undefined);
      }
      setSession(null);
      setAuthStatus('unauthenticated');
      setMemory(createInitialMemoryState());
      setRoute('landing');
      return res.message;
    } catch (err) {
      return err instanceof Error ? err.message : 'Account deletion failed.';
    }
  };

  const handleNavigate = (nextRoute: AppRoute) => {
    if (isProtectedRoute(nextRoute) && authStatus === 'unauthenticated') {
      setAuthViewMode('login');
      setRoute('auth');
      return;
    }
    setRoute(nextRoute);
  };

  if (authStatus === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F9F7F3] text-sm text-[#657080]">
        Restoring your ENE session...
      </div>
    );
  }

  if (route === 'landing') {
    return (
      <LandingPage
        onboardingCompleted={memory.onboardingCompleted}
        isAuthenticated={authStatus === 'authenticated'}
        onStartLearning={() => {
          if (authStatus === 'authenticated') {
            setRoute(memory.onboardingCompleted ? 'home' : 'onboarding');
          } else if (authStatus === 'guest') {
            setRoute('onboarding');
          } else {
            setAuthViewMode('register');
            setRoute('auth');
          }
        }}
        onStartConversation={() => {
          if (authStatus === 'authenticated' || authStatus === 'guest') {
            setRoute('live');
          } else {
            setAuthViewMode('login');
            setRoute('auth');
          }
        }}
        onOpenDashboard={() => handleNavigate('home')}
        onOpenAuth={() => {
          setAuthViewMode('login');
          setRoute('auth');
        }}
      />
    );
  }

  if (route === 'auth' || (isProtectedRoute(route) && authStatus === 'unauthenticated')) {
    return (
      <AuthPage
        initialMode={authViewMode}
        onContinueAsGuest={() => handleEnterGuestMode('home')}
        onBackToLanding={() => setRoute('landing')}
        onPasswordResetComplete={() => {
          setAuthViewMode('login');
          setRoute('home');
        }}
      />
    );
  }

  if (route === 'onboarding') {
    return (
      <OnboardingPage
        initialProfile={memory.profile}
        onComplete={(profile) => {
          syncMemoryUpdate((prev) => completeOnboarding(prev, profile, null));
          setRoute('home');
        }}
        onSkip={() => {
          syncMemoryUpdate((prev) => completeOnboarding(prev, undefined, null));
          setRoute('home');
        }}
      />
    );
  }

  const activeTutor = getTutorProfile(
    (isCallActive && activeCallProfileRef.current ? activeCallProfileRef.current : memory.profile)
      .tutorId
  );

  const authMode: 'guest' | 'authenticated' =
    authStatus === 'authenticated' ? 'authenticated' : 'guest';

  return (
    <AppShell
      route={route}
      onNavigate={handleNavigate}
      isCallActive={isCallActive}
      callState={snapshot.state}
      activeTutorName={activeTutor.name}
      onEndCall={handleEndCall}
      authMode={authMode}
      userEmail={session?.user?.email ?? null}
      onSignOut={() => void handleSignOut()}
      onOpenAuth={() => {
        setAuthViewMode('register');
        setRoute('auth');
      }}
    >
      {route === 'home' && (
        <DashboardPage
          memory={memory}
          isCallActive={isCallActive}
          onNavigate={handleNavigate}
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
          onEnableMicrophone={() => controllerRef.current?.enableMicrophone() ?? Promise.resolve(false)}
          onSendText={(text) => controllerRef.current?.sendTextMessage(text) ?? false}
          onEnableCamera={() => cameraRef.current?.enableCamera() ?? Promise.resolve(false)}
          onDisableCamera={() => cameraRef.current?.disableCamera()}
          onSwitchCamera={(id) => cameraRef.current?.switchCamera(id) ?? Promise.resolve(false)}
          onToggleVisualAwareness={(enabled) => cameraRef.current?.setVisualAwareness(enabled)}
          onAttachVideoElement={(el) => cameraRef.current?.attachVideoElement(el)}
          onSetSpeakerDevice={(id) => controllerRef.current?.setSpeakerSinkId(id) ?? Promise.resolve(false)}
          onUpdateProfile={(patch) => syncMemoryUpdate((prev) => updateLearnerProfile(prev, patch, null))}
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
          onDeleteSession={(id) => {
            syncMemoryUpdate((prev) => deleteRecordedSession(prev, id, null));
            if (authMode === 'authenticated' && session?.access_token) {
              void deleteRemoteSession(session.access_token, id).catch(() => undefined);
            }
          }}
          onClearAll={() => {
            syncMemoryUpdate((prev) => clearRecordedSessions(prev, null));
            if (authMode === 'authenticated' && session?.access_token) {
              void clearRemoteSessions(session.access_token).catch(() => undefined);
            }
          }}
          onStartLiveCall={handleStartCall}
        />
      )}

      {route === 'settings' && (
        <SettingsPage
          memory={memory}
          isCallActive={isCallActive}
          authMode={authMode}
          userEmail={session?.user?.email ?? null}
          emailConfirmed={Boolean(session?.user?.email_confirmed_at)}
          onUpdateProfile={(patch) => syncMemoryUpdate((prev) => updateLearnerProfile(prev, patch, null))}
          onToggleTranscriptConsent={(consent) =>
            syncMemoryUpdate((prev) => ({ ...prev, transcriptConsent: consent }))
          }
          onToggleStudyConsent={(consent) =>
            syncMemoryUpdate((prev) => ({ ...prev, studyConsent: consent }))
          }
          onClearObservations={() => syncMemoryUpdate((prev) => clearLearnerObservations(prev, null))}
          onClearHistory={() => {
            syncMemoryUpdate((prev) => clearRecordedSessions(prev, null));
            if (authMode === 'authenticated' && session?.access_token) {
              void clearRemoteSessions(session.access_token).catch(() => undefined);
            }
          }}
          onResetAll={() => setMemory(resetLearnerMemory())}
          onRerunOnboarding={() => setRoute('onboarding')}
          onSignOut={() => void handleSignOut()}
          onOpenAuth={() => {
            setAuthViewMode('register');
            setRoute('auth');
          }}
          onDeleteAccount={handleDeleteAccount}
        />
      )}
    </AppShell>
  );
}
