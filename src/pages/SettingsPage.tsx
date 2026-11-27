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
import { ShieldIcon } from '../components/ui/Icons.tsx';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  FieldLabel,
  SectionHeader,
  SelectInput,
  TextInput,
} from '../components/ui/Primitives.tsx';
import { exportLearnerDataJson, type LearnerMemoryState } from '../storage/learnerMemory.ts';

interface SettingsPageProps {
  memory: LearnerMemoryState;
  isCallActive: boolean;
  onUpdateProfile: (patch: Partial<LearnerProfile>) => void;
  onClearObservations: () => void;
  onClearHistory: () => void;
  onResetAll: () => void;
  onRerunOnboarding: () => void;
}

export function SettingsPage({
  memory,
  isCallActive,
  onUpdateProfile,
  onClearObservations,
  onClearHistory,
  onResetAll,
  onRerunOnboarding,
}: SettingsPageProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [exported, setExported] = useState(false);

  const handleExport = () => {
    const json = exportLearnerDataJson(memory);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ene-learner-data-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setExported(true);
    setTimeout(() => setExported(false), 2000);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Settings & Preferences"
        subtitle="Preferences save locally and apply on your next conversation without disrupting an active call."
        action={
          <Button variant="secondary" size="sm" onClick={onRerunOnboarding}>
            Re-run Onboarding
          </Button>
        }
      />

      {isCallActive && (
        <div className="rounded-xl border border-[#F2D59F] bg-[#FEF8EC] px-4 py-3 text-xs text-[#94580A]">
          A live call is currently active. Preference changes will take effect on your next call.
        </div>
      )}

      <Card className="space-y-5 p-6">
        <h2 className="text-base font-semibold text-[#172335]">Learner Profile</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FieldLabel label="Preferred Name">
            <TextInput
              maxLength={50}
              value={memory.profile.learnerName}
              onChange={(e) => onUpdateProfile({ learnerName: e.target.value })}
              placeholder="Optional"
            />
          </FieldLabel>

          <FieldLabel label="Native Language">
            <SelectInput
              value={memory.profile.nativeLanguage}
              onChange={(e) => onUpdateProfile({ nativeLanguage: e.target.value as NativeLanguage })}
            >
              {NATIVE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </SelectInput>
          </FieldLabel>

          <FieldLabel label="English Proficiency">
            <SelectInput
              value={memory.profile.englishLevel}
              onChange={(e) => onUpdateProfile({ englishLevel: e.target.value as EnglishLevelId })}
            >
              {ENGLISH_LEVELS.map((lvl) => (
                <option key={lvl.id} value={lvl.id}>
                  {lvl.label}
                </option>
              ))}
            </SelectInput>
          </FieldLabel>

          <FieldLabel label="Speaking Confidence">
            <SelectInput
              value={memory.profile.confidenceLevel}
              onChange={(e) => onUpdateProfile({ confidenceLevel: e.target.value })}
            >
              {CONFIDENCE_LEVELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectInput>
          </FieldLabel>

          <FieldLabel label="Grammar Correction Mode">
            <SelectInput
              value={memory.profile.correctionMode}
              onChange={(e) => onUpdateProfile({ correctionMode: e.target.value as CorrectionModeId })}
            >
              {CORRECTION_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </SelectInput>
          </FieldLabel>

          <FieldLabel label="Conversation Interests">
            <TextInput
              maxLength={160}
              value={memory.profile.interests}
              onChange={(e) => onUpdateProfile({ interests: e.target.value })}
              placeholder="e.g., Technology, movies, travel"
            />
          </FieldLabel>
        </div>

        <div className="space-y-2">
          <FieldLabel label="Learning Goal">
            <TextInput
              maxLength={140}
              value={memory.profile.learningGoal}
              onChange={(e) => onUpdateProfile({ learningGoal: e.target.value })}
            />
          </FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            {LEARNING_GOAL_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onUpdateProfile({ learningGoal: preset })}
                className={`rounded-full border px-3 py-1 text-xs transition ${
                  memory.profile.learningGoal === preset
                    ? 'border-[#007D80] bg-[#E6F3F3] text-[#005D60]'
                    : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#657080] hover:bg-[#F5F2EC]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-[#172335]">Preferred AI Tutor</h2>
        <TutorGrid
          selectedTutorId={memory.profile.tutorId}
          onSelectTutor={(tutorId: TutorId) => onUpdateProfile({ tutorId })}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="space-y-3 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#172335]">Visual Theme</h2>
            <Badge tone="cyan">Warm Ivory & Teal</Badge>
          </div>
          <p className="text-sm leading-relaxed text-[#657080]">
            ENE uses a calm warm-ivory canvas (#F9F7F3) with high-contrast navy typography and teal
            accents designed for comfortable daily speaking practice.
          </p>
        </Card>

        <Card className="space-y-4 p-6">
          <div className="flex items-center gap-2.5">
            <ShieldIcon className="h-5 w-5 text-[#007D80]" />
            <h2 className="text-base font-semibold text-[#172335]">Privacy & Local Data</h2>
          </div>
          <p className="text-xs leading-relaxed text-[#657080]">
            API credentials remain exclusively on your backend server. Camera video is never stored
            or recorded. Stored locally: {memory.observations.length} session notes and{' '}
            {memory.sessions.length} recorded conversations.
          </p>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={handleExport}>
              {exported ? 'Exported JSON' : 'Export Local Data'}
            </Button>
            {memory.observations.length > 0 && (
              <Button variant="secondary" size="sm" onClick={onClearObservations}>
                Clear Session Notes
              </Button>
            )}
            {memory.sessions.length > 0 && (
              <Button variant="secondary" size="sm" onClick={onClearHistory}>
                Clear Call History
              </Button>
            )}
            <Button variant="danger" size="sm" onClick={() => setConfirmReset(true)}>
              Reset All Data
            </Button>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset all local ENE data?"
        description="This clears your saved preferences, session notes, and conversation history from this browser."
        confirmLabel="Reset Everything"
        onConfirm={() => {
          onResetAll();
          setConfirmReset(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
