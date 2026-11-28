import { useEffect, useMemo, useRef, useState } from 'react';
import type { LearnerProfile } from '../../shared/personalization.mjs';
import {
  PRONUNCIATION_CATEGORIES,
  PRONUNCIATION_EXERCISES,
  alignPronunciationTranscript,
  type AlignmentResult,
  type PronunciationExerciseTemplate,
} from '../../shared/pronunciationAndBridge.mjs';
import type { VocabularyVaultItem } from '../learning/types.ts';
import { transcribePracticeAudio } from '../practice/practiceClient.ts';
import type { PronunciationAttemptRecord } from '../practice/types.ts';
import {
  checkPracticeMicAvailability,
  createPracticeAudioRecorder,
  extractPracticeSpeechMetrics,
  speakReferencePhrase,
  stopReferenceSpeechPlayback,
  type PracticeRecorderHandle,
} from '../voice/speechAttemptRecorder.ts';
import { MicIcon, TrashIcon, VolumeIcon, WaveformIcon } from '../components/ui/Icons.tsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SectionHeader,
  TextInput,
} from '../components/ui/Primitives.tsx';

interface PronunciationLabPageProps {
  profile: LearnerProfile;
  isCallActive: boolean;
  educationalMemoryConsent: boolean;
  vocabulary: VocabularyVaultItem[];
  recentMismatchWords: string[];
  attempts: PronunciationAttemptRecord[];
  accessToken?: string | null;
  onSaveAttempt: (attempt: PronunciationAttemptRecord) => void;
  onClearAttempts: () => void;
}

