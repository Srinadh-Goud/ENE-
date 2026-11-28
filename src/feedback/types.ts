export const FEEDBACK_SCHEMA_VERSION = 1;

export type FeedbackAnalysisStatus =
  | 'completed'
  | 'insufficient_data'
  | 'provider_unavailable'
  | 'timeout'
  | 'rate_limited'
  | 'invalid_response'
  | 'unavailable';

export type GrammarErrorCategory =
  | 'verb_tense'
  | 'subject_verb_agreement'
  | 'articles'
  | 'prepositions'
  | 'pronouns'
  | 'sentence_structure'
  | 'word_order'
  | 'singular_plural'
  | 'word_usage'
  | 'other';

export interface StrengthObservation {
  point: string;
  evidenceQuote: string;
}

export interface GrammarCorrectionItem {
  originalSentence: string;
  correctedSentence: string;
  category: GrammarErrorCategory;
  distinction: 'grammar_error' | 'optional_improvement';
  explanationEnglish: string;
  explanationNative: string | null;
  additionalExample: string;
  suggestedPractice: string;
  sourceTurnIndex: number | null;
}

export interface NaturalAlternativeItem {
  learnerSentence: string;
  improvedAlternative: string;
  improvementType:
    | 'grammatically_correct_awkward'
    | 'optional_vocabulary'
    | 'formal_alternative'
    | 'informal_alternative';
  reason: string;
  explanationNative: string | null;
  sourceTurnIndex: number | null;
}

export interface VocabularyRecommendationItem {
  wordOrExpression: string;
  sourceType: 'used_by_learner' | 'recommended_upgrade';
  proficiencyFit: string;
  simpleMeaning: string;
  contextualExample: string;
  explanationNative: string | null;
  appropriateUsage: string;
  sourceTranscriptRef: string | null;
}

export interface ContentObservationItem {
  observationType: 'everyday_coherence' | 'task_criteria' | 'factual_not_assessed';
  assessment: string;
  evidenceQuote: string | null;
  factualVerificationStatus: 'verified_from_context' | 'personal_opinion' | 'not_assessed';
}

export interface SpeechObservationItem {
  metricKey: string;
  measuredSummary: string;
  cautiousGuidance: string;
  reliable: boolean;
}

export interface RecommendedExerciseItem {
  title: string;
  instruction: string;
  targetArea: string;
}

export interface SessionFeedbackRecord {
  feedbackSchemaVersion: number;
  sessionId: string;
  learnerIdPresent: boolean;
  participantId: string | null;
  tutorId: string;
  interactionMode: 'voice' | 'video' | 'text' | 'multimodal';
  analysisTimestamp: string;
  analysisModel: string | null;
  analysisStatus: FeedbackAnalysisStatus;
  unavailableReason: string | null;
  correctionModeUsed: 'conversation_first' | 'balanced' | 'intensive';
  nativeLanguageUsed: string;
  scenarioLabel: string;
  conversationSummary: string | null;
  strengths: StrengthObservation[];
  grammarCorrections: GrammarCorrectionItem[];
  naturalAlternatives: NaturalAlternativeItem[];
  vocabularyRecommendations: VocabularyRecommendationItem[];
  contentObservations: ContentObservationItem[];
  speechObservations: SpeechObservationItem[];
  improvementPriorities: string[];
  recommendedExercises: RecommendedExerciseItem[];
  dataQuality: {
    finalizedLearnerTurnCount: number;
    finalizedTutorTurnCount: number;
    learnerWordCount: number;
    phaseE1Available: boolean;
    transcriptTruncatedForContext: boolean;
    notes: string[];
  };
  consent: {
    transcriptConsent: boolean;
    analyticsConsent: boolean;
    feedbackConsent: boolean;
    studyConsent: boolean;
  };
  availability: {
    status: 'available' | 'insufficient_data' | 'unavailable';
    summary: 'available' | 'unavailable' | 'insufficient_data';
    grammar: 'available' | 'unavailable' | 'insufficient_data';
    vocabulary: 'available' | 'unavailable' | 'insufficient_data';
    content: 'available' | 'unavailable' | 'insufficient_data';
    speechIntegration: 'available' | 'unavailable' | 'not_applicable';
  };
  provenance: {
    measuredSpeechDataKeys: string[];
    transcriptObservationCount: number;
    aiInterpretationGenerated: boolean;
    recommendedActionCount: number;
  };
}
