import { useState } from 'react';
import {
  CONFIDENCE_LEVELS,
  CORRECTION_MODES,
  ENGLISH_LEVELS,
  LEARNING_GOAL_PRESETS,
  NATIVE_LANGUAGES,
  type CorrectionModeId,
  type EnglishLevelId,
  type LearnerProfile,
  type NativeLanguage,
  type TutorId,
} from '../../shared/personalization.mjs';
import { TutorGrid } from '../components/TutorGrid.tsx';
import { Badge, Button, Card, FieldLabel, SelectInput, TextInput } from '../components/ui/Primitives.tsx';

interface OnboardingPageProps {
  initialProfile: LearnerProfile;
  onComplete: (profile: LearnerProfile) => void;
  onSkip: () => void;
}

const TOTAL_STEPS = 4;

export function OnboardingPage({ initialProfile, onComplete, onSkip }: OnboardingPageProps) {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<LearnerProfile>({ ...initialProfile });

  const patchDraft = (patch: Partial<LearnerProfile>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  return (
    <div className="min-h-screen bg-[#060913] px-4 py-8 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="cyan">Step {step} of {TOTAL_STEPS}</Badge>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">
              Personalize your ENE companion
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              These preferences shape how your AI tutor speaks, adapts, and supports you. You can
              skip optional fields or change anything later in Settings.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onSkip}>
            Skip to Dashboard
          </Button>
        </div>

        {/* Step progress bar */}
        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-gradient-to-r from-blue-500 to-cyan-400' : 'bg-slate-800'
              }`}
            />
          ))}
        </div>

        <Card className="p-6 sm:p-8">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Who are you & what is your native language?</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Knowing your preferred language lets your tutor help naturally when you mix words
                  or want an explanation.
                </p>
              </div>

              <FieldLabel label="Preferred Name (Optional)" hint="Used by your tutor in greetings and conversation.">
                <TextInput
                  maxLength={50}
                  value={draft.learnerName}
                  onChange={(e) => patchDraft({ learnerName: e.target.value })}
                  placeholder="e.g., Srinadh, Priya, Karthik"
                />
              </FieldLabel>

              <div>
                <span className="mb-2 block text-xs font-medium text-slate-300">Native Language</span>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {NATIVE_LANGUAGES.map((lang) => {
                    const selected = draft.nativeLanguage === lang;
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => patchDraft({ nativeLanguage: lang as NativeLanguage })}
                        className={`rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${
                          selected
                            ? 'border-cyan-500 bg-cyan-950/50 text-white'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Current comfort & English level</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Your tutor adjusts vocabulary, sentence length, and pacing to match your comfort.
                </p>
              </div>

              <div>
                <span className="mb-2 block text-xs font-medium text-slate-300">English Proficiency</span>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {ENGLISH_LEVELS.map((level) => {
                    const selected = draft.englishLevel === level.id;
                    return (
                      <button
                        key={level.id}
                        type="button"
                        onClick={() => patchDraft({ englishLevel: level.id as EnglishLevelId })}
                        className={`rounded-xl border p-4 text-left transition ${
                          selected
                            ? 'border-cyan-500 bg-cyan-950/40 text-white'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <p className="text-sm font-semibold">{level.label}</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">{level.guidance}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <FieldLabel label="Speaking Confidence (Optional)">
                <SelectInput
                  value={draft.confidenceLevel}
                  onChange={(e) => patchDraft({ confidenceLevel: e.target.value })}
                >
                  {CONFIDENCE_LEVELS.map((conf) => (
                    <option key={conf} value={conf}>
                      {conf}
                    </option>
                  ))}
                </SelectInput>
              </FieldLabel>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Your goals & conversation interests</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Pick a focus area or share topics you genuinely enjoy talking about.
                </p>
              </div>

              <FieldLabel label="Primary Learning Goal">
                <TextInput
                  maxLength={140}
                  value={draft.learningGoal}
                  onChange={(e) => patchDraft({ learningGoal: e.target.value })}
                  placeholder="What would you like to practice?"
                />
              </FieldLabel>

              <div className="flex flex-wrap gap-2">
                {LEARNING_GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => patchDraft({ learningGoal: preset })}
                    className={`rounded-full border px-3 py-1.5 text-xs transition ${
                      draft.learningGoal === preset
                        ? 'border-cyan-500 bg-cyan-950/50 text-cyan-200'
                        : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <FieldLabel
                label="Conversation Interests (Optional)"
                hint="Helps your tutor bring up relatable everyday topics."
              >
                <TextInput
                  maxLength={160}
                  value={draft.interests}
                  onChange={(e) => patchDraft({ interests: e.target.value })}
                  placeholder="e.g., Movies, cricket, technology, college life, travel"
                />
              </FieldLabel>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-white">Choose your tutor & feedback style</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Each tutor uses a distinct verified Gemini Live voice and conversational approach.
                </p>
              </div>

              <TutorGrid
                selectedTutorId={draft.tutorId}
                onSelectTutor={(tutorId: TutorId) => patchDraft({ tutorId })}
                compact
              />

              <div>
                <span className="mb-2 block text-xs font-medium text-slate-300">
                  Grammar Correction Preference
                </span>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {CORRECTION_MODES.map((mode) => {
                    const selected = draft.correctionMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => patchDraft({ correctionMode: mode.id as CorrectionModeId })}
                        className={`rounded-xl border p-3.5 text-left transition ${
                          selected
                            ? 'border-cyan-500 bg-cyan-950/40 text-white'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <p className="text-sm font-semibold">{mode.label}</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">{mode.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="mt-8 flex items-center justify-between border-t border-slate-800 pt-5">
            <Button
              variant="secondary"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              Back
            </Button>

            {step < TOTAL_STEPS ? (
              <Button onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}>
                Continue
              </Button>
            ) : (
              <Button onClick={() => onComplete(draft)}>
                Save & Enter Dashboard
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
