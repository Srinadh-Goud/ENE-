import type { Session } from '@supabase/supabase-js';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  buildAdaptiveTutorMemorySummary,
  createInitialLearningMemoryState,
  ingestPhaseE2FeedbackIntoLearningMemory,
  recordGrammarPracticeAttempt,
  scheduleVocabularyReview,
  upsertVocabularyRecord,
} from '../shared/learningMemory.mjs';
import {
  getPathwayById,
  type RoleplayRuntimeContext,
  type RoleplayScenario,
} from '../shared/roleplayAndAdaptive.mjs';
import { getTutorProfile, type LearnerProfile } from '../shared/personalization.mjs';
import {
  clearRemoteAdaptiveState,
  clearRemoteLearningState,
  clearRemotePracticeState,
  clearRemoteSessions,
  deleteRemoteAccount,
  deleteRemoteSession,
  fetchRemoteAdaptiveState,
  fetchRemoteLearningState,
  fetchRemotePracticeState,
  fetchRemoteProfile,
  fetchRemoteSessions,
  resolveAuthenticatedMemory,
  saveRemoteAdaptiveState,
  saveRemoteLearningState,
  saveRemotePracticeState,
  saveRemoteProfile,
  saveRemoteSession,
} from './auth/accountApi.ts';
import { AppShell } from './components/layout/AppShell.tsx';
import { supabase } from './lib/supabaseClient.ts';
import { AuthPage, type AuthViewMode } from './pages/AuthPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LiveRoomPage } from './pages/LiveRoomPage.tsx';
import { OnboardingPage } from './pages/OnboardingPage.tsx';
import {
  clearLocalLearningMemory,
  loadLocalLearningMemory,
  saveLocalLearningMemory,
} from './learning/learningStorage.ts';
import type { LearningMemoryState } from './learning/types.ts';
import {
  appendBridgePracticeRecord,
  appendPronunciationAttempt,
  clearE4PracticeStorage,
  createInitialE4PracticeState,
  loadE4PracticeState,
  saveE4PracticeState,
} from './practice/practiceStorage.ts';
import type { BilingualModeId, E4PracticeMemoryState } from './practice/types.ts';
import {
  addCustomRoleplayScenario,
  attachFeedbackToRoleplaySession,
  clearE5AdaptiveStorage,
  createInitialE5AdaptiveState,
  loadE5AdaptiveState,
  saveE5AdaptiveState,
  toggleActivityCompletion,
  upsertRoleplaySessionRecord,
} from './roleplay/adaptiveStorage.ts';
import type { E5AdaptiveMemoryState } from './roleplay/types.ts';
import {
  fetchRemoteResearchDashboard,
  fetchRemoteResearchStatus,
  saveRemoteResearchParticipant,
} from './research/researchClient.ts';
import {
  clearResearchLabStorage,
  createInitialResearchLabStore,
  loadResearchLabStore,
  saveResearchLabStore,
  type LocalResearchLabStore,
} from './research/researchStorage.ts';

