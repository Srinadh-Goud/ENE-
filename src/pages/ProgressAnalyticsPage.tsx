import { useMemo, useState } from 'react';
import {
  DATE_RANGE_PRESETS,
  aggregateLearnerProgress,
  buildSessionReport,
  exportLearningSummaryJson,
  exportPhaseE6ResearchDatasetJson,
  exportSummaryCsv,
  type DateRangeFilter,
  type DateRangePresetId,
} from '../../shared/learnerAnalytics.mjs';
import { SessionReportView } from '../components/analytics/SessionReportView.tsx';
import {
  SimpleHorizontalBarChart,
  SimpleMetricLineChart,
} from '../components/analytics/ProgressCharts.tsx';
import {
  BookIcon,
  ChartIcon,
  HistoryIcon,
  LanguagesIcon,
  PhoneIcon,
  SpellCheckIcon,
  TheaterIcon,
  WaveformIcon,
} from '../components/ui/Icons.tsx';
import { Badge, Button, Card, EmptyState, SectionHeader, TextInput } from '../components/ui/Primitives.tsx';
import type { SessionFeedbackRecord } from '../feedback/types.ts';
import type { LearningMemoryState } from '../learning/types.ts';
import type { E4PracticeMemoryState } from '../practice/types.ts';
import type { E5AdaptiveMemoryState } from '../roleplay/types.ts';
import type { LearnerMemoryState } from '../storage/learnerMemory.ts';
import type { AppRoute } from '../types/navigation.ts';

type DashboardTab =
  | 'overview'
  | 'speaking'
  | 'grammar'
  | 'vocabulary'
  | 'practice_roleplay'
  | 'reports';

