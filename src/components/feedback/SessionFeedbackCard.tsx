import type { SessionFeedbackRecord } from '../../feedback/types.ts';
import { Badge, Button, Card } from '../ui/Primitives.tsx';

interface SessionFeedbackCardProps {
  feedback: SessionFeedbackRecord | null;
  loading?: boolean;
  errorMessage?: string | null;
  cloudSynced?: boolean;
  ephemeralOnly?: boolean;
  compact?: boolean;
  canAnalyze?: boolean;
  onRetry?: () => void;
  onDismiss?: () => void;
  onSaveVocabWord?: (vocab: SessionFeedbackRecord['vocabularyRecommendations'][number]) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  verb_tense: 'Verb Tense',
  subject_verb_agreement: 'Subject-Verb Agreement',
  articles: 'Articles (a/an/the)',
  prepositions: 'Prepositions',
  pronouns: 'Pronouns',
  sentence_structure: 'Sentence Structure',
  word_order: 'Word Order',
  singular_plural: 'Singular / Plural',
  word_usage: 'Word Usage',
  other: 'Usage & Clarity',
};

const ALT_LABELS: Record<string, string> = {
  grammatically_correct_awkward: 'Smoother Phrasing',
  optional_vocabulary: 'Vocabulary Upgrade',
  formal_alternative: 'Formal Option',
  informal_alternative: 'Casual Option',
};

const MODE_LABELS: Record<string, string> = {
  conversation_first: 'Gentle (Conversation First)',
  balanced: 'Balanced',
  intensive: 'Intensive',
};

