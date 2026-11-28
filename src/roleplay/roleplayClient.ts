import type { DifficultyLevelId, RoleplayScenario } from '../../shared/roleplayAndAdaptive.d.mts';
import { apiUrl } from '../lib/runtimeConfig.ts';

export async function generateCustomRoleplayScenario(params: {
  situationDescription: string;
  difficulty: DifficultyLevelId;
  englishLevel: string;
  tutorId: string;
  accessToken?: string | null;
}): Promise<{
  status: 'ok' | 'invalid_input' | string;
  error?: string;
  source?: 'ai_structured' | 'deterministic_fallback';
  providerStatus?: string;
  scenario?: RoleplayScenario;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.accessToken) headers.Authorization = `Bearer ${params.accessToken}`;

  const res = await fetch(apiUrl('/api/roleplay/custom-scenario'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      situationDescription: params.situationDescription,
      difficulty: params.difficulty,
      englishLevel: params.englishLevel,
      tutorId: params.tutorId,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Failed to prepare custom scenario (${res.status})`);
  }
  return data;
}