interface ProgressAnalyticsPageProps {
  memory: LearnerMemoryState;
  learningMemory: LearningMemoryState;
  practiceMemory: E4PracticeMemoryState;
  adaptiveMemory: E5AdaptiveMemoryState;
  authMode: 'guest' | 'authenticated';
  onNavigate: (route: AppRoute) => void;
  onOpenGrammarTopic: (topicId: string) => void;
  onOpenRoleplayScenario: (scenarioId: string) => void;
  onDismissRecommendation: (id: string) => void;
  onSaveVocabWord: (vocab: SessionFeedbackRecord['vocabularyRecommendations'][number], sessionId: string) => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function ProgressAnalyticsPage({
  memory,
  learningMemory,
  practiceMemory,
  adaptiveMemory,
  authMode,
  onNavigate,
  onOpenGrammarTopic,
  onOpenRoleplayScenario,
  onDismissRecommendation,
  onSaveVocabWord,
}: ProgressAnalyticsPageProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [preset, setPreset] = useState<DateRangePresetId>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [reportSessionId, setReportSessionId] = useState<string | null>(
    memory.sessions[0]?.id ?? null
  );
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const dateFilter: DateRangeFilter = useMemo(
    () => ({
      preset,
      customStart: preset === 'custom' ? customStart : undefined,
      customEnd: preset === 'custom' ? customEnd : undefined,
    }),
    [preset, customStart, customEnd]
  );

  const summary = useMemo(
    () =>
      aggregateLearnerProgress({
        memory,
        learningMemory,
        practiceMemory,
        adaptiveMemory,
        dateRange: dateFilter,
      }),
    [memory, learningMemory, practiceMemory, adaptiveMemory, dateFilter]
  );

  const selectedSession = useMemo(
    () => memory.sessions.find((s) => s.id === reportSessionId) ?? memory.sessions[0] ?? null,
    [memory.sessions, reportSessionId]
  );

  const activeSessionReport = useMemo(() => {
    if (!selectedSession) return null;
    return buildSessionReport({
      session: selectedSession,
      profile: memory.profile,
      customScenarios: adaptiveMemory.customScenarios,
      consent: {
        transcriptConsent: memory.transcriptConsent,
        analyticsConsent: memory.analyticsConsent,
        feedbackConsent: memory.feedbackConsent,
      },
    });
  }, [selectedSession, memory, adaptiveMemory.customScenarios]);

  const handleExportSummaryJson = () => {
    setExportNotice(null);
    const json = exportLearningSummaryJson({
      memory,
      learningMemory,
      practiceMemory,
      adaptiveMemory,
      dateRange: dateFilter,
    });
    triggerDownload(
      json,
      `ene-learning-summary-${preset}-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    setExportNotice('Downloaded learning summary JSON (raw transcripts excluded).');
  };

  const handleExportCsv = () => {
    setExportNotice(null);
    const csv = exportSummaryCsv({ memory, dateRange: dateFilter });
    triggerDownload(
      csv,
      `ene-speech-metrics-${preset}-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
    setExportNotice('Downloaded numerical speech metrics CSV.');
  };

  const handleExportResearch = () => {
    setExportNotice(null);
    const res = exportPhaseE6ResearchDatasetJson({
      memory,
      learningMemory,
      practiceMemory,
      adaptiveMemory,
      dateRange: dateFilter,
    });
    if (!res.allowed || !res.json) {
      setExportNotice(res.error || 'Enable HAI research participation consent in Settings first.');
      return;
    }
    triggerDownload(
      res.json,
      `ene-hai-research-${memory.participantId}-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    setExportNotice('Downloaded pseudonymous HAI study dataset JSON (PII & raw transcripts excluded).');
  };

  const tabs: Array<{ id: DashboardTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'speaking', label: 'Speaking Analytics' },
    { id: 'grammar', label: 'Grammar Progress' },
    { id: 'vocabulary', label: 'Vocabulary Progress' },
    { id: 'practice_roleplay', label: 'Practice & Roleplays' },
    { id: 'reports', label: 'Session Reports' },
  ];

  const hasAnySessions = memory.sessions.length > 0;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Progress & Learning Reports"
        subtitle="Unified evidence across conversations, speech measurements, grammar, vocabulary, pronunciation, bridge, and roleplays."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={authMode === 'authenticated' ? 'emerald' : 'amber'}>
              {authMode === 'authenticated' ? 'Signed-In Account' : 'Temporary Guest Browser Data'}
            </Badge>
            <Badge tone="cyan">Methodology {summary.methodologyVersion}</Badge>
          </div>
        }
      />

      {/* Date Filters & Export Controls */}
      <Card className="space-y-3.5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Date range filter">
            {DATE_RANGE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  preset === p.id
                    ? 'border-[#007D80] bg-[#E6F3F3] text-[#005D60]'
                    : 'border-[#E0DCD5] bg-[#FFFFFF] text-[#4E5A6A] hover:bg-[#FAF8F4]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 print:hidden">
            <Button variant="secondary" size="sm" onClick={handleExportSummaryJson}>
              Summary JSON
            </Button>
            <Button variant="secondary" size="sm" onClick={handleExportCsv}>
              Metrics CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => typeof window !== 'undefined' && window.print?.()}
            >
              Print / Save PDF
            </Button>
            <Button
              variant={memory.studyConsent ? 'secondary' : 'ghost'}
              size="sm"
              onClick={handleExportResearch}
            >
              Research Export
            </Button>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 border-t border-[#E0DCD5] pt-3 text-xs">
            <label className="flex items-center gap-2 text-[#4E5A6A]">
              From:
              <TextInput
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-40"
              />
            </label>
            <label className="flex items-center gap-2 text-[#4E5A6A]">
              To:
              <TextInput
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-40"
              />
            </label>
          </div>
        )}

        {exportNotice && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#007D80]/30 bg-[#E6F3F3]/50 px-3.5 py-2 text-xs text-[#005D60]">
            <span>{exportNotice}</span>
            {!memory.studyConsent && exportNotice.includes('Settings') && (
              <Button variant="ghost" size="sm" onClick={() => onNavigate('settings')}>
                Open Settings
              </Button>
            )}
          </div>
        )}
      </Card>

      {/* Dashboard Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#E0DCD5] pb-2 print:hidden">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === tab.id
                ? 'bg-[#172335] text-white'
                : 'bg-[#FFFFFF] text-[#4E5A6A] hover:bg-[#FAF8F4]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-[#657080]">Completed Conversations</p>
              <p className="mt-1.5 font-editorial text-3xl font-semibold text-[#172335]">
                {summary.overview.totalCompletedConversations}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                Total call time: {formatDuration(summary.overview.totalConversationDurationSeconds)}
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Measured Learner Speaking</p>
              <p className="mt-1.5 font-editorial text-3xl font-semibold text-[#172335]">
                {summary.overview.totalLearnerSpeakingSeconds !== null
                  ? formatDuration(summary.overview.totalLearnerSpeakingSeconds)
                  : 'Unavailable'}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                From {summary.overview.speakingDurationSessionsCount} audio-measured session(s)
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Practice Activities Done</p>
              <p className="mt-1.5 font-editorial text-3xl font-semibold text-[#172335]">
                {summary.overview.completedPracticeActivitiesCount}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                Grammar: {summary.overview.completedGrammarExercisesCount} · Roleplays:{' '}
                {summary.overview.completedRoleplaySessionsCount}
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Vocabulary & Grammar Tracked</p>
              <p className="mt-1.5 font-editorial text-3xl font-semibold text-[#172335]">
                {summary.overview.savedVocabularyCount} / {summary.overview.grammarObservationsCount}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                {summary.overview.dueVocabularyCount} vocabulary item(s) due now
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Recommendations */}
            <Card className="space-y-3 p-5">
              <h3 className="text-sm font-semibold text-[#172335]">Actionable Next Practice</h3>
              <div className="space-y-2.5">
                {summary.recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#172335]">{rec.title}</span>
                        <Badge tone={rec.isPersonalized ? 'emerald' : 'slate'}>
                          {rec.isPersonalized ? 'Personalized' : 'Starter'}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#657080]">{rec.reason}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        onClick={() => {
                          if (rec.type === 'grammar') onOpenGrammarTopic(rec.targetId);
                          else if (rec.type === 'roleplay') onOpenRoleplayScenario(rec.targetId);
                          else onNavigate(rec.route as AppRoute);
                        }}
                      >
                        Open
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDismissRecommendation(rec.id)}
                      >
                        Dismiss
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Recent Learning Activity Timeline */}
            <Card className="space-y-3 p-5">
              <h3 className="text-sm font-semibold text-[#172335]">Recent Learning Activity</h3>
              {summary.recentActivities.length === 0 ? (
                <EmptyState
                  icon={<ChartIcon className="h-5 w-5" />}
                  title="No recorded activity in this range"
                  description="Start a conversation, grammar drill, roleplay, or bridge exercise to see genuine records here."
                  action={
                    <Button size="sm" onClick={() => onNavigate('live')}>
                      <PhoneIcon className="h-3.5 w-3.5" />
                      Open Live Companion
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-2">
                  {summary.recentActivities.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] px-3.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#172335]">{act.title}</p>
                        <p className="truncate text-[11px] text-[#657080]">{act.detail}</p>
                      </div>
                      <span className="shrink-0 text-[10px] text-[#657080]">
                        {new Date(act.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: SPEAKING ANALYTICS */}
      {activeTab === 'speaking' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-[#657080]">Weighted Speaking Rate</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.speakingAnalytics.weightedSpeakingRateWpm !== null
                  ? `${summary.speakingAnalytics.weightedSpeakingRateWpm} WPM`
                  : 'Unavailable'}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                From {summary.speakingAnalytics.validWpmSessionCount} reliable session(s)
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Pauses (Freq / Avg)</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.speakingAnalytics.weightedPauseFrequencyPerMinute !== null
                  ? `${summary.speakingAnalytics.weightedPauseFrequencyPerMinute}/m`
                  : 'Unavailable'}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                Avg duration:{' '}
                {summary.speakingAnalytics.weightedAvgPauseDurationSeconds !== null
                  ? `${summary.speakingAnalytics.weightedAvgPauseDurationSeconds}s`
                  : 'Unavailable'}
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Vocal Pitch (F0 Mean / Spread)</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.speakingAnalytics.weightedPitchMeanHz !== null
                  ? `${summary.speakingAnalytics.weightedPitchMeanHz} Hz`
                  : 'Unavailable'}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                Spread SD:{' '}
                {summary.speakingAnalytics.weightedPitchStdDevHz !== null
                  ? `±${summary.speakingAnalytics.weightedPitchStdDevHz} Hz`
                  : 'Insufficient'}
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Turns & Tutor Latency</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.speakingAnalytics.totalLearnerTurns} / {summary.speakingAnalytics.totalTutorTurns}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                Tutor latency avg:{' '}
                {summary.speakingAnalytics.weightedTutorLatencyMs !== null
                  ? `${summary.speakingAnalytics.weightedTutorLatencyMs} ms`
                  : 'Unavailable'}
              </p>
            </Card>
          </div>

          {summary.speakingAnalytics.comparabilityWarnings.length > 0 && (
            <Card className="border-[#F2D59F] bg-[#FEF8EC] p-4 text-xs text-[#7D4B09]">
              <p className="font-semibold">Comparability & Data Quality Notes</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {summary.speakingAnalytics.comparabilityWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SimpleMetricLineChart
              title="Measured Learner Speaking Time"
              unit="s"
              points={summary.speakingAnalytics.speakingSeries.map((p) => ({
                label: p.dateLabel,
                value: p.learnerSpeakingSeconds,
                secondaryLabel: p.scenarioLabel,
              }))}
              emptyLabel="Complete audio calls to visualize speaking duration across sessions."
            />

            <SimpleMetricLineChart
              title="Weighted Session Speaking Rate"
              unit="WPM"
              points={summary.speakingAnalytics.speakingSeries.map((p) => ({
                label: p.dateLabel,
                value: p.speakingRateWpm,
                secondaryLabel: p.scenarioLabel,
              }))}
              emptyLabel="Reliable English speaking rate requires >=10s speaking per session."
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SimpleHorizontalBarChart
              title="Sessions by Interaction Modality"
              unit="sessions"
              items={Object.entries(summary.speakingAnalytics.modalityCounts)
                .filter(([, count]) => count > 0)
                .map(([label, count]) => ({ label, count }))}
            />

            <Card className="space-y-2 p-4">
              <p className="text-xs font-semibold text-[#172335]">Metric Definitions & Guardrails</p>
              <div className="space-y-2 text-[11px] text-[#4E5A6A]">
                {summary.metricDefinitions.slice(0, 4).map((m) => (
                  <div key={m.key} className="rounded-lg bg-[#FAF8F4] px-3 py-2">
                    <p className="font-semibold text-[#172335]">{m.label} ({m.unit})</p>
                    <p>{m.formula}</p>
                    <p className="text-[#657080]">{m.caveat}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: GRAMMAR PROGRESS */}
      {activeTab === 'grammar' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-[#657080]">Normalized Errors / 100 Words</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.grammarProgress.normalizedErrorsPer100Words !== null
                  ? summary.grammarProgress.normalizedErrorsPer100Words
                  : 'Insufficient'}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                From {summary.grammarProgress.comparableSessionCount} comparable session(s) ({summary.grammarProgress.totalFeedbackLearnerWords} words)
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Completed Grammar Exercises</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.grammarProgress.completedExercisesCount}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                Correct: {summary.grammarProgress.correctExercisesCount} · Incorrect:{' '}
                {summary.grammarProgress.incorrectExercisesCount}
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Recurring Difficulties</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.grammarProgress.recurringDifficulties.length}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">Distinct confirmed patterns</p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Improving / Stabilized Concepts</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.grammarProgress.improvingOrStabilizedCount}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">Backed by practice corrections</p>
            </Card>
          </div>

          {summary.grammarProgress.insufficientComparisonData && (
            <Card className="border-[#E0DCD5] bg-[#FAF8F4] p-4 text-xs text-[#657080]">
              At least 2 analyzed sessions with 30+ learner words each are needed before cross-session normalized grammar comparisons are reliable. Fewer mistakes in one short chat do not automatically indicate permanent mastery.
            </Card>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SimpleHorizontalBarChart
              title="Observed Grammar Categories"
              unit="observations"
              items={summary.grammarProgress.categories.map((c) => ({
                label: c.category,
                count: c.count,
              }))}
              emptyLabel="No confirmed grammar observations recorded in this range."
            />

            <Card className="space-y-3 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#172335]">Recurring Focus Areas</p>
                <Button variant="ghost" size="sm" onClick={() => onNavigate('grammar')}>
                  <SpellCheckIcon className="h-3.5 w-3.5" />
                  Open Grammar Studio
                </Button>
              </div>
              {summary.grammarProgress.recurringDifficulties.length === 0 ? (
                <p className="text-xs text-[#657080]">No recurring grammar difficulties recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {summary.grammarProgress.recurringDifficulties.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#172335]">{m.grammarConcept}</p>
                        <p className="text-[11px] text-[#657080]">
                          {m.occurrenceCount}x observed · {m.successfulCorrections} successful corrections
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onOpenGrammarTopic(m.topicId)}
                      >
                        Practice
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 4: VOCABULARY PROGRESS */}
      {activeTab === 'vocabulary' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-[#657080]">Total Saved Expressions</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.vocabularyProgress.totalSaved}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                New: {summary.vocabularyProgress.newCount} · Learning: {summary.vocabularyProgress.learningCount}
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Due for Revision Now</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.vocabularyProgress.dueCount}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">Scheduled via spaced repetition</p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Completed Revisions (Range)</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.vocabularyProgress.completedRevisionsInRange}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">
                Successful: {summary.vocabularyProgress.successfulRevisionsInRange}
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs text-[#657080]">Practiced Cards</p>
              <p className="mt-1.5 font-editorial text-2xl font-semibold text-[#172335]">
                {summary.vocabularyProgress.practicedCount}
              </p>
              <p className="mt-1 text-[11px] text-[#657080]">Never auto-marked mastered without recall</p>
            </Card>
          </div>

          <Card className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#172335]">Upcoming Revision Schedule</h3>
              <Button size="sm" onClick={() => onNavigate('vocabulary')}>
                <BookIcon className="h-3.5 w-3.5" />
                Open Vocabulary Vault
              </Button>
            </div>
            {summary.vocabularyProgress.upcomingRevisions.length === 0 ? (
              <p className="text-xs text-[#657080]">
                No saved vocabulary yet. Save expressions from Feedback, Language Bridge, or manually in Vocabulary Vault.
              </p>
            ) : (
              <div className="space-y-2">
                {summary.vocabularyProgress.upcomingRevisions.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] px-3.5 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#172335]">{item.wordOrExpression}</span>
                    <div className="flex items-center gap-2">
                      <Badge tone={item.effectiveStatus === 'due' ? 'amber' : 'slate'}>
                        {item.effectiveStatus}
                      </Badge>
                      <span className="text-[11px] text-[#657080]">
                        Next review: {new Date(item.nextReviewAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 5: PRACTICE & ROLEPLAYS (E4 + E5) */}
      {activeTab === 'practice_roleplay' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Phase E4 Pronunciation & Bridge */}
            <Card className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#172335]">Pronunciation Lab & Native Bridge (E4)</h3>
                <div className="flex gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => onNavigate('pronunciation')}>
                    <WaveformIcon className="h-3.5 w-3.5" />
                    Lab
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => onNavigate('bridge')}>
                    <LanguagesIcon className="h-3.5 w-3.5" />
                    Bridge
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#FAF8F4] p-3">
                  <p className="text-[#657080]">Pronunciation Checks</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[#172335]">
                    {summary.practiceHistory.pronunciationAttemptCount}
                  </p>
                  <p className="text-[11px] text-[#657080]">
                    Aligned: {summary.practiceHistory.pronunciationMatchedCount} · Partial:{' '}
                    {summary.practiceHistory.pronunciationPartialCount}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF8F4] p-3">
                  <p className="text-[#657080]">Native Bridge Items</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[#172335]">
                    {summary.practiceHistory.bridgeActivityCount}
                  </p>
                  <p className="text-[11px] text-[#657080]">
                    Voice input: {summary.practiceHistory.bridgeVoiceCount} · Semantic matches:{' '}
                    {summary.practiceHistory.bridgeSemanticMatchCount}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[#657080]">
                Transparency note: Pronunciation checks show automated speech recognition alignment, not phoneme-level phonetic grades or accent scores.
              </p>

              {summary.practiceHistory.repeatedMismatches.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#172335]">Repeated Recognition Mismatches</p>
                  <div className="flex flex-wrap gap-1.5">
                    {summary.practiceHistory.repeatedMismatches.map((m) => (
                      <Badge key={m.word} tone="amber">
                        {m.word} ({m.count}x)
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            {/* Phase E5 Roleplay Progress */}
            <Card className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#172335]">Roleplay Progress (E5)</h3>
                <Button variant="ghost" size="sm" onClick={() => onNavigate('roleplay')}>
                  <TheaterIcon className="h-3.5 w-3.5" />
                  Open Roleplay Studio
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#FAF8F4] p-3">
                  <p className="text-[#657080]">Completed Roleplays</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[#172335]">
                    {summary.roleplayProgress.completedCount}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF8F4] p-3">
                  <p className="text-[#657080]">Roleplay Duration</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[#172335]">
                    {formatDuration(summary.roleplayProgress.totalDurationSeconds)}
                  </p>
                </div>
              </div>

              {summary.roleplayProgress.sessions.length === 0 ? (
                <p className="text-xs text-[#657080]">
                  No completed roleplays in this date range yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {summary.roleplayProgress.sessions.slice(0, 5).map((rp) => (
                    <div
                      key={rp.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#172335]">
                          {rp.scenarioTitle} ({rp.difficulty})
                        </p>
                        <p className="text-[11px] text-[#657080]">
                          {rp.durationSeconds}s · {rp.interactionModality}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setReportSessionId(rp.id);
                          setActiveTab('reports');
                        }}
                      >
                        Report
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 6: SESSION REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          {!hasAnySessions ? (
            <Card className="p-6">
              <EmptyState
                icon={<HistoryIcon className="h-5 w-5" />}
                title="No session reports available yet"
                description="Complete a voice, video, or text conversation to view its unified Phase E1 speech measurements and Phase E2 educational report here."
                action={
                  <Button size="sm" onClick={() => onNavigate('live')}>
                    Start First Conversation
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
              <Card className="space-y-2 p-3.5 print:hidden">
                <p className="px-1 text-xs font-semibold text-[#172335]">Select Session</p>
                <div className="max-h-[480px] space-y-1.5 overflow-y-auto">
                  {memory.sessions.map((s) => {
                    const active = s.id === selectedSession?.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setReportSessionId(s.id)}
                        className={`w-full rounded-xl border p-2.5 text-left text-xs transition ${
                          active
                            ? 'border-[#007D80] bg-[#E6F3F3]/60'
                            : 'border-[#E0DCD5] bg-[#FAF8F4] hover:border-[#007D80]/40'
                        }`}
                      >
                        <p className="truncate font-semibold text-[#172335]">
                          {s.roleplayContext?.scenarioTitle || `Call with ${s.tutorName}`}
                        </p>
                        <p className="text-[11px] text-[#657080]">
                          {new Date(s.startedAt).toLocaleDateString()} · {formatDuration(s.durationSeconds)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </Card>

              <div>
                {activeSessionReport && (
                  <SessionReportView
                    report={activeSessionReport}
                    onSaveVocabWord={onSaveVocabWord}
                    onNavigate={(r, topicId) => {
                      if (r === 'grammar' && topicId) onOpenGrammarTopic(topicId);
                      else onNavigate(r);
                    }}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
