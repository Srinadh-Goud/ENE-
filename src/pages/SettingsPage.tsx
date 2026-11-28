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
import { BILINGUAL_MODES } from '../../shared/pronunciationAndBridge.mjs';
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
import type { LearningMemoryState } from '../learning/types.ts';
import type { BilingualModeId } from '../practice/types.ts';
import {
  exportLearnerDataJson,
  exportStudyDataJson,
  type LearnerMemoryState,
} from '../storage/learnerMemory.ts';

interface SettingsPageProps {
  memory: LearnerMemoryState;
  learningMemory: LearningMemoryState;
  practiceCount?: number;
  roleplayCount?: number;
  adaptiveStudySummary?: {
    selectedPathwayId?: string | null;
    completedActivitiesCount?: number;
    completedRoleplaysCount?: number;
    difficultyOverride?: string | null;
  };
  isCallActive: boolean;
  authMode: 'guest' | 'authenticated';
  userEmail: string | null;
  emailConfirmed: boolean;
  onUpdateProfile: (patch: Partial<LearnerProfile>) => void;
  onToggleTranscriptConsent: (consent: boolean) => void;
  onToggleAnalyticsConsent: (consent: boolean) => void;
  onToggleFeedbackConsent: (consent: boolean) => void;
  onToggleEducationalMemoryConsent: (consent: boolean) => void;
  onToggleStudyConsent: (consent: boolean) => void;
  onClearObservations: () => void;
  onClearHistory: () => void;
  onClearVocabulary: () => void;
  onClearMistakes: () => void;
  onClearPracticeHistory?: () => void;
  onClearRoleplayHistory?: () => void;
  onResetAll: () => void;
  onRerunOnboarding: () => void;
  onSignOut: () => void;
  onOpenAuth: () => void;
  onDeleteAccount: () => Promise<string | null>;
}

