export interface BilingualModeConfig {
  id: 'native_supported' | 'balanced_bilingual' | 'english_immersion';
  label: string;
  description: string;
  tutorGuidance: string;
}

export interface PronunciationExerciseTemplate {
  id: string;
  category: 'word' | 'expression' | 'sentence' | 'confused' | 'stress' | 'syllable' | 'practical';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  targetText: string;
  syllables: string;
  stressPlacement: string;
  approximateAid: string;
  alternativesNote: string;
  exampleSentence: string;
  guidanceTip: string;
}

export interface AlignmentResult {
  assessmentMethod: 'recognition_word_alignment';
  assessmentStatus: 'matched' | 'partial' | 'uncertain_recognition' | 'no_speech';
  targetWords: string[];
  recognizedWords: string[];
  matchedWords: string[];
  missingWords: string[];
  additionalWords: string[];
  substitutedWords: Array<{ expected: string; recognized: string }>;
  wordMatchRatio: number | null;
  guidanceSummary: string;
}

export const BILINGUAL_MODES: BilingualModeConfig[];
export const PRONUNCIATION_CATEGORIES: Array<{ id: string; label: string }>;
export const PRONUNCIATION_EXERCISES: PronunciationExerciseTemplate[];

export function tokenizeForAlignment(text: string): string[];
export function alignPronunciationTranscript(targetText: string, recognizedText: string): AlignmentResult;
