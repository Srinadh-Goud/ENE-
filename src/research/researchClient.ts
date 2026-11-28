import type {
  ResearchAssessmentRubric,
  ResearchParticipantRecord,
  ResearchStudyConfig,
} from '../../shared/haiResearch.mjs';
import { apiUrl } from '../lib/runtimeConfig.ts';

export async function evaluateStandardizedAssessment(params: {
  taskInstruction: string;
  transcript: string;
  accessToken?: string | null;
}): Promise<{
  status: string;
  rubric: ResearchAssessmentRubric | null;
  error?: string;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.accessToken) headers.Authorization = `Bearer ${params.accessToken}`;

  const res = await fetch(apiUrl('/api/research/assess'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      taskInstruction: params.taskInstruction,
      transcript: params.transcript,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Assessment evaluation failed (${res.status})`);
  }
  return data;
}

export async function fetchRemoteResearchStatus(accessToken: string): Promise<{
  cloudReady: boolean;
  isResearcher: boolean;
  participant: ResearchParticipantRecord | null;
  config: ResearchStudyConfig;
}> {
  const res = await fetch(apiUrl('/api/research/me'), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Failed (${res.status})`);
  return data;
}

export async function saveRemoteResearchParticipant(
  accessToken: string,
  participant: ResearchParticipantRecord
): Promise<{ cloudSynced: boolean; participant?: ResearchParticipantRecord; error?: string }> {
  const res = await fetch(apiUrl('/api/research/participant'), {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ participant }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Save failed (${res.status})`);
  return data;
}

export async function withdrawRemoteResearchParticipant(
  accessToken: string,
  participantCode: string
): Promise<{ withdrawn: boolean }> {
  const res = await fetch(apiUrl('/api/research/withdraw'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ participantCode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Withdraw failed (${res.status})`);
  return data;
}

export async function fetchRemoteResearchDashboard(accessToken: string): Promise<{
  cloudReady: boolean;
  participants: ResearchParticipantRecord[];
  config: ResearchStudyConfig;
}> {
  const res = await fetch(apiUrl('/api/research/dashboard'), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Researcher dashboard access denied (${res.status})`);
  return data;
}
