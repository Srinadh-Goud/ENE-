import type { LearnerProfile } from '../../shared/personalization.mjs';
import type { LearningMemoryState } from '../learning/types.ts';
import type { E4PracticeMemoryState } from '../practice/types.ts';
import type { E5AdaptiveMemoryState } from '../roleplay/types.ts';
import type { DateRangeFilter, UnifiedProgressSummary } from '../../shared/learnerAnalytics.mjs';
import { apiUrl } from '../lib/runtimeConfig.ts';
import {
  generatePseudonymousParticipantId,
  type LearnerMemoryState,
  type RecordedSession,
} from '../storage/learnerMemory.ts';

export interface RemoteProfilePayload {
  profile: LearnerProfile;
  onboardingCompleted: boolean;
  transcriptConsent: boolean;
  observations: string[];
  updatedAt?: string;
}

async function authFetch(url: string, accessToken: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(apiUrl(url), { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export async function fetchRemoteProfile(accessToken: string): Promise<RemoteProfilePayload | null> {
  const data = await authFetch('/api/profile', accessToken);
  return (data.profileData as RemoteProfilePayload | null) ?? null;
}

export async function saveRemoteProfile(
  accessToken: string,
  state: Pick<LearnerMemoryState, 'profile' | 'onboardingCompleted' | 'transcriptConsent' | 'observations'>
): Promise<RemoteProfilePayload> {
  const data = await authFetch('/api/profile', accessToken, {
    method: 'PUT',
    body: JSON.stringify(state),
  });
  return data.profileData as RemoteProfilePayload;
}

export async function fetchRemoteSessions(accessToken: string): Promise<RecordedSession[]> {
  const data = await authFetch('/api/sessions', accessToken);
  return (data.sessions as RecordedSession[]) ?? [];
}

export async function saveRemoteSession(
  accessToken: string,
  session: RecordedSession,
  options: {
    saveTranscripts: boolean;
    saveAnalytics?: boolean;
    saveFeedback?: boolean;
    observation?: string | null;
  }
): Promise<{ saved?: boolean; analyticsPersisted?: boolean; feedbackPersisted?: boolean }> {
  return authFetch('/api/sessions', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      ...session,
      saveTranscripts: options.saveTranscripts,
      saveAnalytics: options.saveAnalytics !== false,
      analytics: options.saveAnalytics !== false ? session.analytics ?? null : null,
      saveFeedback: options.saveFeedback !== false && options.saveTranscripts !== false,
      feedback:
        options.saveFeedback !== false && options.saveTranscripts !== false
          ? session.feedback ?? null
          : null,
      observation: options.observation ?? null,
    }),
  });
}

export async function deleteRemoteSession(accessToken: string, sessionId: string): Promise<void> {
  await authFetch(`/api/sessions/${encodeURIComponent(sessionId)}`, accessToken, {
    method: 'DELETE',
  });
}

export async function clearRemoteSessions(accessToken: string): Promise<void> {
  await authFetch('/api/sessions', accessToken, { method: 'DELETE' });
}

export async function deleteRemoteAccount(
  accessToken: string
): Promise<{ dataDeleted: boolean; authUserDeleted: boolean; message: string }> {
  return authFetch('/api/account', accessToken, { method: 'DELETE' });
}

export async function fetchRemoteLearningState(accessToken: string): Promise<{
  cloudReady: boolean;
  educationalMemoryConsent?: boolean;
  state: LearningMemoryState | null;
}> {
  return authFetch('/api/learning/state', accessToken);
}

