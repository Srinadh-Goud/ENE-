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
import { EneLogo } from '../components/ui/EneLogo.tsx';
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
    <div className="min-h-dvh bg-[#F9F7F3] px-4 py-5 text-[#172335] sm:px-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <EneLogo size="sm" showFullName />
          <Button variant="ghost" size="sm" onClick={onSkip}>
            Skip to Home
          </Button>
        </div>

        <div>
          <Badge tone="cyan">Step {step} of {TOTAL_STEPS}</Badge>
          <h1 className="mt-1.5 font-editorial text-[clamp(1.35rem,2.3vw,1.85rem)] font-semibold tracking-tight text-[#172335]">
            Personalize your ENE companion
          </h1>
          <p className="mt-0.5 text-sm text-[#657080]">
            Tell us how you prefer to practice. Every preference can be updated anytime in Settings.
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-[#007D80]' : 'bg-[#E0DCD5]'
              }`}
            />
          ))}
        </div>

        <Card className="p-5 sm:p-6">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-[#172335]">Your name & native language</h2>
                <p className="mt-1 text-sm text-[#657080]">
                  Your tutor uses your native language only to help explain or translate when needed.
                </p>
              </div>

              <FieldLabel label="Preferred Name (Optional)">
                <TextInput
                  maxLength={50}
                  value={draft.learnerName}
                  onChange={(e) => patchDraft({ learnerName: e.target.value })}
                  placeholder="e.g., Srinadh, Priya, Karthik"
                />
              </FieldLabel>

              <div>
                <span className="mb-2 block text-xs font-medium text-[#172335]">Native Language</span>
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
                            ? 'border-[#007D80] bg-[#E6F3F3] text-[#005D60]'
                            : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#172335] hover:bg-[#F5F2EC]'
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
                <h2 className="text-lg font-semibold text-[#172335]">Current English comfort & level</h2>
                <p className="mt-1 text-sm text-[#657080]">
                  Your tutor adapts vocabulary and pacing naturally to your comfort.
                </p>
              </div>

              <div>
                <span className="mb-2 block text-xs font-medium text-[#172335]">English Proficiency</span>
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
                            ? 'border-[#007D80] bg-[#E6F3F3]/70 text-[#172335]'
                            : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#172335] hover:bg-[#F5F2EC]'
                        }`}
                      >
                        <p className="text-sm font-semibold">{level.label}</p>
                        <p className="mt-1 text-xs leading-relaxed text-[#657080]">{level.guidance}</p>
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
                <h2 className="text-lg font-semibold text-[#172335]">Communication goals & interests</h2>
                <p className="mt-1 text-sm text-[#657080]">
                  Choose a focus area and topics you enjoy talking about.
                </p>
              </div>

              <FieldLabel label="Primary Communication Goal">
                <TextInput
                  maxLength={140}
                  value={draft.learningGoal}
                  onChange={(e) => patchDraft({ learningGoal: e.target.value })}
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
                        ? 'border-[#007D80] bg-[#E6F3F3] text-[#005D60]'
                        : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#657080] hover:bg-[#F5F2EC]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <FieldLabel label="Conversation Interests (Optional)">
                <TextInput
                  maxLength={160}
                  value={draft.interests}
                  onChange={(e) => patchDraft({ interests: e.target.value })}
                  placeholder="e.g., Movies, cricket, technology, college life"
                />
              </FieldLabel>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-[#172335]">Choose your AI tutor & feedback style</h2>
                <p className="mt-1 text-sm text-[#657080]">
                  Select the voice and style you feel most comfortable speaking with.
                </p>
              </div>

              <TutorGrid
                selectedTutorId={draft.tutorId}
                onSelectTutor={(tutorId: TutorId) => patchDraft({ tutorId })}
                compact
              />

              <div>
                <span className="mb-2 block text-xs font-medium text-[#172335]">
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
                            ? 'border-[#007D80] bg-[#E6F3F3]/70 text-[#172335]'
                            : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#172335] hover:bg-[#F5F2EC]'
                        }`}
                      >
                        <p className="text-sm font-semibold">{mode.label}</p>
                        <p className="mt-1 text-xs leading-relaxed text-[#657080]">{mode.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="mt-8 flex items-center justify-between border-t border-[#E0DCD5] pt-5">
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
              <Button onClick={() => onComplete(draft)}>Save & Start</Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
