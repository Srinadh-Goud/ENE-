import type { TranscriptEntry, TranscriptRole } from '../types/voice.ts';

/**
 * Append an incremental transcription delta for a role + turn without duplicating
 * interim/final chunks and while preserving intentional repeated user phrases.
 */
export function appendTranscriptDelta(
  entries: TranscriptEntry[],
  params: {
    role: TranscriptRole;
    delta: string;
    finished: boolean;
    turnId: number;
    timestamp: number;
  }
): TranscriptEntry[] {
  const { role, delta, finished, turnId, timestamp } = params;

  // Find the latest non-finalized entry matching role + turnId, or create a new one.
  const activeIdx = entries.findIndex(
    (entry) => entry.role === role && entry.turnId === turnId && !entry.finalized
  );

  if (activeIdx === -1) {
    if (!delta && !finished) {
      return entries;
    }
    if (!delta && finished) {
      // Final marker for an already-finalized or empty turn; nothing new to add.
      return entries;
    }
    const nextEntry: TranscriptEntry = {
      id: `${role}-${turnId}-${entries.length + 1}`,
      turnId,
      role,
      text: delta,
      finalized: finished,
      timestamp,
    };
    return [...entries, nextEntry];
  }

  const current = entries[activeIdx];
  const curTrim = current.text.trim();
  const deltaTrim = delta.trim();

  let nextText: string;
  if (!delta) {
    nextText = current.text;
  } else if (finished && curTrim.length >= 8 && deltaTrim === curTrim) {
    // Reconcile full-turn repeat sent on finalization without duplicating multi-word text
    nextText = current.text;
  } else if (
    curTrim.includes(' ') &&
    deltaTrim.length > curTrim.length &&
    deltaTrim.startsWith(curTrim)
  ) {
    // Cumulative partial update from provider: replace progressive prefix rather than concatenating twice
    nextText = delta;
  } else {
    nextText = `${current.text}${delta}`;
  }

  const updated: TranscriptEntry = {
    ...current,
    text: nextText,
    finalized: finished ? true : current.finalized,
    timestamp,
  };

  const next = entries.slice();
  next[activeIdx] = updated;
  return next;
}

/**
 * Mark active turn transcripts as finalized (and optionally interrupted for tutor turns).
 */
export function finalizeTurnTranscripts(
  entries: TranscriptEntry[],
  turnId: number,
  options: { interrupted?: boolean; role?: TranscriptRole } = {}
): TranscriptEntry[] {
  let changed = false;
  const next = entries.map((entry) => {
    if (
      entry.turnId === turnId &&
      !entry.finalized &&
      (!options.role || entry.role === options.role)
    ) {
      changed = true;
      return {
        ...entry,
        finalized: true,
        interrupted: options.interrupted && entry.role === 'tutor' ? true : entry.interrupted,
      };
    }
    return entry;
  });
  return changed ? next : entries;
}
