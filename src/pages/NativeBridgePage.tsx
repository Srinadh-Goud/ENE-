import { useEffect, useMemo, useRef, useState } from 'react';
import { NATIVE_LANGUAGES, type LearnerProfile } from '../../shared/personalization.mjs';
import { BILINGUAL_MODES } from '../../shared/pronunciationAndBridge.mjs';
import type { VocabularyVaultItem } from '../learning/types.ts';
import {
  evaluateBridgeSpeakingAttempt,
  transcribePracticeAudio,
  translateNativeThought,
} from '../practice/practiceClient.ts';
import type {
  BilingualModeId,
  BridgePracticeHistoryRecord,
  NativeBridgeTranslationResult,
} from '../practice/types.ts';
import {
  checkPracticeMicAvailability,
  createPracticeAudioRecorder,
  speakReferencePhrase,
  stopReferenceSpeechPlayback,
  type PracticeRecorderHandle,
} from '../voice/speechAttemptRecorder.ts';
import {
  BookIcon,
  LanguagesIcon,
  MicIcon,
  TrashIcon,
  VolumeIcon,
} from '../components/ui/Icons.tsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  SectionHeader,
  SelectInput,
} from '../components/ui/Primitives.tsx';

interface NativeBridgePageProps {
  profile: LearnerProfile;
  isCallActive: boolean;
  educationalMemoryConsent: boolean;
  bridgeRecords: BridgePracticeHistoryRecord[];
  savedVocabulary: VocabularyVaultItem[];
  accessToken?: string | null;
  onChangeBilingualMode: (mode: BilingualModeId) => void;
  onSaveVocabularyWord: (word: {
    wordOrExpression: string;
    simpleMeaning: string;
    naturalExample: string;
    nativeLanguageMeaning: string | null;
    usageExplanation: string;
    category: string;
  }) => void;
  onSaveBridgeRecord: (record: BridgePracticeHistoryRecord) => void;
  onClearBridgeRecords: () => void;
}

type SpeakingToneKey = 'simple' | 'natural' | 'professional';

