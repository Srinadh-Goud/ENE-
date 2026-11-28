import type {
  BridgePracticeHistoryRecord,
  E4PracticeMemoryState,
  PronunciationAttemptRecord,
} from './types.ts';

export const E4_PRACTICE_STORAGE_KEY = 'ene2.e4Practice.v1';

export function createInitialE4PracticeState(): E4PracticeMemoryState {
  return {
    version: 1,
    bridgeHistory: [],
    pronunciationHistory: [],
    recognitionMismatches: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadE4PracticeState(): E4PracticeMemoryState {
  try {
    const raw = localStorage.getItem(E4_PRACTICE_STORAGE_KEY);
    if (!raw) return createInitialE4PracticeState();
    const parsed = JSON.parse(raw) as Partial<E4PracticeMemoryState>;
    return {
      version: 1,
      bridgeHistory: Array.isArray(parsed.bridgeHistory) ? parsed.bridgeHistory.slice(0, 40) : [],
      pronunciationHistory: Array.isArray(parsed.pronunciationHistory)
        ? parsed.pronunciationHistory.slice(0, 50)
        : [],
      recognitionMismatches: Array.isArray(parsed.recognitionMismatches)
        ? parsed.recognitionMismatches.slice(0, 20)
        : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return createInitialE4PracticeState();
  }
}

export function saveE4PracticeState(state: E4PracticeMemoryState): void {
  try {
    localStorage.setItem(
      E4_PRACTICE_STORAGE_KEY,
      JSON.stringify({
        ...state,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore storage quota exceptions.
  }
}

export function clearE4PracticeStorage(): void {
  try {
    localStorage.removeItem(E4_PRACTICE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function appendBridgePracticeRecord(
  state: E4PracticeMemoryState,
  record: BridgePracticeHistoryRecord
): E4PracticeMemoryState {
  const deduped = state.bridgeHistory.filter((r) => r.id !== record.id);
  return {
    ...state,
    bridgeHistory: [record, ...deduped].slice(0, 40),
    updatedAt: new Date().toISOString(),
  };
}

export function appendPronunciationAttempt(
  state: E4PracticeMemoryState,
  attempt: PronunciationAttemptRecord
): E4PracticeMemoryState {
  const mismatchWords = [
    ...(attempt.alignment?.missingWords ?? []),
    ...(attempt.alignment?.substitutedWords.map((s) => s.expected) ?? []),
  ]
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= 2);

  const nowIso = attempt.practicedAt || new Date().toISOString();
  const mismatchMap = new Map(
    state.recognitionMismatches.map((m) => [m.word.toLowerCase(), { ...m }])
  );

  for (const w of new Set(mismatchWords)) {
    const existing = mismatchMap.get(w);
    if (existing) {
      existing.count += 1;
      existing.lastSeenAt = nowIso;
    } else {
      mismatchMap.set(w, {
        word: w,
        count: 1,
        lastSeenAt: nowIso,
        note: `Missed/substituted during "${attempt.targetText}"`,
      });
    }
  }

  const sortedMismatches = Array.from(mismatchMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  return {
    ...state,
    pronunciationHistory: [attempt, ...state.pronunciationHistory].slice(0, 50),
    recognitionMismatches: sortedMismatches,
    updatedAt: nowIso,
  };
}