const GrammarStudioPage = lazy(() =>
  import('./pages/GrammarStudioPage.tsx').then((m) => ({ default: m.GrammarStudioPage }))
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage.tsx').then((m) => ({ default: m.HistoryPage }))
);
const MistakeMemoryPage = lazy(() =>
  import('./pages/MistakeMemoryPage.tsx').then((m) => ({ default: m.MistakeMemoryPage }))
);
const NativeBridgePage = lazy(() =>
  import('./pages/NativeBridgePage.tsx').then((m) => ({ default: m.NativeBridgePage }))
);
const ProgressAnalyticsPage = lazy(() =>
  import('./pages/ProgressAnalyticsPage.tsx').then((m) => ({ default: m.ProgressAnalyticsPage }))
);
const PronunciationLabPage = lazy(() =>
  import('./pages/PronunciationLabPage.tsx').then((m) => ({ default: m.PronunciationLabPage }))
);
const ResearchLabPage = lazy(() =>
  import('./pages/ResearchLabPage.tsx').then((m) => ({ default: m.ResearchLabPage }))
);
const RoleplayStudioPage = lazy(() =>
  import('./pages/RoleplayStudioPage.tsx').then((m) => ({ default: m.RoleplayStudioPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage.tsx').then((m) => ({ default: m.SettingsPage }))
);
const VocabularyVaultPage = lazy(() =>
  import('./pages/VocabularyVaultPage.tsx').then((m) => ({ default: m.VocabularyVaultPage }))
);
import {
  appendGenuineObservation,
  attachFeedbackToSession,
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
import type { InteractionModality, SessionAnalyticsRecord } from './analytics/types.ts';
import { requestSessionEducationalFeedback } from './feedback/analysisClient.ts';
import type { SessionFeedbackRecord } from './feedback/types.ts';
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
  const activeRoleplayRef = useRef<RoleplayRuntimeContext | null>(null);
  const activeRoleplayModalityRef = useRef<InteractionModality>('voice');
  const recordedCallStartRef = useRef<number | null>(null);

  const [authStatus, setAuthStatus] = useState<AuthStatus>(() =>
    supabase ? 'loading' : sessionStorage.getItem(GUEST_SESSION_KEY) === 'true' ? 'guest' : 'unauthenticated'
  );
  const [session, setSession] = useState<Session | null>(null);
  const [authViewMode, setAuthViewMode] = useState<AuthViewMode>('login');
  const [memory, setMemory] = useState<LearnerMemoryState>(() => loadLearnerMemory());
  const [learningMemory, setLearningMemory] = useState<LearningMemoryState>(() =>
    loadLocalLearningMemory()
  );
  const [e4PracticeMemory, setE4PracticeMemory] = useState<E4PracticeMemoryState>(() =>
    loadE4PracticeState()
  );
  const [e5AdaptiveMemory, setE5AdaptiveMemory] = useState<E5AdaptiveMemoryState>(() =>
    loadE5AdaptiveState()
  );
  const [researchStore, setResearchStore] = useState<LocalResearchLabStore>(() =>
    loadResearchLabStore()
  );
  const [isAuthorizedResearcher, setIsAuthorizedResearcher] = useState(false);
  const [grammarFocusTopicId, setGrammarFocusTopicId] = useState<string | null>(null);
  const [roleplayFocusScenarioId, setRoleplayFocusScenarioId] = useState<string | null>(null);
  const [route, setRoute] = useState<AppRoute>('landing');

  const [snapshot, setSnapshot] = useState<ControllerSnapshot>(() =>
    new ConversationController().getSnapshot()
  );
  const [cameraSnap, setCameraSnap] = useState<CameraSnapshot>(() =>
    new CameraController(null).getSnapshot()
  );
  const [latestSessionAnalytics, setLatestSessionAnalytics] = useState<{
    record: SessionAnalyticsRecord;
    cloudSynced: boolean;
    ephemeralOnly: boolean;
  } | null>(null);
  const [latestSessionFeedback, setLatestSessionFeedback] = useState<{
    sessionId: string;
    record: SessionFeedbackRecord | null;
    loading: boolean;
    error: string | null;
    cloudSynced: boolean;
    ephemeralOnly: boolean;
  } | null>(null);
  const [analyzingHistoryIds, setAnalyzingHistoryIds] = useState<Record<string, boolean>>({});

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
      const [remoteProfile, remoteSessions, remoteLearning, remotePractice, remoteAdaptive] = await Promise.all([
        fetchRemoteProfile(nextSession.access_token).catch(() => null),
        fetchRemoteSessions(nextSession.access_token).catch(() => []),
        fetchRemoteLearningState(nextSession.access_token).catch(() => ({
          cloudReady: false,
          state: null,
        })),
        fetchRemotePracticeState(nextSession.access_token).catch(() => ({
          cloudReady: false,
          state: null,
        })),
        fetchRemoteAdaptiveState(nextSession.access_token).catch(() => ({
          cloudReady: false,
          state: null,
        })),
      ]);

      const { memory: resolved, shouldSyncCarryover } = resolveAuthenticatedMemory(
        guestLocal,
        remoteProfile,
        remoteSessions,
        preferredHint
      );

      if (remoteLearning.cloudReady && remoteLearning.state) {
        setLearningMemory(remoteLearning.state);
        if (typeof remoteLearning.educationalMemoryConsent === 'boolean') {
          resolved.educationalMemoryConsent = remoteLearning.educationalMemoryConsent;
        }
      } else {
        setLearningMemory(createInitialLearningMemoryState());
      }

      if (remotePractice.cloudReady && remotePractice.state) {
        setE4PracticeMemory(remotePractice.state);
      } else {
        setE4PracticeMemory(createInitialE4PracticeState());
      }

      if (remoteAdaptive.cloudReady && remoteAdaptive.state) {
        setE5AdaptiveMemory(remoteAdaptive.state);
      } else {
        setE5AdaptiveMemory(createInitialE5AdaptiveState());
      }

      const remoteResearch = await fetchRemoteResearchStatus(nextSession.access_token).catch(
        () => null
      );
      if (remoteResearch) {
        setIsAuthorizedResearcher(Boolean(remoteResearch.isResearcher));
        if (remoteResearch.isResearcher) {
          const dash = await fetchRemoteResearchDashboard(nextSession.access_token).catch(
            () => null
          );
          if (dash?.cloudReady) {
            setResearchStore({
              version: 1,
              config: dash.config,
              activeParticipantCode: remoteResearch.participant?.participantCode ?? null,
              participants: dash.participants,
              updatedAt: new Date().toISOString(),
            });
          }
        } else if (remoteResearch.cloudReady) {
          setResearchStore({
            version: 1,
            config: remoteResearch.config,
            activeParticipantCode: remoteResearch.participant?.participantCode ?? null,
            participants: remoteResearch.participant ? [remoteResearch.participant] : [],
            updatedAt: new Date().toISOString(),
          });
        }
      } else {
        setIsAuthorizedResearcher(false);
      }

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

  const syncLearningUpdate = useCallback(
    (
      updater: (prev: LearningMemoryState) => LearningMemoryState,
      consentOverride?: boolean
    ) => {
      const consentEnabled = consentOverride ?? memory.educationalMemoryConsent;
      setLearningMemory((prev) => {
        const next = updater(prev);
        if (authStatus === 'guest' && consentEnabled) {
          saveLocalLearningMemory(next);
        }
        if (authStatus === 'authenticated' && session?.access_token) {
          void saveRemoteLearningState(session.access_token, {
            state: next,
            educationalMemoryConsent: consentEnabled,
          }).catch(() => undefined);
        }
        return next;
      });
    },
    [authStatus, session?.access_token, memory.educationalMemoryConsent]
  );

  const syncE4PracticeUpdate = useCallback(
    (
      updater: (prev: E4PracticeMemoryState) => E4PracticeMemoryState,
      consentOverride?: boolean
    ) => {
      const consentEnabled = consentOverride ?? memory.educationalMemoryConsent;
      setE4PracticeMemory((prev) => {
        const next = updater(prev);
        if (authStatus === 'guest' && consentEnabled) {
          saveE4PracticeState(next);
        }
        if (authStatus === 'authenticated' && session?.access_token) {
          void saveRemotePracticeState(session.access_token, {
            state: next,
            educationalMemoryConsent: consentEnabled,
          }).catch(() => undefined);
        }
        return next;
      });
    },
    [authStatus, session?.access_token, memory.educationalMemoryConsent]
  );

  const syncE5AdaptiveUpdate = useCallback(
    (
      updater: (prev: E5AdaptiveMemoryState) => E5AdaptiveMemoryState,
      consentOverride?: boolean
    ) => {
      const consentEnabled = consentOverride ?? memory.educationalMemoryConsent;
      setE5AdaptiveMemory((prev) => {
        const next = updater(prev);
        if (authStatus === 'guest' && consentEnabled) {
          saveE5AdaptiveState(next);
        }
        if (authStatus === 'authenticated' && session?.access_token) {
          void saveRemoteAdaptiveState(session.access_token, {
            state: next,
            educationalMemoryConsent: consentEnabled,
          }).catch(() => undefined);
        }
        return next;
      });
    },
    [authStatus, session?.access_token, memory.educationalMemoryConsent]
  );

  const runPostSessionAnalysis = useCallback(
    async (params: {
      sessionId: string;
      profile: LearnerProfile;
      transcripts: ControllerSnapshot['transcripts'];
      analytics: SessionAnalyticsRecord | null;
      roleplayContext?: RoleplayRuntimeContext | null;
      consent: {
        transcriptConsent: boolean;
        analyticsConsent: boolean;
        feedbackConsent: boolean;
        studyConsent: boolean;
      };
      participantId: string | null;
      isLatestCall: boolean;
    }) => {
      const hasUserWords = params.transcripts.some(
        (t) => t.role === 'user' && t.text.trim().split(/\s+/).filter(Boolean).length >= 2
      );
      if (!hasUserWords) return;

      if (params.isLatestCall) {
        setLatestSessionFeedback({
          sessionId: params.sessionId,
          record: null,
          loading: true,
          error: null,
          cloudSynced: false,
          ephemeralOnly: !params.consent.feedbackConsent || !params.consent.transcriptConsent,
        });
      } else {
        setAnalyzingHistoryIds((prev) => ({ ...prev, [params.sessionId]: true }));
      }

      try {
        const res = await requestSessionEducationalFeedback({
          sessionId: params.sessionId,
          participantId: params.participantId,
          profile: params.profile,
          transcripts: params.transcripts,
          analytics: params.analytics,
          roleplayContext: params.roleplayContext ?? null,
          consent: params.consent,
          accessToken: authStatus === 'authenticated' ? session?.access_token : null,
        });

        const ephemeralOnly = !params.consent.feedbackConsent || !params.consent.transcriptConsent;
        if (!ephemeralOnly && res.feedback.analysisStatus === 'completed') {
          const storage = authStatus === 'guest' ? window.localStorage : null;
          setMemory((prev) =>
            attachFeedbackToSession(
              prev,
              params.sessionId,
              res.feedback,
              res.feedbackPersisted,
              storage
            )
          );
          if (memory.educationalMemoryConsent) {
            syncLearningUpdate((cur) =>
              ingestPhaseE2FeedbackIntoLearningMemory(cur, res.feedback, {
                educationalMemoryConsent: true,
                transcriptConsent: params.consent.transcriptConsent,
              })
            );
            if (params.roleplayContext) {
              syncE5AdaptiveUpdate((cur) =>
                attachFeedbackToRoleplaySession(cur, params.sessionId, res.feedback)
              );
            }
          }
        }

        if (params.isLatestCall) {
          setLatestSessionFeedback({
            sessionId: params.sessionId,
            record: res.feedback,
            loading: false,
            error: null,
            cloudSynced: res.feedbackPersisted,
            ephemeralOnly,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Educational analysis failed.';
        if (params.isLatestCall) {
          setLatestSessionFeedback((cur) =>
            cur && cur.sessionId === params.sessionId
              ? { ...cur, loading: false, error: msg }
              : {
                  sessionId: params.sessionId,
                  record: null,
                  loading: false,
                  error: msg,
                  cloudSynced: false,
                  ephemeralOnly: true,
                }
          );
        }
      } finally {
        if (!params.isLatestCall) {
          setAnalyzingHistoryIds((prev) => {
            const next = { ...prev };
            delete next[params.sessionId];
            return next;
          });
        }
      }
    },
    [
      authStatus,
      session?.access_token,
      memory.educationalMemoryConsent,
      syncLearningUpdate,
      syncE5AdaptiveUpdate,
    ]
  );

  const persistCompletedSession = useCallback(
    (params: {
      startedAtMs: number;
      endedAtMs: number;
      callProfile: LearnerProfile;
      transcripts: ControllerSnapshot['transcripts'];
      status: 'completed' | 'error';
      analytics?: SessionAnalyticsRecord | null;
      roleplayContext?: RoleplayRuntimeContext | null;
      roleplayModality?: InteractionModality;
    }) => {
      const storage = authStatus === 'guest' ? window.localStorage : null;
      const analyticsRecord = params.analytics ?? null;
      const sessionId = `sess-${params.startedAtMs}`;
      const rpCtx = params.roleplayContext ?? null;
      const durationSeconds = Math.max(0, Math.round((params.endedAtMs - params.startedAtMs) / 1000));

      let snapshotConsent = {
        transcriptConsent: memory.transcriptConsent,
        analyticsConsent: memory.analyticsConsent,
        feedbackConsent: memory.feedbackConsent,
        studyConsent: memory.studyConsent,
      };
      let snapshotParticipantId = memory.participantId;

      setMemory((prev) => {
        snapshotConsent = {
          transcriptConsent: prev.transcriptConsent,
          analyticsConsent: prev.analyticsConsent,
          feedbackConsent: prev.feedbackConsent,
          studyConsent: prev.studyConsent,
        };
        snapshotParticipantId = prev.participantId;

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
            analytics: analyticsRecord,
            roleplayContext: rpCtx
              ? {
                  scenarioId: rpCtx.scenarioId,
                  scenarioTitle: rpCtx.title,
                  category: rpCtx.category,
                  difficulty: rpCtx.difficulty,
                  objectives: rpCtx.objectives,
                }
              : null,
          },
          storage
        );
        if (observation) {
          next = appendGenuineObservation(next, observation, storage);
        }

        if (rpCtx && prev.educationalMemoryConsent) {
          syncE5AdaptiveUpdate((cur) =>
            upsertRoleplaySessionRecord(cur, {
              id: sessionId,
              scenarioId: rpCtx.scenarioId,
              scenarioTitle: rpCtx.title,
              category: rpCtx.category,
              difficulty: rpCtx.difficulty,
              interactionModality:
                analyticsRecord?.interactionMode ?? params.roleplayModality ?? 'voice',
              durationSeconds,
              objectives: rpCtx.objectives,
              feedbackAvailable: false,
              analytics: prev.analyticsConsent ? analyticsRecord : null,
              feedback: null,
              completedAt: new Date(params.endedAtMs).toISOString(),
            })
          );
        }

        if (analyticsRecord) {
          setLatestSessionAnalytics({
            record: analyticsRecord,
            cloudSynced: false,
            ephemeralOnly: !next.analyticsConsent,
          });
        }

        if (authStatus === 'authenticated' && session?.access_token) {
          const newest = next.sessions[0];
          if (newest && newest.id === sessionId) {
            void saveRemoteSession(session.access_token, newest, {
              saveTranscripts: next.transcriptConsent,
              saveAnalytics: next.analyticsConsent,
              saveFeedback: next.feedbackConsent,
              observation,
            })
              .then((res) => {
                if (res?.analyticsPersisted) {
                  setLatestSessionAnalytics((cur) =>
                    cur && cur.record.sessionId === analyticsRecord?.sessionId
                      ? { ...cur, cloudSynced: true }
                      : cur
                  );
                }
                void runPostSessionAnalysis({
                  sessionId,
                  profile: params.callProfile,
                  transcripts: params.transcripts,
                  analytics: analyticsRecord,
                  roleplayContext: rpCtx,
                  consent: snapshotConsent,
                  participantId: snapshotParticipantId,
                  isLatestCall: true,
                });
              })
              .catch(() => {
                void runPostSessionAnalysis({
                  sessionId,
                  profile: params.callProfile,
                  transcripts: params.transcripts,
                  analytics: analyticsRecord,
                  roleplayContext: rpCtx,
                  consent: snapshotConsent,
                  participantId: snapshotParticipantId,
                  isLatestCall: true,
                });
              });
          }
          if (observation) {
            void saveRemoteProfile(session.access_token, next).catch(() => undefined);
          }
        } else {
          void runPostSessionAnalysis({
            sessionId,
            profile: params.callProfile,
            transcripts: params.transcripts,
            analytics: analyticsRecord,
            roleplayContext: rpCtx,
            consent: snapshotConsent,
            participantId: snapshotParticipantId,
            isLatestCall: true,
          });
        }
        return next;
      });
    },
    [
      authStatus,
      session?.access_token,
      memory.transcriptConsent,
      memory.analyticsConsent,
      memory.feedbackConsent,
      memory.studyConsent,
      memory.participantId,
      runPostSessionAnalysis,
      syncE5AdaptiveUpdate,
    ]
  );

  useEffect(() => {
    if (
      snapshot.state === 'ERROR' &&
      snapshot.callStartedAt &&
      recordedCallStartRef.current !== snapshot.callStartedAt
    ) {
      recordedCallStartRef.current = snapshot.callStartedAt;
      const callProfile = activeCallProfileRef.current ?? memory.profile;
      const endedAtMs = Date.now();
      const analytics =
        controllerRef.current?.finalizeAnalytics({
          tutorId: callProfile.tutorId,
          nativeLanguage: callProfile.nativeLanguage,
          participantId: memory.participantId,
          learnerIdPresent: authStatus === 'authenticated',
          transcriptConsent: memory.transcriptConsent,
          analyticsConsent: memory.analyticsConsent,
          studyConsent: memory.studyConsent,
          endedAtMs,
        }) ?? null;
      const roleplayCtx = activeRoleplayRef.current;
      const roleplayModality = activeRoleplayModalityRef.current;
      persistCompletedSession({
        startedAtMs: snapshot.callStartedAt,
        endedAtMs,
        callProfile,
        transcripts: snapshot.transcripts,
        status: 'error',
        analytics,
        roleplayContext: roleplayCtx,
        roleplayModality,
      });
      activeCallProfileRef.current = null;
      activeRoleplayRef.current = null;
    }
  }, [
    snapshot.state,
    snapshot.callStartedAt,
    snapshot.transcripts,
    memory.profile,
    memory.participantId,
    memory.transcriptConsent,
    memory.analyticsConsent,
    memory.studyConsent,
    authStatus,
    persistCompletedSession,
  ]);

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

  const syncResearchStoreUpdate = useCallback(
    (updater: (prev: LocalResearchLabStore) => LocalResearchLabStore) => {
      setResearchStore((prev) => {
        const next = updater(prev);
        if (authStatus === 'guest') {
          saveResearchLabStore(next);
        }
        if (authStatus === 'authenticated' && session?.access_token && next.activeParticipantCode) {
          const activeP = next.participants.find(
            (p) => p.participantCode === next.activeParticipantCode && !p.withdrawn
          );
          if (activeP) {
            void saveRemoteResearchParticipant(session.access_token, activeP).catch(() => undefined);
          }
        }
        return next;
      });
    },
    [authStatus, session?.access_token]
  );

  const handleEnterGuestMode = (targetRoute: AppRoute = 'home') => {
    sessionStorage.setItem(GUEST_SESSION_KEY, 'true');
    setAuthStatus('guest');
    setIsAuthorizedResearcher(false);
    setMemory(loadLearnerMemory());
    setLearningMemory(loadLocalLearningMemory());
    setE4PracticeMemory(loadE4PracticeState());
    setE5AdaptiveMemory(loadE5AdaptiveState());
    setResearchStore(loadResearchLabStore());
    setRoute(targetRoute);
  };

  const handleStartCall = (options?: {
    requireMic?: boolean;
    modality?: InteractionModality;
    videoActive?: boolean;
    roleplayContext?: RoleplayRuntimeContext | null;
  }) => {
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
    const roleplayCtx = options?.roleplayContext ?? null;
    const desiredModality: InteractionModality =
      options?.modality ?? (cameraSnap.status === 'active' ? 'video' : 'voice');
    activeCallProfileRef.current = callProfile;
    activeRoleplayRef.current = roleplayCtx;
    activeRoleplayModalityRef.current = desiredModality;
    recordedCallStartRef.current = null;
    setLatestSessionAnalytics(null);
    setLatestSessionFeedback(null);
    setRoute('live');
    const educationalMemory = buildAdaptiveTutorMemorySummary(learningMemory, {
      educationalMemoryConsent: memory.educationalMemoryConsent,
    });
    const activePathway = getPathwayById(e5AdaptiveMemory.selectedPathwayId);
    const adaptiveContext =
      memory.educationalMemoryConsent && activePathway
        ? {
            activePathwayTitle: activePathway.title,
            currentObjective: roleplayCtx?.learningObjective ?? callProfile.learningGoal,
          }
        : null;

    void controllerRef.current?.startCall(
      {
        profile: callProfile,
        observations: memory.observations,
        educationalMemory,
        roleplayContext: roleplayCtx,
        adaptiveContext,
      },
      authStatus === 'authenticated' && session?.access_token
        ? { mode: 'authenticated', authToken: session.access_token }
        : { mode: 'guest' },
      {
        requireMic: options?.requireMic ?? desiredModality !== 'text',
        modality: desiredModality,
        videoActive: options?.videoActive ?? cameraSnap.status === 'active',
      }
    );
  };

  const handleEndCall = () => {
    const current = controllerRef.current?.getSnapshot() ?? snapshot;
    const callProfile = activeCallProfileRef.current ?? memory.profile;
    const roleplayCtx = activeRoleplayRef.current;
    const roleplayModality = activeRoleplayModalityRef.current;
    const startedAtMs = current.callStartedAt ?? Date.now();
    const endedAtMs = Date.now();

    cameraRef.current?.disableCamera();
    controllerRef.current?.endCall();
    const endedSnapshot = controllerRef.current?.getSnapshot() ?? current;
    const analytics =
      controllerRef.current?.finalizeAnalytics({
        tutorId: callProfile.tutorId,
        nativeLanguage: callProfile.nativeLanguage,
        participantId: memory.participantId,
        learnerIdPresent: authStatus === 'authenticated',
        transcriptConsent: memory.transcriptConsent,
        analyticsConsent: memory.analyticsConsent,
        studyConsent: memory.studyConsent,
        endedAtMs,
      }) ?? null;
    activeCallProfileRef.current = null;
    activeRoleplayRef.current = null;

    if (recordedCallStartRef.current !== startedAtMs) {
      recordedCallStartRef.current = startedAtMs;
      persistCompletedSession({
        startedAtMs,
        endedAtMs,
        callProfile,
        transcripts: endedSnapshot.transcripts,
        status: 'completed',
        analytics,
        roleplayContext: roleplayCtx,
        roleplayModality,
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
    setLatestSessionAnalytics(null);
    setLatestSessionFeedback(null);
    setMemory(createInitialMemoryState());
    setLearningMemory(createInitialLearningMemoryState());
    setE4PracticeMemory(createInitialE4PracticeState());
    setE5AdaptiveMemory(createInitialE5AdaptiveState());
    setResearchStore(createInitialResearchLabStore());
    setIsAuthorizedResearcher(false);
    activeRoleplayRef.current = null;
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
      clearLocalLearningMemory();
      clearE4PracticeStorage();
      clearE5AdaptiveStorage();
      clearResearchLabStorage();
      sessionStorage.removeItem(GUEST_SESSION_KEY);
      if (supabase) {
        await supabase.auth.signOut().catch(() => undefined);
      }
      setSession(null);
      setAuthStatus('unauthenticated');
      setIsAuthorizedResearcher(false);
      setMemory(createInitialMemoryState());
      setLearningMemory(createInitialLearningMemoryState());
      setE4PracticeMemory(createInitialE4PracticeState());
      setE5AdaptiveMemory(createInitialE5AdaptiveState());
      setResearchStore(createInitialResearchLabStore());
      activeRoleplayRef.current = null;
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
          learningMemory={learningMemory}
          practiceMemory={e4PracticeMemory}
          adaptiveMemory={e5AdaptiveMemory}
          isCallActive={isCallActive}
          onNavigate={handleNavigate}
          onStartLiveCall={handleStartCall}
          onOpenGrammarTopic={(topicId) => {
            setGrammarFocusTopicId(topicId);
            handleNavigate('grammar');
          }}
          onOpenRoleplayScenario={(scenarioId) => {
            setRoleplayFocusScenarioId(scenarioId);
            handleNavigate('roleplay');
          }}
          onSelectPathway={(selectedPathwayId) =>
            syncE5AdaptiveUpdate((prev) => ({ ...prev, selectedPathwayId }))
          }
          onTogglePathwayActivity={(activityId) =>
            syncE5AdaptiveUpdate((prev) => toggleActivityCompletion(prev, activityId))
          }
          onApplyDifficultyOverride={(difficultyOverride) =>
            syncE5AdaptiveUpdate((prev) => ({ ...prev, difficultyOverride }))
          }
          onDismissRecommendation={(id) => {
            syncLearningUpdate((prev) => ({
              ...prev,
              dismissedRecommendationIds: [...prev.dismissedRecommendationIds, id],
            }));
            syncE5AdaptiveUpdate((prev) => ({
              ...prev,
              dismissedRecommendationIds: [...prev.dismissedRecommendationIds, id],
            }));
          }}
        />
      )}

      {route === 'live' && (
        <LiveRoomPage
          snapshot={snapshot}
          camera={cameraSnap}
          isCallActive={isCallActive}
          activeCallProfile={activeCallProfileRef.current}
          storedProfile={memory.profile}
          activeRoleplayContext={activeRoleplayRef.current}
          latestAnalytics={latestSessionAnalytics}
          latestFeedback={latestSessionFeedback}
          onRetryFeedback={() => {
            const latest = memory.sessions[0];
            if (!latest) return;
            void runPostSessionAnalysis({
              sessionId: latest.id,
              profile: memory.profile,
              transcripts: latest.transcripts.length > 0 ? latest.transcripts : snapshot.transcripts,
              analytics: latestSessionAnalytics?.record ?? latest.analytics ?? null,
              consent: {
                transcriptConsent: memory.transcriptConsent,
                analyticsConsent: memory.analyticsConsent,
                feedbackConsent: memory.feedbackConsent,
                studyConsent: memory.studyConsent,
              },
              participantId: memory.participantId,
              isLatestCall: true,
            });
          }}
          onDismissLatestAnalytics={() => setLatestSessionAnalytics(null)}
          onDismissLatestFeedback={() => setLatestSessionFeedback(null)}
          onSaveVocabWord={(vocab) =>
            syncLearningUpdate((prev) => ({
              ...prev,
              vocabulary: upsertVocabularyRecord(prev.vocabulary, {
                wordOrExpression: vocab.wordOrExpression,
                simpleMeaning: vocab.simpleMeaning,
                naturalExample: vocab.contextualExample,
                nativeLanguageMeaning: vocab.explanationNative,
                usageExplanation: vocab.appropriateUsage,
                sourceType: vocab.sourceType,
                sourceSessionId: latestSessionFeedback?.sessionId ?? null,
                proficiencyFit: vocab.proficiencyFit,
              }),
            }))
          }
          onAnalyticsModalityChange={(opts) => controllerRef.current?.setAnalyticsModality(opts)}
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

      <Suspense
        fallback={
          <div className="flex min-h-[260px] items-center justify-center text-sm text-[#657080]">
            Loading module...
          </div>
        }
      >

      {route === 'roleplay' && (
        <RoleplayStudioPage
          profile={memory.profile}
          learningMemory={learningMemory}
          adaptiveMemory={e5AdaptiveMemory}
          initialScenarioId={roleplayFocusScenarioId}
          isCallActive={isCallActive}
          educationalMemoryConsent={memory.educationalMemoryConsent}
          accessToken={authMode === 'authenticated' ? session?.access_token : null}
          onUpdateProfile={(patch) => syncMemoryUpdate((prev) => updateLearnerProfile(prev, patch, null))}
          onSetDifficultyOverride={(difficultyOverride) =>
            syncE5AdaptiveUpdate((prev) => ({ ...prev, difficultyOverride }))
          }
          onSaveCustomScenario={(scenario: RoleplayScenario) =>
            syncE5AdaptiveUpdate((prev) => addCustomRoleplayScenario(prev, scenario))
          }
          onClearRoleplayHistory={() => {
            syncE5AdaptiveUpdate((prev) => ({ ...prev, roleplaySessions: [] }));
            if (authMode === 'authenticated' && session?.access_token) {
              void clearRemoteAdaptiveState(session.access_token, 'roleplays').catch(() => undefined);
            }
          }}
          onSaveVocabWord={(vocab, sessId) =>
            syncLearningUpdate((prev) => ({
              ...prev,
              vocabulary: upsertVocabularyRecord(prev.vocabulary, {
                wordOrExpression: vocab.wordOrExpression,
                simpleMeaning: vocab.simpleMeaning,
                naturalExample: vocab.contextualExample,
                nativeLanguageMeaning: vocab.explanationNative,
                usageExplanation: vocab.appropriateUsage,
                sourceType: vocab.sourceType,
                sourceSessionId: sessId,
                proficiencyFit: vocab.proficiencyFit,
              }),
            }))
          }
          onStartRoleplay={({ roleplayContext, modality }) =>
            handleStartCall({
              modality,
              requireMic: modality !== 'text',
              videoActive: modality === 'video' || modality === 'multimodal',
              roleplayContext,
            })
          }
        />
      )}
      {route === 'bridge' && (
        <NativeBridgePage
          profile={memory.profile}
          isCallActive={isCallActive}
          educationalMemoryConsent={memory.educationalMemoryConsent}
          bridgeRecords={e4PracticeMemory.bridgeHistory}
          savedVocabulary={learningMemory.vocabulary}
          accessToken={authMode === 'authenticated' ? session?.access_token : null}
          onChangeBilingualMode={(bilingualMode: BilingualModeId) =>
            syncMemoryUpdate((prev) => updateLearnerProfile(prev, { bilingualMode }, null))
          }
          onSaveVocabularyWord={(vocab) =>
            syncLearningUpdate((prev) => ({
              ...prev,
              vocabulary: upsertVocabularyRecord(prev.vocabulary, {
                wordOrExpression: vocab.wordOrExpression,
                simpleMeaning: vocab.simpleMeaning,
                naturalExample: vocab.naturalExample,
                nativeLanguageMeaning: vocab.nativeLanguageMeaning,
                usageExplanation: vocab.usageExplanation,
                category: vocab.category,
                sourceType: 'manual',
                proficiencyFit: memory.profile.englishLevel,
              }),
            }))
          }
          onSaveBridgeRecord={(record) =>
            syncE4PracticeUpdate((prev) => appendBridgePracticeRecord(prev, record))
          }
          onClearBridgeRecords={() => {
            syncE4PracticeUpdate((prev) => ({ ...prev, bridgeHistory: [] }));
            if (authMode === 'authenticated' && session?.access_token) {
              void clearRemotePracticeState(session.access_token, 'bridge').catch(() => undefined);
            }
          }}
        />
      )}
      {route === 'grammar' && (
        <GrammarStudioPage
          profile={memory.profile}
          learningMemory={learningMemory}
          initialTopicId={grammarFocusTopicId}
          accessToken={authMode === 'authenticated' ? session?.access_token : null}
          onRecordAttempt={(attempt) =>
            syncLearningUpdate((prev) => recordGrammarPracticeAttempt(prev, attempt))
          }
          onDismissRecommendation={(id) =>
            syncLearningUpdate((prev) => ({
              ...prev,
              dismissedRecommendationIds: [...prev.dismissedRecommendationIds, id],
            }))
          }
        />
      )}
      {route === 'vocabulary' && (
        <VocabularyVaultPage
          profile={memory.profile}
          vocabulary={learningMemory.vocabulary}
          isCallActive={isCallActive}
          onAddWord={(word) =>
            syncLearningUpdate((prev) => ({
              ...prev,
              vocabulary: upsertVocabularyRecord(prev.vocabulary, {
                ...word,
                sourceType: 'manual',
                proficiencyFit: memory.profile.englishLevel,
              }),
            }))
          }
          onReviewWord={(wordId, outcome) =>
            syncLearningUpdate((prev) => ({
              ...prev,
              vocabulary: prev.vocabulary.map((w) =>
                w.id === wordId ? scheduleVocabularyReview(w, outcome) : w
              ),
            }))
          }
          onRemoveWord={(wordId) =>
            syncLearningUpdate((prev) => ({
              ...prev,
              vocabulary: prev.vocabulary.filter((w) => w.id !== wordId),
            }))
          }
        />
      )}
      {route === 'pronunciation' && (
        <PronunciationLabPage
          profile={memory.profile}
          isCallActive={isCallActive}
          educationalMemoryConsent={memory.educationalMemoryConsent}
          vocabulary={learningMemory.vocabulary}
          recentMismatchWords={e4PracticeMemory.recognitionMismatches.map((m) => m.word)}
          attempts={e4PracticeMemory.pronunciationHistory}
          accessToken={authMode === 'authenticated' ? session?.access_token : null}
          onSaveAttempt={(attempt) =>
            syncE4PracticeUpdate((prev) => appendPronunciationAttempt(prev, attempt))
          }
          onClearAttempts={() => {
            syncE4PracticeUpdate((prev) => ({
              ...prev,
              pronunciationHistory: [],
              recognitionMismatches: [],
            }));
            if (authMode === 'authenticated' && session?.access_token) {
              void clearRemotePracticeState(session.access_token, 'pronunciation').catch(
                () => undefined
              );
            }
          }}
        />
      )}
      {route === 'mistakes' && (
        <MistakeMemoryPage
          mistakes={learningMemory.mistakes}
          educationalMemoryConsent={memory.educationalMemoryConsent}
          transcriptConsent={memory.transcriptConsent}
          adaptiveTutorMemory={buildAdaptiveTutorMemorySummary(learningMemory, {
            educationalMemoryConsent: memory.educationalMemoryConsent,
          })}
          onPracticeTopic={(topicId) => {
            setGrammarFocusTopicId(topicId);
            handleNavigate('grammar');
          }}
          onRemoveMistake={(mistakeId) =>
            syncLearningUpdate((prev) => ({
              ...prev,
              mistakes: prev.mistakes.filter((m) => m.id !== mistakeId),
            }))
          }
          onClearMistakes={() => {
            syncLearningUpdate((prev) => ({
              ...prev,
              mistakes: [],
              exerciseAttempts: [],
            }));
            if (authMode === 'authenticated' && session?.access_token) {
              void clearRemoteLearningState(session.access_token, 'mistakes').catch(() => undefined);
            }
          }}
          onToggleMemoryConsent={(enabled) => {
            syncMemoryUpdate((prev) => ({ ...prev, educationalMemoryConsent: enabled }));
            if (authMode === 'authenticated' && session?.access_token) {
              void saveRemoteLearningState(session.access_token, {
                state: learningMemory,
                educationalMemoryConsent: enabled,
              }).catch(() => undefined);
            }
          }}
        />
      )}
      {route === 'analytics' && (
        <ProgressAnalyticsPage
          memory={memory}
          learningMemory={learningMemory}
          practiceMemory={e4PracticeMemory}
          adaptiveMemory={e5AdaptiveMemory}
          authMode={authMode}
          onNavigate={handleNavigate}
          onOpenGrammarTopic={(topicId) => {
            setGrammarFocusTopicId(topicId);
            handleNavigate('grammar');
          }}
          onOpenRoleplayScenario={(scenarioId) => {
            setRoleplayFocusScenarioId(scenarioId);
            handleNavigate('roleplay');
          }}
          onDismissRecommendation={(id) => {
            syncLearningUpdate((prev) => ({
              ...prev,
              dismissedRecommendationIds: [...prev.dismissedRecommendationIds, id],
            }));
            syncE5AdaptiveUpdate((prev) => ({
              ...prev,
              dismissedRecommendationIds: [...prev.dismissedRecommendationIds, id],
            }));
          }}
          onSaveVocabWord={(vocab, sessId) =>
            syncLearningUpdate((prev) => ({
              ...prev,
              vocabulary: upsertVocabularyRecord(prev.vocabulary, {
                wordOrExpression: vocab.wordOrExpression,
                simpleMeaning: vocab.simpleMeaning,
                naturalExample: vocab.contextualExample,
                nativeLanguageMeaning: vocab.explanationNative,
                usageExplanation: vocab.appropriateUsage,
                sourceType: vocab.sourceType,
                sourceSessionId: sessId,
                proficiencyFit: vocab.proficiencyFit,
              }),
            }))
          }
        />
      )}

      {route === 'history' && (
        <HistoryPage
          sessions={memory.sessions}
          profile={memory.profile}
          consent={{
            transcriptConsent: memory.transcriptConsent,
            analyticsConsent: memory.analyticsConsent,
            feedbackConsent: memory.feedbackConsent,
          }}
          analyzingIds={analyzingHistoryIds}
          onNavigate={(r, topicId) => {
            if (r === 'grammar' && topicId) {
              setGrammarFocusTopicId(topicId);
            }
            handleNavigate(r);
          }}
          onAnalyzeSession={(sess) => {
            void runPostSessionAnalysis({
              sessionId: sess.id,
              profile: { ...memory.profile, tutorId: sess.tutorId },
              transcripts: sess.transcripts,
              analytics: sess.analytics ?? null,
              consent: {
                transcriptConsent: memory.transcriptConsent,
                analyticsConsent: memory.analyticsConsent,
                feedbackConsent: memory.feedbackConsent,
                studyConsent: memory.studyConsent,
              },
              participantId: memory.participantId,
              isLatestCall: false,
            });
          }}
          onSaveVocabWord={(vocab, sessId) =>
            syncLearningUpdate((prev) => ({
              ...prev,
              vocabulary: upsertVocabularyRecord(prev.vocabulary, {
                wordOrExpression: vocab.wordOrExpression,
                simpleMeaning: vocab.simpleMeaning,
                naturalExample: vocab.contextualExample,
                nativeLanguageMeaning: vocab.explanationNative,
                usageExplanation: vocab.appropriateUsage,
                sourceType: vocab.sourceType,
                sourceSessionId: sessId,
                proficiencyFit: vocab.proficiencyFit,
              }),
            }))
          }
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

      {route === 'research' && (
        <ResearchLabPage
          profile={memory.profile}
          authMode={authMode}
          accessToken={authMode === 'authenticated' ? session?.access_token : null}
          isCallActive={isCallActive}
          store={researchStore}
          isAuthorizedResearcher={isAuthorizedResearcher}
          onUpdateStore={syncResearchStoreUpdate}
          onStartAiPracticeSession={({ topicLabel, modality, difficulty }) =>
            handleStartCall({
              modality,
              requireMic: modality !== 'text',
              videoActive: modality === 'video' || modality === 'multimodal',
              roleplayContext: {
                scenarioId: 'hai-study-ai-practice',
                category: 'everyday',
                title: topicLabel,
                aiRoleTitle: `${getTutorProfile(memory.profile.tutorId).name} (Study AI Partner)`,
                difficulty,
                suggestedDurationMinutes: researchStore.config.practiceDurationMinutes,
                learningObjective: 'Natural conversational practice for comparative study.',
                objectives: [
                  'Understandability and clarity',
                  'Natural follow-up responses',
                ],
                aiBehavioralGuidance:
                  'Act as an encouraging ENE communication companion discussing everyday or career plans naturally.',
                customScenarioDescription: '',
                isCustom: false,
              },
            })
          }
        />
      )}

      {route === 'settings' && (
        <SettingsPage
          memory={memory}
          learningMemory={learningMemory}
          practiceCount={
            e4PracticeMemory.bridgeHistory.length + e4PracticeMemory.pronunciationHistory.length
          }
          roleplayCount={e5AdaptiveMemory.roleplaySessions.length}
          adaptiveStudySummary={{
            selectedPathwayId: e5AdaptiveMemory.selectedPathwayId,
            completedActivitiesCount: e5AdaptiveMemory.completedActivityIds.length,
            completedRoleplaysCount: e5AdaptiveMemory.roleplaySessions.length,
            difficultyOverride: e5AdaptiveMemory.difficultyOverride,
          }}
          isCallActive={isCallActive}
          authMode={authMode}
          userEmail={session?.user?.email ?? null}
          emailConfirmed={Boolean(session?.user?.email_confirmed_at)}
          onUpdateProfile={(patch) => syncMemoryUpdate((prev) => updateLearnerProfile(prev, patch, null))}
          onToggleTranscriptConsent={(consent) =>
            syncMemoryUpdate((prev) => ({ ...prev, transcriptConsent: consent }))
          }
          onToggleAnalyticsConsent={(consent) =>
            syncMemoryUpdate((prev) => ({ ...prev, analyticsConsent: consent }))
          }
          onToggleFeedbackConsent={(consent) =>
            syncMemoryUpdate((prev) => ({ ...prev, feedbackConsent: consent }))
          }
          onToggleEducationalMemoryConsent={(consent) => {
            syncMemoryUpdate((prev) => ({ ...prev, educationalMemoryConsent: consent }));
            if (authMode === 'authenticated' && session?.access_token) {
              void saveRemoteLearningState(session.access_token, {
                state: learningMemory,
                educationalMemoryConsent: consent,
              }).catch(() => undefined);
              void saveRemotePracticeState(session.access_token, {
                state: e4PracticeMemory,
                educationalMemoryConsent: consent,
              }).catch(() => undefined);
              void saveRemoteAdaptiveState(session.access_token, {
                state: e5AdaptiveMemory,
                educationalMemoryConsent: consent,
              }).catch(() => undefined);
            }
          }}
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
          onClearVocabulary={() => {
            syncLearningUpdate((prev) => ({ ...prev, vocabulary: [] }));
            if (authMode === 'authenticated' && session?.access_token) {
              void clearRemoteLearningState(session.access_token, 'vocabulary').catch(() => undefined);
            }
          }}
          onClearMistakes={() => {
            syncLearningUpdate((prev) => ({ ...prev, mistakes: [], exerciseAttempts: [] }));
            if (authMode === 'authenticated' && session?.access_token) {
              void clearRemoteLearningState(session.access_token, 'mistakes').catch(() => undefined);
            }
          }}
          onClearPracticeHistory={() => {
            clearE4PracticeStorage();
            setE4PracticeMemory(createInitialE4PracticeState());
            if (authMode === 'authenticated' && session?.access_token) {
              void clearRemotePracticeState(session.access_token, 'all').catch(() => undefined);
            }
          }}
          onClearRoleplayHistory={() => {
            syncE5AdaptiveUpdate((prev) => ({ ...prev, roleplaySessions: [] }));
            if (authMode === 'authenticated' && session?.access_token) {
              void clearRemoteAdaptiveState(session.access_token, 'roleplays').catch(() => undefined);
            }
          }}
          onResetAll={() => {
            setMemory(resetLearnerMemory());
            setLearningMemory(clearLocalLearningMemory());
            clearE4PracticeStorage();
            setE4PracticeMemory(createInitialE4PracticeState());
            clearE5AdaptiveStorage();
            setE5AdaptiveMemory(createInitialE5AdaptiveState());
          }}
          onRerunOnboarding={() => setRoute('onboarding')}
          onSignOut={() => void handleSignOut()}
          onOpenAuth={() => {
            setAuthViewMode('register');
            setRoute('auth');
          }}
          onDeleteAccount={handleDeleteAccount}
        />
      )}
      </Suspense>
    </AppShell>
  );
}