export function PronunciationLabPage({
  profile,
  isCallActive,
  educationalMemoryConsent,
  vocabulary,
  recentMismatchWords,
  attempts,
  accessToken,
  onSaveAttempt,
  onClearAttempts,
}: PronunciationLabPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('word');
  const [customPhrase, setCustomPhrase] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const [recording, setRecording] = useState(false);
  const [checking, setChecking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  const [latestCheck, setLatestCheck] = useState<{
    recognizedTranscript: string;
    uncertain: boolean;
    alignment: AlignmentResult;
    metrics: ReturnType<typeof extractPracticeSpeechMetrics>;
  } | null>(null);

  const recorderRef = useRef<PracticeRecorderHandle | null>(null);

  useEffect(() => {
    return () => {
      void recorderRef.current?.cancel();
      recorderRef.current = null;
      stopReferenceSpeechPlayback();
    };
  }, []);

  const allCategoryTabs = useMemo(
    () => [
      ...PRONUNCIATION_CATEGORIES,
      { id: 'vocabulary_vault', label: 'Saved Vocabulary' },
      { id: 'recent_mismatches', label: 'Mismatch Focus' },
    ],
    []
  );

  const dynamicItems = useMemo<PronunciationExerciseTemplate[]>(() => {
    if (selectedCategory === 'vocabulary_vault') {
      return vocabulary.slice(0, 12).map((v) => ({
        id: `vocab-${v.id}`,
        category: 'expression',
        difficulty: (v.proficiencyFit as 'Beginner' | 'Intermediate' | 'Advanced') || 'Intermediate',
        targetText: v.wordOrExpression,
        syllables: v.wordOrExpression,
        stressPlacement: 'Speak clearly with steady emphasis.',
        approximateAid: v.simpleMeaning,
        alternativesNote: 'From your Vocabulary Vault.',
        exampleSentence: v.naturalExample || v.wordOrExpression,
        guidanceTip: v.usageExplanation || 'Practice using this smoothly in daily speech.',
      }));
    }

    if (selectedCategory === 'recent_mismatches') {
      return recentMismatchWords.slice(0, 10).map((word) => ({
        id: `mismatch-${word}`,
        category: 'word',
        difficulty: 'Intermediate',
        targetText: word,
        syllables: word,
        stressPlacement: 'Say clearly once slowly, then once at normal pace.',
        approximateAid: 'Targeted from recent recognition mismatches.',
        alternativesNote: 'Note: a single recognition mismatch may simply reflect microphone acoustics.',
        exampleSentence: word,
        guidanceTip: 'Keep consonant endings distinct without rushing.',
      }));
    }

    return PRONUNCIATION_EXERCISES.filter((ex) => ex.category === selectedCategory);
  }, [selectedCategory, vocabulary, recentMismatchWords]);

  const currentItem: PronunciationExerciseTemplate | null = useMemo(() => {
    if (customPhrase.trim()) {
      const clean = customPhrase.trim();
      return {
        id: `custom-${clean.toLowerCase().slice(0, 24)}`,
        category: 'practical',
        difficulty: (profile.englishLevel as 'Beginner' | 'Intermediate' | 'Advanced') || 'Intermediate',
        targetText: clean,
        syllables: clean,
        stressPlacement: 'Speak clearly at a natural conversational pace.',
        approximateAid: 'Custom phrase selected by you.',
        alternativesNote: 'Multiple natural accents are completely valid.',
        exampleSentence: clean,
        guidanceTip: 'Take a relaxed breath before speaking.',
      };
    }
    if (dynamicItems.length === 0) return null;
    return dynamicItems[activeIndex % dynamicItems.length];
  }, [customPhrase, dynamicItems, activeIndex, profile.englishLevel]);

  const micGuard = checkPracticeMicAvailability(isCallActive);

  const handlePlayReference = (slow = false) => {
    if (!currentItem) return;
    setAudioNotice(null);
    const res = speakReferencePhrase(currentItem.targetText, {
      slow,
      onError: (msg) => setAudioNotice(msg),
    });
    if (!res.supported && res.message) {
      setAudioNotice(res.message);
    }
  };

  const handleStartRecording = async () => {
    if (!currentItem) return;
    setMicError(null);
    setLatestCheck(null);

    if (!micGuard.allowed) {
      setMicError(micGuard.reason || 'Microphone is used by live call.');
      return;
    }

    const recorder = createPracticeAudioRecorder({
      isLiveCallActive: isCallActive,
      onLevel: (rms) => setMicLevel(rms),
      onAutoStopped: () => {
        void handleStopAndCheck();
      },
      onError: (err) => {
        setRecording(false);
        setMicError(err.message);
      },
    });
    recorderRef.current = recorder;

    try {
      await recorder.start();
      setRecording(true);
    } catch (err) {
      recorderRef.current = null;
      setRecording(false);
      setMicError(err instanceof Error ? err.message : 'Unable to start microphone.');
    }
  };

  const handleCancelRecording = async () => {
    await recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(false);
    setMicLevel(0);
  };

  const handleStopAndCheck = async () => {
    const recorder = recorderRef.current;
    if (!recorder || !currentItem) return;
    recorderRef.current = null;
    setRecording(false);
    setMicLevel(0);
    setChecking(true);
    setMicError(null);

    try {
      const collected = await recorder.stopAndCollect();
      if (!collected.audioBase64Pcm16) {
        setMicError('No audio was captured. Speak clearly for a moment before stopping.');
        return;
      }

      const transcribed = await transcribePracticeAudio({
        audioBase64Pcm16: collected.audioBase64Pcm16,
        sampleRate: collected.sampleRate,
        mode: 'pronunciation',
        expectedLanguage: 'English',
        expectedTargetText: currentItem.targetText,
        accessToken,
      });

      if (transcribed.status !== 'ok' || !transcribed.transcript) {
        setMicError(transcribed.error || 'No clear spoken English detected. Please try again.');
        return;
      }

      const alignment = alignPronunciationTranscript(currentItem.targetText, transcribed.transcript);
      if (transcribed.uncertain && alignment.assessmentStatus === 'matched') {
        alignment.assessmentStatus = 'uncertain_recognition';
      }

      const metrics = extractPracticeSpeechMetrics(
        collected.analyticsSession,
        transcribed.transcript,
        collected.durationSeconds
      );

      setLatestCheck({
        recognizedTranscript: transcribed.transcript,
        uncertain: Boolean(transcribed.uncertain),
        alignment,
        metrics,
      });

      if (educationalMemoryConsent) {
        onSaveAttempt({
          id: `pron-${Date.now()}`,
          targetText: currentItem.targetText,
          category: selectedCategory,
          recognizedTranscript: transcribed.transcript,
          alignment,
          recognitionAvailable: true,
          assessmentMethod: 'recognition_word_alignment',
          attemptDurationSeconds: collected.durationSeconds,
          speakingDurationSeconds: metrics.speakingDurationSeconds,
          pitchSummary:
            metrics.pitchMeanHz !== null
              ? {
                  pitchMeanHz: metrics.pitchMeanHz,
                  pitchQuality: metrics.pitchQuality,
                }
              : null,
          analyticsSnapshot: metrics.analyticsSnapshot,
          practicedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setMicError(err instanceof Error ? err.message : 'Speech check failed.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Pronunciation Lab"
        subtitle="Practice stress patterns, tricky word pairs, and real phrases using device reference audio and honest word-alignment checks."
        action={<Badge tone="cyan">Recognition Word Alignment</Badge>}
      />

      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap gap-2">
          {allCategoryTabs.map((cat) => {
            const active = selectedCategory === cat.id && !customPhrase.trim();
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setCustomPhrase('');
                  setActiveIndex(0);
                  setLatestCheck(null);
                  setMicError(null);
                }}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-[#007D80] bg-[#E6F3F3] text-[#005D60]'
                    : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#4E5A6A] hover:bg-[#FAF8F4]'
                }`}
              >
                {cat.label}
                {cat.id === 'vocabulary_vault' && ` (${vocabulary.length})`}
                {cat.id === 'recent_mismatches' && ` (${recentMismatchWords.length})`}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[240px] flex-1">
            <TextInput
              value={customPhrase}
              onChange={(e) => {
                setCustomPhrase(e.target.value);
                setLatestCheck(null);
              }}
              placeholder="Or type any custom English word/sentence to practice..."
              maxLength={180}
            />
          </div>
          {customPhrase.trim() && (
            <Button variant="ghost" size="sm" onClick={() => setCustomPhrase('')}>
              Clear Custom
            </Button>
          )}
        </div>
      </Card>

      {!currentItem ? (
        <Card className="p-6">
          <EmptyState
            icon={<WaveformIcon className="h-5 w-5" />}
            title={
              selectedCategory === 'vocabulary_vault'
                ? 'No saved words in Vocabulary Vault yet'
                : 'No recent word mismatches logged yet'
            }
            description={
              selectedCategory === 'vocabulary_vault'
                ? 'Save expressions in Vocabulary Vault or Native Bridge, or pick another category above.'
                : 'Practice another category above or enter any custom word/sentence to practice.'
            }
          />
        </Card>
      ) : (
        <Card className="space-y-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="slate">{currentItem.difficulty}</Badge>
                <span className="text-xs font-medium text-[#657080]">
                  Syllable & stress learning aid
                </span>
              </div>
              <h2 className="font-editorial text-2xl font-semibold text-[#172335]">
                {currentItem.targetText}
              </h2>
              <p className="text-sm font-medium text-[#005D60]">
                {currentItem.syllables} · {currentItem.approximateAid}
              </p>
              <p className="text-xs text-[#4E5A6A]">{currentItem.stressPlacement}</p>
              <p className="text-xs text-[#657080]">
                {currentItem.guidanceTip} ({currentItem.alternativesNote})
              </p>
            </div>

            {!customPhrase.trim() && dynamicItems.length > 1 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setActiveIndex((i) => (i + 1) % dynamicItems.length);
                  setLatestCheck(null);
                  setMicError(null);
                }}
              >
                Next Item ({(activeIndex % dynamicItems.length) + 1}/{dynamicItems.length})
              </Button>
            )}
          </div>

          {!micGuard.allowed && (
            <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FEF6E7] px-3.5 py-2.5 text-xs text-[#9A5B0B]">
              {micGuard.reason}
            </div>
          )}

          {audioNotice && (
            <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FEF6E7] px-3.5 py-2.5 text-xs text-[#9A5B0B]">
              {audioNotice}
            </div>
          )}

          {micError && (
            <div className="rounded-xl border border-[#E11D48]/30 bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#9F1239]">
              {micError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E2DA] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => handlePlayReference(false)}>
                <VolumeIcon className="h-3.5 w-3.5" />
                Listen (Normal)
              </Button>
              <Button variant="ghost" size="sm" onClick={() => handlePlayReference(true)}>
                Listen (Slow)
              </Button>
              <span className="text-[11px] text-[#657080]">
                Device speech synthesis · Not Gemini Live voice
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {recording ? (
                <>
                  <Button size="sm" onClick={() => void handleStopAndCheck()}>
                    Stop & Check ({Math.round(Math.min(1, micLevel * 6) * 100)}%)
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void handleCancelRecording()}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  disabled={!micGuard.allowed || checking}
                  onClick={() => void handleStartRecording()}
                >
                  <MicIcon className="h-3.5 w-3.5" />
                  {checking ? 'Checking Recognition...' : 'Speak & Check'}
                </Button>
              )}
            </div>
          </div>

          {latestCheck && (
            <div className="space-y-3 rounded-xl border border-[#E6E2DA] bg-[#FAF8F4] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      latestCheck.alignment.assessmentStatus === 'matched'
                        ? 'emerald'
                        : latestCheck.alignment.assessmentStatus === 'uncertain_recognition'
                          ? 'amber'
                          : 'cyan'
                    }
                  >
                    {latestCheck.alignment.assessmentStatus === 'matched'
                      ? 'All Target Words Recognized'
                      : latestCheck.alignment.assessmentStatus === 'uncertain_recognition'
                        ? 'Uncertain Audio Recognition'
                        : 'Partial Word Match — Keep Practicing'}
                  </Badge>
                  <span className="text-xs text-[#657080]">
                    {latestCheck.alignment.matchedWords.length} of {latestCheck.alignment.targetWords.length} words matched
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleStartRecording()}
                  disabled={!micGuard.allowed || recording || checking}
                >
                  Retry
                </Button>
              </div>

              <p className="text-xs text-[#4E5A6A]">
                Recognized words: <strong className="text-[#172335]">&ldquo;{latestCheck.recognizedTranscript}&rdquo;</strong>
              </p>

              <p className="text-xs text-[#4E5A6A]">{latestCheck.alignment.guidanceSummary}</p>

              <div className="flex flex-wrap gap-1.5">
                {latestCheck.alignment.matchedWords.map((w, i) => (
                  <span
                    key={`m-${w}-${i}`}
                    className="rounded-lg border border-[#10B981]/30 bg-[#E7F8F2] px-2 py-1 text-xs font-medium text-[#047857]"
                  >
                    {w}
                  </span>
                ))}
                {latestCheck.alignment.substitutedWords.map((s, i) => (
                  <span
                    key={`sub-${s.expected}-${i}`}
                    className="rounded-lg border border-[#F59E0B]/40 bg-[#FEF6E7] px-2 py-1 text-xs font-medium text-[#9A5B0B]"
                  >
                    {s.expected} → heard &ldquo;{s.recognized}&rdquo;
                  </span>
                ))}
                {latestCheck.alignment.missingWords.map((w, i) => (
                  <span
                    key={`miss-${w}-${i}`}
                    className="rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] px-2 py-1 text-xs font-medium text-[#4E5A6A]"
                  >
                    missed &ldquo;{w}&rdquo;
                  </span>
                ))}
                {latestCheck.alignment.additionalWords.map((w, i) => (
                  <span
                    key={`extra-${w}-${i}`}
                    className="rounded-lg border border-[#007D80]/30 bg-[#E6F3F3] px-2 py-1 text-xs font-medium text-[#005D60]"
                  >
                    extra &ldquo;{w}&rdquo;
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap gap-4 border-t border-[#E6E2DA] pt-2.5 text-[11px] text-[#657080]">
                <span>
                  Attempt speaking duration:{' '}
                  <strong className="text-[#172335]">
                    {latestCheck.metrics.speakingDurationSeconds !== null
                      ? `${latestCheck.metrics.speakingDurationSeconds.toFixed(1)}s`
                      : 'Unavailable'}
                  </strong>
                </span>
                <span>
                  Speaking rate:{' '}
                  <strong className="text-[#172335]">
                    {latestCheck.metrics.speechRateWpm !== null
                      ? `${latestCheck.metrics.speechRateWpm} WPM`
                      : 'Omitted on short phrase'}
                  </strong>
                </span>
                <span>
                  Pitch estimate:{' '}
                  <strong className="text-[#172335]">
                    {latestCheck.metrics.pitchMeanHz !== null
                      ? `${Math.round(latestCheck.metrics.pitchMeanHz)} Hz (${latestCheck.metrics.pitchQuality})`
                      : 'Insufficient voiced frames'}
                  </strong>
                </span>
              </div>

              <p className="text-[11px] text-[#657080]">
                Transparency note: This check compares recognized speech words against your target phrase—not phoneme-level acoustic grading or accent scoring.
              </p>
            </div>
          )}
        </Card>
      )}

      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#172335]">Recent Speaking Checks</h3>
          {attempts.length > 0 && (
            <Button variant="ghost" size="sm" onClick={onClearAttempts}>
              <TrashIcon className="h-3.5 w-3.5" />
              Clear Log
            </Button>
          )}
        </div>

        {attempts.length === 0 ? (
          <EmptyState
            icon={<WaveformIcon className="h-5 w-5" />}
            title="No pronunciation checks yet"
            description="Tap Speak & Check above to compare what the recognizer heard against a word or phrase."
          />
        ) : (
          <div className="space-y-2">
            {attempts.slice(0, 8).map((att) => (
              <div
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F4] px-3.5 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-[#172335]">{att.targetText}</p>
                  <p className="text-[#657080]">
                    Heard: &ldquo;{att.recognizedTranscript || 'Unavailable'}&rdquo;
                  </p>
                </div>
                <Badge
                  tone={
                    att.alignment?.assessmentStatus === 'matched'
                      ? 'emerald'
                      : att.alignment?.assessmentStatus === 'uncertain_recognition'
                        ? 'amber'
                        : 'cyan'
                  }
                >
                  {att.alignment?.assessmentStatus === 'matched'
                    ? 'Aligned'
                    : att.alignment?.assessmentStatus === 'uncertain_recognition'
                      ? 'Uncertain'
                      : 'Partial'}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