export function NativeBridgePage({
  profile,
  isCallActive,
  educationalMemoryConsent,
  bridgeRecords,
  savedVocabulary,
  accessToken,
  onChangeBilingualMode,
  onSaveVocabularyWord,
  onSaveBridgeRecord,
  onClearBridgeRecords,
}: NativeBridgePageProps) {
  const [sourceLang, setSourceLang] = useState<string>(
    profile.nativeLanguage || 'Telugu'
  );
  const [thought, setThought] = useState('');
  const [inputModality, setInputModality] = useState<'text' | 'voice'>('text');

  const [translating, setTranslating] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [result, setResult] = useState<NativeBridgeTranslationResult | null>(null);

  const [recordingFor, setRecordingFor] = useState<'thought' | 'speaking' | null>(null);
  const [transcribingMic, setTranscribingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micNotice, setMicNotice] = useState<string | null>(null);

  const [practiceTone, setPracticeTone] = useState<SpeakingToneKey>('natural');
  const [spokenAttemptText, setSpokenAttemptText] = useState('');
  const [evaluatingSpeaking, setEvaluatingSpeaking] = useState(false);
  const [speakingFeedback, setSpeakingFeedback] = useState<{
    semanticallyEquivalent: boolean;
    matchQuality: string;
    feedbackEnglish: string;
    feedbackNative: string | null;
    suggestedRefinement: string;
  } | null>(null);

  const [audioMessage, setAudioMessage] = useState<string | null>(null);
  const recorderRef = useRef<PracticeRecorderHandle | null>(null);
  const lastAudioDurationRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      void recorderRef.current?.cancel();
      recorderRef.current = null;
      stopReferenceSpeechPlayback();
    };
  }, []);

  const savedMeaningKeys = useMemo(
    () => new Set(savedVocabulary.map((v) => v.wordOrExpression.trim().toLowerCase())),
    [savedVocabulary]
  );

  const micGuard = checkPracticeMicAvailability(isCallActive);

  const selectedTargetPhrase = useMemo(() => {
    if (!result) return '';
    if (practiceTone === 'simple') return result.simpleEnglish || result.naturalEnglish || '';
    if (practiceTone === 'professional')
      return result.professionalEnglish || result.naturalEnglish || '';
    return result.naturalEnglish || result.simpleEnglish || '';
  }, [result, practiceTone]);

  const handlePlayAudio = (phrase: string, slow = false) => {
    setAudioMessage(null);
    const res = speakReferencePhrase(phrase, {
      slow,
      onError: (msg) => setAudioMessage(msg),
    });
    if (!res.supported && res.message) {
      setAudioMessage(res.message);
    }
  };

  const runTranslation = async (textToTranslate: string, modality: 'text' | 'voice') => {
    const clean = textToTranslate.trim();
    if (!clean) {
      setBridgeError('Type or speak a thought you want to express in natural English.');
      return;
    }
    setTranslating(true);
    setBridgeError(null);
    setSpeakingFeedback(null);
    setSpokenAttemptText('');
    try {
      const res = await translateNativeThought({
        sourceLanguage: sourceLang,
        inputText: clean,
        inputModality: modality,
        englishLevel: profile.englishLevel,
        bilingualMode: (profile.bilingualMode as BilingualModeId) || 'balanced_bilingual',
        accessToken,
      });

      if (res.status !== 'ok' || !res.result) {
        setBridgeError(res.error || 'Could not translate this thought right now.');
        return;
      }

      setResult(res.result);
      if (educationalMemoryConsent) {
        onSaveBridgeRecord({
          id: `bridge-${Date.now()}`,
          sourceLanguage: sourceLang,
          bilingualMode: (profile.bilingualMode as BilingualModeId) || 'balanced_bilingual',
          inputModality: modality,
          originalExpression: clean,
          naturalEnglish: res.result.naturalEnglish || res.result.simpleEnglish || '',
          recognizedAttempt: null,
          semanticMatch: null,
          practicedAt: new Date().toISOString(),
          analyticsDurationSeconds: lastAudioDurationRef.current,
        });
      }
    } catch (err) {
      setBridgeError(err instanceof Error ? err.message : 'Translation request failed.');
    } finally {
      setTranslating(false);
    }
  };

  const startMicCapture = async (target: 'thought' | 'speaking') => {
    setMicNotice(null);
    setBridgeError(null);
    if (!micGuard.allowed) {
      setMicNotice(micGuard.reason || 'Live call is active.');
      return;
    }
    if (recordingFor) return;

    const recorder = createPracticeAudioRecorder({
      isLiveCallActive: isCallActive,
      onLevel: (rms) => setMicLevel(rms),
      onAutoStopped: () => {
        void finishMicCapture(target);
      },
      onError: (err) => {
        setRecordingFor(null);
        setMicNotice(err.message);
      },
    });
    recorderRef.current = recorder;

    try {
      await recorder.start();
      setRecordingFor(target);
    } catch (err) {
      recorderRef.current = null;
      setRecordingFor(null);
      setMicNotice(err instanceof Error ? err.message : 'Could not start microphone.');
    }
  };

  const cancelMicCapture = async () => {
    await recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecordingFor(null);
    setMicLevel(0);
  };

  const finishMicCapture = async (target: 'thought' | 'speaking') => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    recorderRef.current = null;
    setRecordingFor(null);
    setMicLevel(0);
    setTranscribingMic(true);
    setMicNotice(null);

    try {
      const collected = await recorder.stopAndCollect();
      lastAudioDurationRef.current = collected.durationSeconds;
      if (!collected.audioBase64Pcm16) {
        setMicNotice('No microphone audio captured. Try speaking slightly longer.');
        return;
      }

      const transcribed = await transcribePracticeAudio({
        audioBase64Pcm16: collected.audioBase64Pcm16,
        sampleRate: collected.sampleRate,
        mode: target === 'thought' ? 'bridge' : 'pronunciation',
        expectedLanguage: target === 'thought' ? sourceLang : 'English',
        expectedTargetText: target === 'speaking' ? selectedTargetPhrase : undefined,
        accessToken,
      });

      if (transcribed.status !== 'ok' || !transcribed.transcript) {
        setMicNotice(transcribed.error || 'No clear speech was detected.');
        return;
      }

      if (target === 'thought') {
        setThought(transcribed.transcript);
        setInputModality('voice');
        await runTranslation(transcribed.transcript, 'voice');
      } else {
        setSpokenAttemptText(transcribed.transcript);
        await evaluateSpokenPhrase(transcribed.transcript, collected.durationSeconds);
      }
    } catch (err) {
      setMicNotice(err instanceof Error ? err.message : 'Voice processing failed.');
    } finally {
      setTranscribingMic(false);
    }
  };

  const evaluateSpokenPhrase = async (spokenText: string, durationSec: number | null = null) => {
    if (!result) return;
    setEvaluatingSpeaking(true);
    setSpeakingFeedback(null);
    try {
      const intendedMeaning =
        result.structureExplanation || result.naturalEnglish || result.simpleEnglish || thought.trim();
      const res = await evaluateBridgeSpeakingAttempt({
        sourceLanguage: sourceLang,
        intendedMeaning,
        targetEnglish: selectedTargetPhrase,
        acceptedAlternatives: result.acceptedAlternatives,
        recognizedAttempt: spokenText,
        bilingualMode: (profile.bilingualMode as BilingualModeId) || 'balanced_bilingual',
        accessToken,
      });
      if (res.status !== 'ok' || !res.evaluation) {
        setMicNotice(res.error || 'Could not evaluate spoken response.');
        return;
      }
      setSpeakingFeedback(res.evaluation);

      if (educationalMemoryConsent) {
        onSaveBridgeRecord({
          id: `bridge-${Date.now()}`,
          sourceLanguage: sourceLang,
          bilingualMode: (profile.bilingualMode as BilingualModeId) || 'balanced_bilingual',
          inputModality,
          originalExpression: thought.trim(),
          naturalEnglish: result.naturalEnglish || result.simpleEnglish || '',
          recognizedAttempt: spokenText,
          semanticMatch: res.evaluation.semanticallyEquivalent,
          practicedAt: new Date().toISOString(),
          analyticsDurationSeconds: durationSec ?? lastAudioDurationRef.current,
        });
      }
    } catch (err) {
      setMicNotice(err instanceof Error ? err.message : 'Could not evaluate speaking.');
    } finally {
      setEvaluatingSpeaking(false);
    }
  };

  const activeBilingualMode =
    (profile.bilingualMode as BilingualModeId) || 'balanced_bilingual';

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Native Language Bridge"
        subtitle="Think naturally in your native language or mixed speech, then practice expressing the exact meaning in natural English."
        action={<Badge tone="cyan">Multilingual Speaking</Badge>}
      />

      <Card className="space-y-3 p-5">
        <div>
          <h2 className="text-sm font-semibold text-[#172335]">Progressive Bilingual Support Mode</h2>
          <p className="text-xs text-[#657080]">
            Choose how much native-language scaffolding ENE provides here and during Live Companion sessions. Switch freely anytime.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {BILINGUAL_MODES.map((mode) => {
            const active = activeBilingualMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onChangeBilingualMode(mode.id)}
                className={`rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-[#007D80] bg-[#E6F3F3]/60 text-[#172335]'
                    : 'border-[#E6E2DA] bg-[#FFFFFF] text-[#4E5A6A] hover:bg-[#FAF8F4]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#172335]">{mode.label}</span>
                  {active && <Badge tone="emerald">Active</Badge>}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#657080]">{mode.description}</p>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[230px_minmax(0,1fr)]">
          <FieldLabel label="Native / Mixed Language">
            <SelectInput value={sourceLang} onChange={(e) => setSourceLang(e.target.value)}>
              {NATIVE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </SelectInput>
            <p className="mt-1.5 text-[11px] text-[#657080]">
              Native script, Romanized spelling, or mixed English + {sourceLang} all work naturally.
            </p>
          </FieldLabel>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#4E5A6A]">
              Type or speak what you want to say
            </label>
            <textarea
              rows={3}
              value={thought}
              onChange={(e) => {
                setThought(e.target.value);
                setInputModality('text');
              }}
              placeholder={`e.g., "Nenu office ki late ayyanu traffic valla" or type in ${sourceLang} script or English...`}
              className="w-full resize-none rounded-xl border border-[#DDD8CE] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#172335] placeholder:text-[#8B95A3] focus:border-[#007D80] focus:outline-none focus:ring-2 focus:ring-[#007D80]/20"
            />
          </div>
        </div>

        {!micGuard.allowed && (
          <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FEF6E7] px-3.5 py-2.5 text-xs text-[#9A5B0B]">
            {micGuard.reason}
          </div>
        )}

        {micNotice && (
          <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FEF6E7] px-3.5 py-2.5 text-xs text-[#9A5B0B]">
            {micNotice}
          </div>
        )}

        {bridgeError && (
          <div className="rounded-xl border border-[#E11D48]/30 bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#9F1239]">
            {bridgeError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {recordingFor === 'thought' ? (
              <>
                <Button size="sm" onClick={() => void finishMicCapture('thought')}>
                  Stop & Transcribe ({Math.round(Math.min(1, micLevel * 6) * 100)}%)
                </Button>
                <Button variant="ghost" size="sm" onClick={() => void cancelMicCapture()}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                disabled={!micGuard.allowed || recordingFor !== null || transcribingMic}
                onClick={() => void startMicCapture('thought')}
              >
                <MicIcon className="h-3.5 w-3.5" />
                {transcribingMic ? 'Listening & Transcribing...' : 'Speak Thought'}
              </Button>
            )}
            <span className="text-[11px] text-[#657080]">
              {!educationalMemoryConsent
                ? 'Memory consent off: results stay temporary on screen.'
                : 'Audio is transcribed transiently and never stored.'}
            </span>
          </div>

          <Button
            size="sm"
            disabled={translating || transcribingMic || !thought.trim()}
            onClick={() => void runTranslation(thought, inputModality)}
          >
            <LanguagesIcon className="h-3.5 w-3.5" />
            {translating ? 'Translating...' : 'Express in English'}
          </Button>
        </div>
      </Card>

      {result && (
        <div className="space-y-5">
          {result.status === 'clarification_needed' && result.clarificationQuestion && (
            <Card className="border-[#F59E0B]/40 bg-[#FEF6E7]/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="amber">Quick Clarification Helpful</Badge>
                <span className="text-[11px] text-[#7D4B09]">Tentative versions shown below</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#172335]">
                {result.clarificationQuestion}
              </p>
            </Card>
          )}

          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="cyan">{result.sourceLanguage}</Badge>
                <span className="text-xs font-medium text-[#4E5A6A]">
                  Original thought: <strong className="text-[#172335]">{result.originalExpression}</strong>
                </span>
              </div>
              {audioMessage && <span className="text-xs text-[#9A5B0B]">{audioMessage}</span>}
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {(
                [
                  {
                    key: 'simple' as const,
                    title: 'Simple English',
                    subtitle: 'Easy & direct',
                    text: result.simpleEnglish || result.naturalEnglish || '',
                  },
                  {
                    key: 'natural' as const,
                    title: 'Natural Conversational',
                    subtitle: 'Warm everyday phrasing',
                    text: result.naturalEnglish || result.simpleEnglish || '',
                  },
                  {
                    key: 'professional' as const,
                    title: 'Professional / Polite',
                    subtitle: 'Workplace or formal',
                    text: result.professionalEnglish || result.naturalEnglish || '',
                  },
                ]
              ).map((item) => {
                const selected = practiceTone === item.key;
                return (
                  <div
                    key={item.key}
                    className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                      selected
                        ? 'border-[#007D80] bg-[#E6F3F3]/45'
                        : 'border-[#E6E2DA] bg-[#FAF8F4]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#172335]">{item.title}</span>
                        <span className="text-[11px] text-[#657080]">{item.subtitle}</span>
                      </div>
                      <p className="mt-2 text-sm font-medium leading-relaxed text-[#172335]">
                        {item.text}
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handlePlayAudio(item.text, false)}
                      >
                        <VolumeIcon className="h-3.5 w-3.5" />
                        Listen
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePlayAudio(item.text, true)}
                      >
                        Slow
                      </Button>
                      <Button
                        variant={selected ? 'primary' : 'ghost'}
                        size="sm"
                        onClick={() => {
                          setPracticeTone(item.key);
                          setSpeakingFeedback(null);
                        }}
                      >
                        Practice This
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {result.structureExplanation && (
              <div className="space-y-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F4] p-4">
                <p className="text-xs font-semibold text-[#172335]">Why this phrasing works</p>
                <p className="text-xs leading-relaxed text-[#4E5A6A]">{result.structureExplanation}</p>
                {result.nativeExplanation && activeBilingualMode !== 'english_immersion' && (
                  <p className="border-t border-[#E6E2DA] pt-2 text-xs leading-relaxed text-[#005D60]">
                    <strong className="font-semibold">{sourceLang} Note: </strong>
                    {result.nativeExplanation}
                  </p>
                )}
                <p className="text-[11px] text-[#657080]">
                  Audio playback uses your browser&apos;s device speech voice (separate from your Gemini Live tutor voice).
                </p>
              </div>
            )}
          </Card>

          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#172335]">
                  Say It Out Loud ({practiceTone === 'simple' ? 'Simple' : practiceTone === 'professional' ? 'Professional' : 'Natural'})
                </h3>
                <p className="text-xs text-[#657080]">
                  Speak your own version—any clear English phrasing with the same meaning is welcomed.
                </p>
              </div>
              <Badge tone="slate">Target: &ldquo;{selectedTargetPhrase}&rdquo;</Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {recordingFor === 'speaking' ? (
                <>
                  <Button size="sm" onClick={() => void finishMicCapture('speaking')}>
                    Stop & Check Speaking
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void cancelMicCapture()}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  disabled={!micGuard.allowed || recordingFor !== null || transcribingMic || evaluatingSpeaking}
                  onClick={() => void startMicCapture('speaking')}
                >
                  <MicIcon className="h-3.5 w-3.5" />
                  {transcribingMic || evaluatingSpeaking ? 'Checking Speaking...' : 'Record Spoken Attempt'}
                </Button>
              )}
            </div>

            {spokenAttemptText && (
              <div className="space-y-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F4] p-3.5">
                <p className="text-xs text-[#657080]">
                  Recognized speech: <strong className="text-[#172335]">&ldquo;{spokenAttemptText}&rdquo;</strong>
                </p>
                {speakingFeedback && (
                  <div className="space-y-2 border-t border-[#E6E2DA] pt-2">
                    <Badge
                      tone={
                        speakingFeedback.matchQuality === 'strong_match'
                          ? 'emerald'
                          : speakingFeedback.matchQuality === 'understandable_variation'
                            ? 'cyan'
                            : 'amber'
                      }
                    >
                      {speakingFeedback.matchQuality === 'strong_match'
                        ? 'Clear & Natural'
                        : speakingFeedback.matchQuality === 'understandable_variation'
                          ? 'Meaning Understood (Valid Variation)'
                          : 'Needs a Little Polish'}
                    </Badge>
                    <p className="text-xs leading-relaxed text-[#172335]">
                      {speakingFeedback.feedbackEnglish}
                    </p>
                    {speakingFeedback.feedbackNative && (
                      <p className="text-xs leading-relaxed text-[#005D60]">
                        {speakingFeedback.feedbackNative}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4E5A6A]">
                      <span>Try smoothly: <strong>{speakingFeedback.suggestedRefinement}</strong></span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePlayAudio(speakingFeedback.suggestedRefinement, false)}
                      >
                        <VolumeIcon className="h-3.5 w-3.5" />
                        Hear It
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>

          {result.importantVocabulary.length > 0 && (
            <Card className="space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#172335]">Key Expressions to Keep</h3>
                <Badge tone="slate">{result.importantVocabulary.length} items</Badge>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {result.importantVocabulary.map((vocab) => {
                  const alreadySaved = savedMeaningKeys.has(vocab.wordOrExpression.trim().toLowerCase());
                  return (
                    <div
                      key={vocab.wordOrExpression}
                      className="flex flex-col justify-between rounded-xl border border-[#E6E2DA] bg-[#FAF8F4] p-3.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#172335]">
                            {vocab.wordOrExpression}
                          </span>
                          <Badge tone="slate">{vocab.appropriateUsage}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-[#4E5A6A]">{vocab.simpleMeaning}</p>
                        <p className="mt-1 text-[11px] italic text-[#657080]">
                          &ldquo;{vocab.naturalExample}&rdquo;
                        </p>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handlePlayAudio(vocab.wordOrExpression, false)}
                        >
                          <VolumeIcon className="h-3.5 w-3.5" />
                          Listen
                        </Button>
                        <Button
                          variant={alreadySaved ? 'ghost' : 'secondary'}
                          size="sm"
                          disabled={alreadySaved}
                          onClick={() =>
                            onSaveVocabularyWord({
                              wordOrExpression: vocab.wordOrExpression,
                              simpleMeaning: vocab.simpleMeaning,
                              naturalExample: vocab.naturalExample,
                              nativeLanguageMeaning: vocab.nativeMeaning,
                              usageExplanation: `Saved from Native Bridge (${sourceLang})`,
                              category: vocab.appropriateUsage || 'everyday',
                            })
                          }
                        >
                          <BookIcon className="h-3.5 w-3.5" />
                          {alreadySaved ? 'In Vocabulary Vault' : 'Save to Vault'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#172335]">Recent Bridge Practice</h3>
          {bridgeRecords.length > 0 && (
            <Button variant="ghost" size="sm" onClick={onClearBridgeRecords}>
              <TrashIcon className="h-3.5 w-3.5" />
              Clear History
            </Button>
          )}
        </div>

        {bridgeRecords.length === 0 ? (
          <EmptyState
            icon={<LanguagesIcon className="h-5 w-5" />}
            title="No bridge history yet"
            description="Your translated native thoughts and speaking checks will appear here when educational memory consent is enabled."
          />
        ) : (
          <div className="space-y-2.5">
            {bridgeRecords.slice(0, 8).map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#E6E2DA] bg-[#FAF8F4] px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="slate">{rec.sourceLanguage}</Badge>
                    <Badge tone="cyan">{rec.inputModality}</Badge>
                    {typeof rec.semanticMatch === 'boolean' && (
                      <Badge tone={rec.semanticMatch ? 'emerald' : 'amber'}>
                        {rec.semanticMatch ? 'Spoken Match' : 'Keep Practicing'}
                      </Badge>
                    )}
                  </div>
                  {rec.originalExpression && (
                    <p className="text-xs text-[#657080]">{rec.originalExpression}</p>
                  )}
                  <p className="text-xs font-medium text-[#172335]">{rec.naturalEnglish}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (rec.originalExpression) setThought(rec.originalExpression);
                    setSourceLang(rec.sourceLanguage);
                  }}
                >
                  Load
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