export function SessionFeedbackCard({
  feedback,
  loading = false,
  errorMessage = null,
  cloudSynced = false,
  ephemeralOnly = false,
  compact = false,
  canAnalyze = false,
  onRetry,
  onDismiss,
  onSaveVocabWord,
}: SessionFeedbackCardProps) {
  if (loading) {
    return (
      <Card className={`space-y-3 ${compact ? 'p-4' : 'p-5'}`}>
        <div role="status" aria-live="polite" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#007D80] animate-pulse" />
              <h3 className="text-sm font-semibold text-[#172335]">
                Preparing Educational Feedback & Language Notes...
              </h3>
            </div>
            <Badge tone="cyan">Analyzing asynchronously</Badge>
          </div>
          <p className="text-xs text-[#657080]">
            Reviewing finalized conversation turns, Phase E1 speech measurements, and native-language explanations.
          </p>
        </div>
      </Card>
    );
  }

  if (errorMessage && !feedback) {
    return (
      <Card className={`space-y-3 border-[#F3C2C7] bg-[#FDF1F2] ${compact ? 'p-4' : 'p-5'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#A42534]">Educational Analysis Unavailable</h3>
          {onRetry && canAnalyze && (
            <Button size="sm" variant="secondary" onClick={onRetry}>
              Retry Analysis
            </Button>
          )}
        </div>
        <p className="text-xs text-[#A42534]">{errorMessage}</p>
      </Card>
    );
  }

  if (!feedback) {
    if (!canAnalyze) return null;
    return (
      <Card className={`flex flex-wrap items-center justify-between gap-3 ${compact ? 'p-4' : 'p-5'}`}>
        <div>
          <h3 className="text-sm font-semibold text-[#172335]">AI Educational Feedback</h3>
          <p className="mt-0.5 text-xs text-[#657080]">
            Generate personalized grammar, natural phrasing, vocabulary, and E1 speech guidance from this conversation.
          </p>
        </div>
        {onRetry && (
          <Button size="sm" onClick={onRetry}>
            Generate Session Review
          </Button>
        )}
      </Card>
    );
  }

  if (feedback.analysisStatus !== 'completed') {
    const isInsufficient = feedback.analysisStatus === 'insufficient_data';
    return (
      <Card
        className={`space-y-2.5 ${
          isInsufficient ? 'border-[#E0DCD5] bg-[#FFFFFF]' : 'border-[#F2D59F] bg-[#FEF8EC]'
        } ${compact ? 'p-4' : 'p-5'}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-[#172335]">
              {isInsufficient ? 'More Conversation Needed for Feedback' : 'Educational Feedback Temporarily Unavailable'}
            </h3>
            <Badge tone={isInsufficient ? 'slate' : 'amber'}>{feedback.analysisStatus}</Badge>
          </div>
          <div className="flex items-center gap-2">
            {!isInsufficient && onRetry && canAnalyze && (
              <Button size="sm" variant="secondary" onClick={onRetry}>
                Retry Analysis
              </Button>
            )}
            {onDismiss && (
              <Button size="sm" variant="ghost" onClick={onDismiss}>
                Dismiss
              </Button>
            )}
          </div>
        </div>
        <p className="text-xs leading-relaxed text-[#657080]">
          {feedback.unavailableReason || 'Feedback could not be generated for this session.'}
        </p>
      </Card>
    );
  }

  const persistenceBadge = ephemeralOnly
    ? { tone: 'amber' as const, label: 'Temporary In-Memory (Not Saved)' }
    : cloudSynced
      ? { tone: 'emerald' as const, label: 'Synced to Supabase' }
      : { tone: 'slate' as const, label: 'Saved Locally' };

  return (
    <Card className={`space-y-5 ${compact ? 'p-4' : 'p-5'}`}>
      {/* Session Overview Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-editorial text-lg font-semibold text-[#172335]">
              Session Educational Review
            </h3>
            <Badge tone="cyan">{feedback.scenarioLabel}</Badge>
            <Badge tone="slate">{MODE_LABELS[feedback.correctionModeUsed] || feedback.correctionModeUsed}</Badge>
            <Badge tone={persistenceBadge.tone}>{persistenceBadge.label}</Badge>
          </div>
          <p className="text-xs text-[#657080]">
            AI observations grounded in {feedback.dataQuality.finalizedLearnerTurnCount} learner turn(s) (
            {feedback.dataQuality.learnerWordCount} words)
            {feedback.analysisModel ? ` · Model: ${feedback.analysisModel}` : ''}
            {feedback.nativeLanguageUsed !== 'English' ? ` · Support: ${feedback.nativeLanguageUsed}` : ''}
          </p>
        </div>

        {onDismiss && (
          <Button size="sm" variant="ghost" onClick={onDismiss}>
            Dismiss
          </Button>
        )}
      </div>

      {/* Conversation Summary */}
      {feedback.conversationSummary && (
        <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#657080]">
            Conversation Overview
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[#172335]">
            {feedback.conversationSummary}
          </p>
        </div>
      )}

      {/* Strengths */}
      {feedback.strengths.length > 0 && (
        <section aria-label="What you did well" className="space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#007D80]">
            What You Did Well
          </h4>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {feedback.strengths.map((s, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#B8DFE0] bg-[#E6F3F3]/45 p-3.5 text-xs"
              >
                <p className="font-semibold text-[#172335]">{s.point}</p>
                <p className="mt-1 italic text-[#657080]">“{s.evidenceQuote}”</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Grammar Improvements */}
      <section aria-label="Grammar improvements" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#172335]">
            Grammar Improvements
          </h4>
          <span className="text-[11px] text-[#657080]">
            Anchored directly to your finalized utterances
          </span>
        </div>

        {feedback.grammarCorrections.length === 0 ? (
          <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] px-4 py-3 text-xs text-[#657080]">
            No clear grammatical errors needed correction under your current{' '}
            <strong>{MODE_LABELS[feedback.correctionModeUsed]}</strong> setting.
          </div>
        ) : (
          <div className="space-y-3">
            {feedback.grammarCorrections.map((item, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] p-4 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={item.distinction === 'grammar_error' ? 'amber' : 'cyan'}>
                    {item.distinction === 'grammar_error'
                      ? 'Grammar Fix'
                      : 'Optional Refinement'}
                  </Badge>
                  <Badge tone="slate">
                    {CATEGORY_LABELS[item.category] || item.category}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-lg bg-[#FDF1F2] px-3 py-2">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#A42534]">
                      You said
                    </span>
                    <span className="text-[#172335]">{item.originalSentence}</span>
                  </div>
                  <div className="rounded-lg bg-[#ECF8F1] px-3 py-2">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#15693F]">
                      Natural correction
                    </span>
                    <span className="font-medium text-[#172335]">{item.correctedSentence}</span>
                  </div>
                </div>

                <p className="leading-relaxed text-[#172335]">{item.explanationEnglish}</p>

                {item.explanationNative && (
                  <div className="rounded-lg border border-[#D3EAEA] bg-[#F2FAFA] px-3 py-2 text-[#172335]">
                    <span className="mr-1.5 font-semibold text-[#007D80]">
                      {feedback.nativeLanguageUsed}:
                    </span>
                    {item.explanationNative}
                  </div>
                )}

                {(item.additionalExample || item.suggestedPractice) && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#657080]">
                    {item.additionalExample && (
                      <span>
                        <strong className="text-[#172335]">Example:</strong> {item.additionalExample}
                      </span>
                    )}
                    {item.suggestedPractice && (
                      <span>
                        <strong className="text-[#172335]">Try:</strong> {item.suggestedPractice}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Natural English Alternatives */}
      {feedback.naturalAlternatives.length > 0 && (
        <section aria-label="Natural English alternatives" className="space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#172335]">
            Natural English Alternatives
          </h4>
          <div className="space-y-2.5">
            {feedback.naturalAlternatives.map((alt, idx) => (
              <div
                key={idx}
                className="space-y-1.5 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="cyan">{ALT_LABELS[alt.improvementType] || alt.improvementType}</Badge>
                </div>
                <p className="text-[#657080]">
                  <strong className="text-[#172335]">Original:</strong> {alt.learnerSentence}
                </p>
                <p className="text-[#172335]">
                  <strong className="text-[#007D80]">More natural:</strong> {alt.improvedAlternative}
                </p>
                <p className="text-[#657080]">{alt.reason}</p>
                {alt.explanationNative && (
                  <p className="text-[#172335]">
                    <strong className="text-[#007D80]">{feedback.nativeLanguageUsed}:</strong>{' '}
                    {alt.explanationNative}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Vocabulary Recommendations */}
      {feedback.vocabularyRecommendations.length > 0 && (
        <section aria-label="Vocabulary recommendations" className="space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#172335]">
            Useful Vocabulary ({feedback.vocabularyRecommendations.length})
          </h4>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {feedback.vocabularyRecommendations.map((vocab, idx) => (
              <div
                key={idx}
                className="space-y-1.5 rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-editorial text-sm font-semibold text-[#172335]">
                    {vocab.wordOrExpression}
                  </span>
                  <Badge tone={vocab.sourceType === 'used_by_learner' ? 'emerald' : 'cyan'}>
                    {vocab.sourceType === 'used_by_learner' ? 'Used by You' : 'Recommended'}
                  </Badge>
                </div>
                <p className="text-[#172335]">{vocab.simpleMeaning}</p>
                <p className="italic text-[#657080]">“{vocab.contextualExample}”</p>
                {vocab.explanationNative && (
                  <p className="rounded-lg bg-[#F2FAFA] px-2.5 py-1.5 text-[#172335]">
                    <strong className="text-[#007D80]">{feedback.nativeLanguageUsed}:</strong>{' '}
                    {vocab.explanationNative}
                  </p>
                )}
                <p className="text-[11px] text-[#657080]">
                  Usage: {vocab.appropriateUsage} · Level: {vocab.proficiencyFit}
                </p>
                {onSaveVocabWord && (
                  <div className="pt-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onSaveVocabWord(vocab)}
                    >
                      Save to Vault
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Content Relevance & E1 Speech Insights */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {feedback.contentObservations.length > 0 && (
          <section
            aria-label="Content relevance and coherence"
            className="space-y-2 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-4"
          >
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#172335]">
              Content Relevance & Coherence
            </h4>
            <ul className="space-y-2 text-xs">
              {feedback.contentObservations.map((obs, idx) => (
                <li key={idx} className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="slate">
                      {obs.factualVerificationStatus === 'personal_opinion'
                        ? 'Personal Viewpoint'
                        : obs.factualVerificationStatus === 'verified_from_context'
                          ? 'Context Observed'
                          : 'Factuality Not Assessed'}
                    </Badge>
                  </div>
                  <p className="text-[#172335]">{obs.assessment}</p>
                  {obs.evidenceQuote && (
                    <p className="italic text-[#657080]">“{obs.evidenceQuote}”</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section
          aria-label="Speech measurement guidance"
          className="space-y-2 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-4"
        >
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#172335]">
            Speech Observations (From Phase E1 Metrics)
          </h4>
          {feedback.speechObservations.length > 0 ? (
            <ul className="space-y-2 text-xs">
              {feedback.speechObservations.map((sp, idx) => (
                <li key={idx} className="space-y-0.5">
                  <p className="font-medium text-[#172335]">{sp.measuredSummary}</p>
                  <p className="text-[#657080]">{sp.cautiousGuidance}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#657080]">
              {feedback.dataQuality.phaseE1Available
                ? 'Speech timing stayed balanced with no special delivery notes.'
                : 'Acoustic Phase E1 metrics were unavailable for this session.'}
            </p>
          )}
        </section>
      </div>

      {/* Improvement Priorities & Next Practice */}
      {(feedback.improvementPriorities.length > 0 || feedback.recommendedExercises.length > 0) && (
        <section
          aria-label="Recommended next practice"
          className="space-y-3 rounded-xl border border-[#B8DFE0] bg-[#E6F3F3]/40 p-4"
        >
          {feedback.improvementPriorities.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#005D60]">
                Focus Priorities
              </h4>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs text-[#172335]">
                {feedback.improvementPriorities.map((p, idx) => (
                  <li key={idx}>{p}</li>
                ))}
              </ol>
            </div>
          )}

          {feedback.recommendedExercises.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#005D60]">
                Recommended Next Practice
              </h4>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {feedback.recommendedExercises.map((ex, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-[#E0DCD5] bg-[#FFFFFF] p-3 text-xs"
                  >
                    <p className="font-semibold text-[#172335]">{ex.title}</p>
                    <p className="mt-1 text-[#657080]">{ex.instruction}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {feedback.dataQuality.notes.length > 0 && (
        <p className="text-[11px] text-[#657080]">
          <strong>Analysis notes:</strong> {feedback.dataQuality.notes.join(' ')}
        </p>
      )}
    </Card>
  );
}
