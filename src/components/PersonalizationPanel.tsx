import { useState } from 'react';
import {
  CORRECTION_MODES,
  ENGLISH_LEVELS,
  LEARNING_GOAL_PRESETS,
  NATIVE_LANGUAGES,
  TUTOR_PROFILES,
  type CorrectionModeId,
  type EnglishLevelId,
  type LearnerProfile,
  type NativeLanguage,
  type TutorId,
} from '../../shared/personalization.mjs';

interface PersonalizationPanelProps {
  profile: LearnerProfile;
  observations: string[];
  isCallActive: boolean;
  onChangeProfile: (patch: Partial<LearnerProfile>) => void;
  onClearObservations: () => void;
  onResetPreferences: () => void;
}

export function PersonalizationPanel({
  profile,
  observations,
  isCallActive,
  onChangeProfile,
  onClearObservations,
  onResetPreferences,
}: PersonalizationPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const activeTutor = TUTOR_PROFILES.find((t) => t.id === profile.tutorId) ?? TUTOR_PROFILES[0];

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex items-center gap-2 text-sm font-semibold text-slate-200 hover:text-white"
        >
          <span className="inline-block w-4 text-center text-slate-400">{expanded ? '▾' : '▸'}</span>
          Personalization & Tutor Preferences
          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-normal text-cyan-300">
            {activeTutor.name} · {profile.nativeLanguage} · {profile.englishLevel}
          </span>
        </button>

        {isCallActive && (
          <span className="text-xs text-amber-300/90">
            Changes apply on your next call (active call stays uninterrupted)
          </span>
        )}
      </div>

      {expanded && (
        <div className="space-y-5 border-t border-slate-800 px-5 py-4">
          {/* Tutor Selector */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-400">
              AI Tutor Companion
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {TUTOR_PROFILES.map((tutor) => {
                const selected = tutor.id === profile.tutorId;
                return (
                  <button
                    key={tutor.id}
                    type="button"
                    onClick={() => onChangeProfile({ tutorId: tutor.id as TutorId })}
                    className={`rounded-xl border p-3 text-left transition ${
                      selected
                        ? 'border-cyan-500/70 bg-cyan-950/40 text-white'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{tutor.name}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                        {tutor.voiceName}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-cyan-300/90">{tutor.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{tutor.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Preferences Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-400">Your Name (Optional)</span>
              <input
                type="text"
                maxLength={50}
                value={profile.learnerName}
                onChange={(e) => onChangeProfile({ learnerName: e.target.value })}
                placeholder="e.g., Srinadh"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-400">Native Language</span>
              <select
                value={profile.nativeLanguage}
                onChange={(e) => onChangeProfile({ nativeLanguage: e.target.value as NativeLanguage })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                {NATIVE_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-400">English Level</span>
              <select
                value={profile.englishLevel}
                onChange={(e) => onChangeProfile({ englishLevel: e.target.value as EnglishLevelId })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                {ENGLISH_LEVELS.map((level) => (
                  <option key={level.id} value={level.id}>
                    {level.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-400">Correction Mode</span>
              <select
                value={profile.correctionMode}
                onChange={(e) => onChangeProfile({ correctionMode: e.target.value as CorrectionModeId })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                {CORRECTION_MODES.map((mode) => (
                  <option key={mode.id} value={mode.id}>
                    {mode.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Learning Goal & Interests */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-400">Learning Goal</span>
              <input
                type="text"
                maxLength={140}
                value={profile.learningGoal}
                onChange={(e) => onChangeProfile({ learningGoal: e.target.value })}
                placeholder="What would you like to improve?"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {LEARNING_GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangeProfile({ learningGoal: preset })}
                    className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                      profile.learningGoal === preset
                        ? 'border-cyan-500/60 bg-cyan-950/50 text-cyan-200'
                        : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-400">
                Conversation Interests (Optional)
              </span>
              <input
                type="text"
                maxLength={160}
                value={profile.interests}
                onChange={(e) => onChangeProfile({ interests: e.target.value })}
                placeholder="e.g., Cricket, movies, software engineering, college life"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <p className="mt-2 text-xs text-slate-500">
                {CORRECTION_MODES.find((m) => m.id === profile.correctionMode)?.description}
              </p>
            </div>
          </div>

          {/* Genuine Session Memory & Reset Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/50 px-3.5 py-2.5">
            <div className="text-xs text-slate-400">
              {observations.length > 0 ? (
                <span>
                  Saved session context ({observations.length}):{' '}
                  <span className="text-slate-300">{observations[observations.length - 1]}</span>
                </span>
              ) : (
                <span>No prior session context saved yet (recorded only from real calls).</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {observations.length > 0 && (
                <button
                  type="button"
                  onClick={onClearObservations}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
                >
                  Clear Memory
                </button>
              )}
              <button
                type="button"
                onClick={onResetPreferences}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
              >
                Reset Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
