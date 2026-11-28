import type { LearnerProfile } from '../../shared/personalization.mjs';
import type { RoleplayRuntimeContext } from '../../shared/roleplayAndAdaptive.mjs';
import type { SessionAnalyticsRecord } from '../analytics/types.ts';
import { apiUrl } from '../lib/runtimeConfig.ts';
import type { SessionFeedbackRecord } from './types.ts';
import type { TranscriptEntry } from '../types/voice.ts';

export interface AnalyzeSessionRequest {
  sessionId: string;
  participantId: string | null;
  profile: LearnerProfile;
  transcripts: TranscriptEntry[];
  analytics: SessionAnalyticsRecord | null;
  roleplayContext?: RoleplayRuntimeContext | null;
  consent: {
    transcriptConsent: boolean;
    analyticsConsent: boolean;
    feedbackConsent: boolean;
    studyConsent: boolean;
  };
  accessToken?: string | null;
}

const inFlightRequests = new Map<
  string,
  Promise<{ feedback: SessionFeedbackRecord; feedbackPersisted: boolean }>
>();

/**
 * Request asynchronous backend AI educational feedback for a completed session.
 * Deduplicates concurrent identical requests and omits learner name/PII from payload.
 */
export async function requestSessionEducationalFeedback(
  req: AnalyzeSessionRequest
): Promise<{ feedback: SessionFeedbackRecord; feedbackPersisted: boolean }> {
  const existing = inFlightRequests.get(req.sessionId);
  if (existing) {
    return existing;
  }

  const run = (async () => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (req.accessToken) {
      headers.Authorization = `Bearer ${req.accessToken}`;
    }

    const res = await fetch(apiUrl('/api/analyze-session'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sessionId: req.sessionId,
        participantId: req.participantId,
        profile: {
          nativeLanguage: req.profile.nativeLanguage,
          englishLevel: req.profile.englishLevel,
          learningGoal: req.profile.learningGoal,
          correctionMode: req.profile.correctionMode,
          tutorId: req.profile.tutorId,
        },
        transcripts: req.transcripts,
        analytics: req.analytics,
        roleplayContext: req.roleplayContext ?? null,
        consent: req.consent,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Educational analysis failed (${res.status}).`);
    }

    return {
      feedback: data.feedback as SessionFeedbackRecord,
      feedbackPersisted: Boolean(data.feedbackPersisted),
    };
  })().finally(() => {
    inFlightRequests.delete(req.sessionId);
  });

  inFlightRequests.set(req.sessionId, run);
  return run;
}
