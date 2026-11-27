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
        subtitle="Changes save automatically to local storage and apply when you start your next call."
        action={
          <Button variant="secondary" size="sm" onClick={onRerunOnboarding}>
            Re-run Onboarding
          </Button>
        }
      />

      {isCallActive && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-xs text-amber-200">
          A live call is currently active. Preference edits will apply on your next call so your
          ongoing conversation stays uninterrupted.
        </div>
      )}

      {/* Profile & Learning */}
      <Card className="space-y-5 p-6">
        <h2 className="text-base font-semibold text-white">Learner Profile</h2>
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
                    ? 'border-cyan-500 bg-cyan-950/50 text-cyan-200'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Preferred Tutor */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-white">Preferred AI Tutor</h2>
        <TutorGrid
          selectedTutorId={memory.profile.tutorId}
          onSelectTutor={(tutorId: TutorId) => onUpdateProfile({ tutorId })}
        />
      </div>

      {/* Appearance & Privacy */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="space-y-3 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Appearance</h2>
            <Badge tone="cyan">Deep Navy & Charcoal</Badge>
          </div>
          <p className="text-sm leading-relaxed text-slate-400">
            ENE 2.0 uses a distraction-free dark navy/charcoal interface optimized for long
            speaking sessions. Additional theme customization is intentionally omitted until core
            learning studios are completed.
          </p>
        </Card>

        <Card className="space-y-4 p-6">
          <div className="flex items-center gap-2.5">
            <ShieldIcon className="h-5 w-5 text-cyan-300" />
            <h2 className="text-base font-semibold text-white">Privacy & Local Data</h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            Provider API credentials live exclusively in your backend environment and are never
            exposed to the browser. Your profile, {memory.observations.length} session notes, and{' '}
            {memory.sessions.length} saved call transcripts are stored locally.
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