export function SettingsPage({
  memory,
  learningMemory,
  practiceCount = 0,
  roleplayCount = 0,
  adaptiveStudySummary,
  isCallActive,
  authMode,
  userEmail,
  emailConfirmed,
  onUpdateProfile,
  onToggleTranscriptConsent,
  onToggleAnalyticsConsent,
  onToggleFeedbackConsent,
  onToggleEducationalMemoryConsent,
  onToggleStudyConsent,
  onClearObservations,
  onClearHistory,
  onClearVocabulary,
  onClearMistakes,
  onClearPracticeHistory,
  onClearRoleplayHistory,
  onResetAll,
  onRerunOnboarding,
  onSignOut,
  onOpenAuth,
  onDeleteAccount,
}: SettingsPageProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [accountStatusMsg, setAccountStatusMsg] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [exported, setExported] = useState(false);
  const [studyExported, setStudyExported] = useState(false);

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

  const handleStudyExport = () => {
    const json = exportStudyDataJson(memory, adaptiveStudySummary);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ene-study-export-${memory.participantId}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStudyExported(true);
    setTimeout(() => setStudyExported(false), 2000);
  };

  return (
    <div className="space-y-5">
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

          <FieldLabel label="Progressive Bilingual Support Mode">
            <SelectInput
              value={memory.profile.bilingualMode || 'balanced_bilingual'}
              onChange={(e) => onUpdateProfile({ bilingualMode: e.target.value as BilingualModeId })}
            >
              {BILINGUAL_MODES.map((bm) => (
                <option key={bm.id} value={bm.id}>
                  {bm.label}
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="min-w-0 space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#172335]">Visual Theme</h2>
            <Badge tone="cyan">Warm Ivory & Teal</Badge>
          </div>
          <p className="text-sm leading-relaxed text-[#657080]">
            ENE uses a calm warm-ivory canvas (#F9F7F3) with high-contrast navy typography and teal
            accents designed for comfortable daily speaking practice.
          </p>
        </Card>

        <Card className="min-w-0 space-y-3.5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <ShieldIcon className="h-5 w-5 shrink-0 text-[#007D80]" />
              <h2 className="text-base font-semibold text-[#172335]">Account, Consent & Privacy</h2>
            </div>
            <Badge tone={authMode === 'authenticated' ? 'emerald' : 'amber'}>
              {authMode === 'authenticated' ? 'Signed In' : 'Guest Mode'}
            </Badge>
          </div>

          {authMode === 'authenticated' ? (
            <div className="space-y-2 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5 text-xs">
              <p className="break-words text-[#172335]">
                Account: <strong className="break-all">{userEmail ?? 'Authenticated user'}</strong>{' '}
                <span className="text-[#657080]">
                  ({emailConfirmed ? 'Email verified' : 'Verification pending'})
                </span>
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F2D59F] bg-[#FEF8EC] p-3.5 text-xs text-[#94580A]">
              <span>Guest preferences stay in this browser and are not synced permanently.</span>
              <Button size="sm" onClick={onOpenAuth}>
                Create Account / Sign In
              </Button>
            </div>
          )}

          {/* Transcript & HAI Study Consent (applies equally to guests and signed-in users) */}
          <div className="space-y-2.5 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3.5 text-xs">
            <label className="flex items-start gap-2.5 text-[#172335]">
              <input
                type="checkbox"
                checked={memory.transcriptConsent}
                onChange={(e) => onToggleTranscriptConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#007D80]"
              />
              <span>
                <strong>Save conversation transcripts</strong>{' '}
                <span className="text-[#657080]">
                  (When unchecked, session duration metadata may save, while spoken/typed transcript
                  text and utterance notes are not stored.)
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-[#172335]">
              <input
                type="checkbox"
                checked={memory.analyticsConsent}
                onChange={(e) => onToggleAnalyticsConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#007D80]"
              />
              <span>
                <strong>Save speech analytics metrics</strong>{' '}
                <span className="text-[#657080]">
                  (Stores timing, turn counts, pause metrics, speaking rate, and pitch summary on
                  your sessions. Raw audio and camera video are never stored.)
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-[#172335]">
              <input
                type="checkbox"
                checked={memory.feedbackConsent}
                onChange={(e) => onToggleFeedbackConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#007D80]"
              />
              <span>
                <strong>Save AI educational feedback</strong>{' '}
                <span className="text-[#657080]">
                  (Stores grammar corrections, natural alternatives, vocabulary notes, and practice
                  suggestions alongside your sessions.)
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-[#172335]">
              <input
                type="checkbox"
                checked={memory.educationalMemoryConsent}
                onChange={(e) => onToggleEducationalMemoryConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#007D80]"
              />
              <span>
                <strong>Enable adaptive educational memory</strong>{' '}
                <span className="text-[#657080]">
                  (Builds Mistake Memory and Vocabulary Vault from reviews and shares a short focus
                  summary at the start of future voice calls. Turning this off disables future tutor memory.)
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-[#172335]">
              <input
                type="checkbox"
                checked={memory.studyConsent}
                onChange={(e) => onToggleStudyConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#007D80]"
              />
              <span>
                <strong>Optional HAI research study consent</strong>{' '}
                <span className="text-[#657080]">
                  (Pseudonymous ID: <code className="font-mono">{memory.participantId}</code> —
                  enables anonymized session-metric export excluding name, email, and raw transcripts.)
                </span>
              </span>
            </label>
          </div>

          {accountStatusMsg && (
            <p className="text-xs text-[#007D80]">{accountStatusMsg}</p>
          )}

          <p className="text-xs leading-relaxed text-[#657080]">
            API credentials remain exclusively on your backend server. Raw microphone audio and
            camera video are never recorded. Stored: {memory.observations.length} session notes,{' '}
            {memory.sessions.length} recorded conversations, {learningMemory.vocabulary.length} vocabulary
            items, and {learningMemory.mistakes.length} tracked grammar concepts.
          </p>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={handleExport}>
              {exported ? 'Exported JSON' : 'Export Data'}
            </Button>
            {memory.studyConsent && (
              <Button variant="secondary" size="sm" onClick={handleStudyExport}>
                {studyExported ? 'Exported Study JSON' : 'Export Anonymized Study Data'}
              </Button>
            )}
            {learningMemory.vocabulary.length > 0 && (
              <Button variant="secondary" size="sm" onClick={onClearVocabulary}>
                Clear Vocabulary Vault
              </Button>
            )}
            {learningMemory.mistakes.length > 0 && (
              <Button variant="secondary" size="sm" onClick={onClearMistakes}>
                Clear Mistake Memory
              </Button>
            )}
            {practiceCount > 0 && onClearPracticeHistory && (
              <Button variant="secondary" size="sm" onClick={onClearPracticeHistory}>
                Clear Bridge & Pronunciation History
              </Button>
            )}
            {roleplayCount > 0 && onClearRoleplayHistory && (
              <Button variant="secondary" size="sm" onClick={onClearRoleplayHistory}>
                Clear Roleplay History
              </Button>
            )}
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
            {authMode === 'authenticated' ? (
              <>
                <Button variant="secondary" size="sm" onClick={onSignOut}>
                  Log Out
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={deletingAccount}
                  onClick={() => setConfirmDeleteAccount(true)}
                >
                  Delete Account & Data
                </Button>
              </>
            ) : (
              <Button variant="danger" size="sm" onClick={() => setConfirmReset(true)}>
                Reset Guest Data
              </Button>
            )}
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

      <ConfirmDialog
        open={confirmDeleteAccount}
        title="Delete your ENE account and personal data?"
        description="This permanently deletes your profile, saved sessions, transcripts, and learning records from Supabase PostgreSQL and signs you out."
        confirmLabel={deletingAccount ? 'Deleting...' : 'Delete Permanently'}
        onConfirm={() => {
          setDeletingAccount(true);
          void onDeleteAccount().then((msg) => {
            setDeletingAccount(false);
            setConfirmDeleteAccount(false);
            if (msg) setAccountStatusMsg(msg);
          });
        }}
        onCancel={() => setConfirmDeleteAccount(false)}
      />
    </div>
  );
}