export async function saveRemoteLearningState(
  accessToken: string,
  payload: { state: LearningMemoryState; educationalMemoryConsent: boolean }
): Promise<{ cloudSynced: boolean; error?: string }> {
  return authFetch('/api/learning/state', accessToken, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function clearRemoteLearningState(
  accessToken: string,
  scope: 'vocabulary' | 'mistakes' | 'all' = 'all'
): Promise<{ cleared: boolean }> {
  return authFetch(`/api/learning/state?scope=${encodeURIComponent(scope)}`, accessToken, {
    method: 'DELETE',
  });
}

export async function fetchRemotePracticeState(accessToken: string): Promise<{
  cloudReady: boolean;
  state: E4PracticeMemoryState | null;
}> {
  return authFetch('/api/practice/state', accessToken);
}

export async function saveRemotePracticeState(
  accessToken: string,
  payload: { state: E4PracticeMemoryState; educationalMemoryConsent: boolean }
): Promise<{ cloudSynced: boolean; error?: string }> {
  return authFetch('/api/practice/state', accessToken, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function clearRemotePracticeState(
  accessToken: string,
  scope: 'bridge' | 'pronunciation' | 'all' = 'all'
): Promise<{ cleared: boolean }> {
  return authFetch(`/api/practice/state?scope=${encodeURIComponent(scope)}`, accessToken, {
    method: 'DELETE',
  });
}

export async function fetchRemoteAdaptiveState(accessToken: string): Promise<{
  cloudReady: boolean;
  state: E5AdaptiveMemoryState | null;
}> {
  return authFetch('/api/adaptive/state', accessToken);
}

export async function saveRemoteAdaptiveState(
  accessToken: string,
  payload: { state: E5AdaptiveMemoryState; educationalMemoryConsent: boolean }
): Promise<{ cloudSynced: boolean; error?: string }> {
  return authFetch('/api/adaptive/state', accessToken, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function clearRemoteAdaptiveState(
  accessToken: string,
  scope: 'roleplays' | 'custom' | 'all' = 'all'
): Promise<{ cleared: boolean }> {
  return authFetch(`/api/adaptive/state?scope=${encodeURIComponent(scope)}`, accessToken, {
    method: 'DELETE',
  });
}

export async function fetchRemoteAnalyticsSummary(
  accessToken: string,
  dateRange: DateRangeFilter = { preset: 'all' }
): Promise<{ cloudReady: boolean; summary: UnifiedProgressSummary | null }> {
  const q = new URLSearchParams();
  q.set('preset', dateRange.preset);
  if (dateRange.customStart) q.set('start', dateRange.customStart);
  if (dateRange.customEnd) q.set('end', dateRange.customEnd);
  return authFetch(`/api/analytics/summary?${q.toString()}`, accessToken);
}

/**
 * Determine whether a newly authenticated user is a returning user with saved onboarding
 * or a new user carrying over guest preferences.
 */
export function resolveAuthenticatedMemory(
  guestLocal: LearnerMemoryState,
  remoteProfile: RemoteProfilePayload | null,
  remoteSessions: RecordedSession[],
  preferredNameHint?: string
): { memory: LearnerMemoryState; shouldSyncCarryover: boolean } {
  if (remoteProfile && remoteProfile.onboardingCompleted) {
    return {
      memory: {
        version: guestLocal.version,
        profile: remoteProfile.profile,
        observations: remoteProfile.observations,
        onboardingCompleted: true,
        transcriptConsent: remoteProfile.transcriptConsent,
        analyticsConsent: guestLocal.analyticsConsent,
        feedbackConsent: guestLocal.feedbackConsent,
        educationalMemoryConsent: guestLocal.educationalMemoryConsent,
        studyConsent: false,
        participantId: generatePseudonymousParticipantId(),
        sessions: remoteSessions,
        updatedAt: remoteProfile.updatedAt ?? new Date().toISOString(),
      },
      shouldSyncCarryover: false,
    };
  }

  // Carry over guest preferences so signing up does not lose choices made as a guest.
  const baseProfile = remoteProfile ? remoteProfile.profile : guestLocal.profile;
  const mergedProfile: LearnerProfile = {
    ...guestLocal.profile,
    learnerName:
      guestLocal.profile.learnerName || baseProfile.learnerName || preferredNameHint || '',
  };

  return {
    memory: {
      version: guestLocal.version,
      profile: mergedProfile,
      observations: guestLocal.observations,
      onboardingCompleted: guestLocal.onboardingCompleted,
      transcriptConsent: guestLocal.transcriptConsent,
      analyticsConsent: guestLocal.analyticsConsent,
      feedbackConsent: guestLocal.feedbackConsent,
      educationalMemoryConsent: guestLocal.educationalMemoryConsent,
      studyConsent: guestLocal.studyConsent,
      participantId: guestLocal.participantId,
      sessions: remoteSessions.length > 0 ? remoteSessions : guestLocal.sessions,
      updatedAt: new Date().toISOString(),
    },
    shouldSyncCarryover: true,
  };
}
