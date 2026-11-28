import { useMemo, useState } from 'react';
import {
  GRAMMAR_TOPICS,
  getGrammarTopic,
  gradeObjectiveExercise,
} from '../../shared/grammarCurriculum.mjs';
import { buildLearningRecommendations } from '../../shared/learningMemory.mjs';
import type { LearnerProfile } from '../../shared/personalization.mjs';
import { SpellCheckIcon } from '../components/ui/Icons.tsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  SectionHeader,
  TextInput,
} from '../components/ui/Primitives.tsx';
import {
  evaluateWrittenGrammarResponse,
  generatePersonalizedGrammarExercises,
} from '../learning/learningClient.ts';
import type {
  GrammarExerciseItem,
  GrammarTopicDefinition,
  LearningMemoryState,
  LearningRecommendationItem,
} from '../learning/types.ts';

interface GrammarStudioPageProps {
  profile: LearnerProfile;
  learningMemory: LearningMemoryState;
  initialTopicId?: string | null;
  accessToken?: string | null;
  onRecordAttempt: (attempt: {
    topicId: string;
    exerciseType: string;
    prompt: string;
    correct: boolean;
  }) => void;
  onDismissRecommendation: (id: string) => void;
}

export function GrammarStudioPage({
  profile,
  learningMemory,
  initialTopicId,
  accessToken,
  onRecordAttempt,
  onDismissRecommendation,
}: GrammarStudioPageProps) {
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    initialTopicId || GRAMMAR_TOPICS[0].id
  );
  const [aiExercisesByTopic, setAiExercisesByTopic] = useState<
    Record<string, { source: string; items: GrammarExerciseItem[] }>
  >({});
  const [generating, setGenerating] = useState(false);
  const [generateNote, setGenerateNote] = useState<string | null>(null);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [results, setResults] = useState<
    Record<
      string,
      {
        correct: boolean;
        evaluatedBy: string;
        feedbackEnglish: string;
        feedbackNative: string | null;
        improvedVersion?: string;
      }
    >
  >({});
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);

  const topic = getGrammarTopic(selectedTopicId) as GrammarTopicDefinition;
  const levelKey = (['Beginner', 'Intermediate', 'Advanced'].includes(profile.englishLevel)
    ? profile.englishLevel
    : 'Intermediate') as 'Beginner' | 'Intermediate' | 'Advanced';

  const recommendations = useMemo(
    () =>
      (buildLearningRecommendations(learningMemory, profile) as LearningRecommendationItem[]).filter(
        (r) => r.type === 'grammar'
      ),
    [learningMemory, profile]
  );

  const mistakeCountByTopic = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of learningMemory.mistakes) {
      map.set(m.topicId, (map.get(m.topicId) || 0) + m.occurrenceCount);
    }
    return map;
  }, [learningMemory.mistakes]);

  const activeExercises: GrammarExerciseItem[] = aiExercisesByTopic[topic.id]?.items ??
    (topic.exercises as GrammarExerciseItem[]);

  const handleGeneratePersonalized = async () => {
    setGenerating(true);
    setGenerateNote(null);
    const topicMistakes = learningMemory.mistakes
      .filter((m) => m.topicId === topic.id || m.category === topic.id)
      .flatMap((m) => m.examples)
      .slice(0, 3);
    const vocabWords = learningMemory.vocabulary.slice(0, 4).map((v) => v.wordOrExpression);

    try {
      const res = await generatePersonalizedGrammarExercises({
        topicId: topic.id,
        englishLevel: profile.englishLevel,
        nativeLanguage: profile.nativeLanguage,
        mistakeExamples: topicMistakes,
        vocabularyWords: vocabWords,
        accessToken,
      });
      setAiExercisesByTopic((prev) => ({
        ...prev,
        [topic.id]: { source: res.source, items: res.exercises },
      }));
      setGenerateNote(
        res.source === 'ai_personalized'
          ? 'Generated fresh personalized exercises from your learning profile and mistake patterns.'
          : 'AI generator was temporarily unavailable — displaying validated curriculum exercises.'
      );
    } catch {
      setGenerateNote('Could not reach AI exercise generator; showing built-in validated exercises.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCheckExercise = async (ex: GrammarExerciseItem) => {
    const userAns = answers[ex.id] || '';
    if (ex.type === 'written_response') {
      setEvaluatingId(ex.id);
      try {
        const evalRes = await evaluateWrittenGrammarResponse({
          topicId: topic.id,
          promptText: ex.prompt,
          userResponse: userAns,
          englishLevel: profile.englishLevel,
          nativeLanguage: profile.nativeLanguage,
          accessToken,
        });
        setResults((prev) => ({
          ...prev,
          [ex.id]: {
            correct: evalRes.isGrammaticallyAcceptable,
            evaluatedBy: evalRes.evaluatedBy,
            feedbackEnglish: `${evalRes.encouragement} ${evalRes.explanationEnglish}`.trim(),
            feedbackNative: evalRes.explanationNative,
            improvedVersion: evalRes.improvedVersion,
          },
        }));
        if (evalRes.available) {
          onRecordAttempt({
            topicId: topic.id,
            exerciseType: ex.type,
            prompt: ex.prompt,
            correct: evalRes.isGrammaticallyAcceptable,
          });
        }
      } catch (err) {
        setResults((prev) => ({
          ...prev,
          [ex.id]: {
            correct: false,
            evaluatedBy: 'unavailable',
            feedbackEnglish: err instanceof Error ? err.message : 'Evaluation failed.',
            feedbackNative: null,
          },
        }));
      } finally {
        setEvaluatingId(null);
      }
      return;
    }

    const graded = gradeObjectiveExercise(ex, userAns, profile.nativeLanguage);
    setResults((prev) => ({
      ...prev,
      [ex.id]: {
        correct: graded.correct,
        evaluatedBy: graded.evaluatedBy,
        feedbackEnglish: graded.feedbackEnglish,
        feedbackNative: graded.feedbackNative,
      },
    }));
    onRecordAttempt({
      topicId: topic.id,
      exerciseType: ex.type,
      prompt: ex.prompt,
      correct: graded.correct,
    });
  };

  const topicAttempts = learningMemory.exerciseAttempts.filter((a) => a.topicId === topic.id);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Grammar Studio"
        subtitle={`Supportive, level-adapted grammar lessons and interactive practice (${levelKey} · ${profile.nativeLanguage} help).`}
        action={<Badge tone="cyan">{GRAMMAR_TOPICS.length} Grammar Topics</Badge>}
      />

      {/* Personalized Recommended Grammar Topics */}
      {recommendations.length > 0 && (
        <Card className="space-y-3 border-[#B8DFE0] bg-[#E6F3F3]/45 p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#005D60]">
            Recommended Focus Areas
          </p>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-[#172335]">{rec.title}</span>
                    <Badge tone={rec.personalized ? 'amber' : 'slate'}>
                      {rec.personalized ? 'From Your Sessions' : 'Optional Starter'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-[#657080]">{rec.reason}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" onClick={() => setSelectedTopicId(rec.targetId)}>
                    Open
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onDismissRecommendation(rec.id)}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Main Split: Topic Library + Active Lesson & Exercises */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Topic Library */}
        <Card className="space-y-2 p-4 lg:col-span-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#657080]">
            Topic Library
          </h2>
          <div className="space-y-1.5" role="listbox" aria-label="Grammar topics">
            {GRAMMAR_TOPICS.map((item) => {
              const active = item.id === topic.id;
              const obsCount = mistakeCountByTopic.get(item.id) || 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedTopicId(item.id);
                    setGenerateNote(null);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                    active
                      ? 'border-[#007D80] bg-[#E6F3F3] font-semibold text-[#005D60]'
                      : 'border-transparent bg-[#F9F7F3] text-[#172335] hover:border-[#E0DCD5]'
                  }`}
                >
                  <span className="truncate">{item.title}</span>
                  {obsCount > 0 && <Badge tone="amber">{obsCount} observed</Badge>}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Active Lesson & Interactive Practice */}
        <div className="space-y-4 lg:col-span-8">
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-editorial text-xl font-semibold text-[#172335]">
                  {topic.title}
                </h2>
                <p className="mt-0.5 text-xs text-[#657080]">{topic.shortDescription}</p>
              </div>
              <Badge tone="cyan">{levelKey} Guide</Badge>
            </div>

            <p className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-4 text-sm leading-relaxed text-[#172335]">
              {topic.explanationByLevel[levelKey]}
            </p>

            {profile.nativeLanguage !== 'English' && topic.nativeTips[profile.nativeLanguage] && (
              <div className="rounded-xl border border-[#B8DFE0] bg-[#F2FAFA] p-3.5 text-xs leading-relaxed text-[#172335]">
                <strong className="mr-1.5 text-[#007D80]">{profile.nativeLanguage} Note:</strong>
                {topic.nativeTips[profile.nativeLanguage]}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {topic.comparisons.map((cmp, idx) => (
                <div
                  key={idx}
                  className="space-y-1.5 rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] p-3.5 text-xs"
                >
                  <p className="text-[#A42534]">
                    <strong>Instead of:</strong> {cmp.incorrect}
                  </p>
                  <p className="font-medium text-[#15693F]">
                    <strong>Try:</strong> {cmp.correct}
                  </p>
                  <p className="text-[11px] text-[#657080]">{cmp.note}</p>
                </div>
              ))}
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#657080]">
                Everyday Examples
              </p>
              <ul className="list-disc space-y-1 pl-4 text-xs text-[#172335]">
                {topic.examples.map((ex, i) => (
                  <li key={i}>{ex}</li>
                ))}
              </ul>
            </div>
          </Card>

          {/* Interactive Exercises */}
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#172335]">Interactive Practice</h3>
                <p className="text-xs text-[#657080]">
                  Valid equivalent phrasing and standard contractions are accepted.
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={generating}
                onClick={() => void handleGeneratePersonalized()}
              >
                {generating ? 'Generating...' : 'Generate Personalized AI Practice'}
              </Button>
            </div>

            {generateNote && (
              <p className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] px-3.5 py-2 text-xs text-[#657080]">
                {generateNote}
              </p>
            )}

            <div className="space-y-4">
              {activeExercises.map((ex, idx) => {
                const res = results[ex.id];
                const isBusy = evaluatingId === ex.id;
                return (
                  <div
                    key={ex.id}
                    className="space-y-2.5 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#172335]">
                        Exercise {idx + 1}:{' '}
                        <span className="font-normal text-[#657080]">
                          ({ex.type.replace('_', ' ')})
                        </span>
                      </span>
                      {ex.personalizedFromExample && (
                        <Badge tone="amber">Personalized from your speech</Badge>
                      )}
                    </div>

                    <p className="text-sm text-[#172335]">{ex.prompt}</p>

                    {ex.type === 'multiple_choice' && ex.options ? (
                      <div className="space-y-1.5">
                        {ex.options.map((opt) => (
                          <label
                            key={opt}
                            className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2 text-xs transition ${
                              answers[ex.id] === opt
                                ? 'border-[#007D80] bg-[#E6F3F3] font-medium text-[#172335]'
                                : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#172335]'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`ex-${ex.id}`}
                              checked={answers[ex.id] === opt}
                              onChange={() => setAnswers((p) => ({ ...p, [ex.id]: opt }))}
                              className="accent-[#007D80]"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    ) : ex.type === 'written_response' ? (
                      <FieldLabel label="Your written response">
                        <textarea
                          rows={2}
                          value={answers[ex.id] || ''}
                          onChange={(e) => setAnswers((p) => ({ ...p, [ex.id]: e.target.value }))}
                          placeholder="Write your own sentence..."
                          className="w-full rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] p-3 text-sm text-[#172335] focus:border-[#007D80] focus:outline-none"
                        />
                      </FieldLabel>
                    ) : (
                      <TextInput
                        value={answers[ex.id] || ''}
                        onChange={(e) => setAnswers((p) => ({ ...p, [ex.id]: e.target.value }))}
                        placeholder="Type your answer..."
                      />
                    )}

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleCheckExercise(ex)}
                      >
                        {isBusy ? 'Evaluating...' : 'Check Answer'}
                      </Button>
                    </div>

                    {res && (
                      <div
                        role="status"
                        className={`space-y-1 rounded-xl border px-3.5 py-2.5 text-xs ${
                          res.evaluatedBy === 'unavailable'
                            ? 'border-[#F2D59F] bg-[#FEF8EC] text-[#94580A]'
                            : res.correct
                              ? 'border-[#BBE5CE] bg-[#ECF8F1] text-[#15693F]'
                              : 'border-[#F2D59F] bg-[#FEF8EC] text-[#94580A]'
                        }`}
                      >
                        <p className="font-medium">{res.feedbackEnglish}</p>
                        {res.improvedVersion && !res.correct && (
                          <p className="text-[#172335]">
                            <strong>Suggested phrasing:</strong> {res.improvedVersion}
                          </p>
                        )}
                        {res.feedbackNative && (
                          <p className="text-[#172335]">
                            <strong>{profile.nativeLanguage}:</strong> {res.feedbackNative}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Genuine Practice History */}
          <Card className="space-y-3 p-5">
            <h3 className="text-sm font-semibold text-[#172335]">
              Your Genuine Practice History ({topicAttempts.length})
            </h3>
            {topicAttempts.length === 0 ? (
              <EmptyState
                icon={<SpellCheckIcon className="h-5 w-5" />}
                title="No completed attempts on this topic yet"
                description="Check an exercise above to record real practice attempts here."
              />
            ) : (
              <ul className="space-y-2 text-xs">
                {topicAttempts.slice(0, 6).map((att) => (
                  <li
                    key={att.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] px-3.5 py-2"
                  >
                    <span className="min-w-0 flex-1 truncate text-[#172335]">{att.prompt}</span>
                    <div className="flex items-center gap-2">
                      <Badge tone={att.correct ? 'emerald' : 'amber'}>
                        {att.correct ? 'Acceptable' : 'Reviewed'}
                      </Badge>
                      <span className="text-[11px] text-[#657080]">
                        {new Date(att.attemptedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
