import type { SessionReportBundle } from '../../../shared/learnerAnalytics.d.mts';
import type { SessionFeedbackRecord } from '../../feedback/types.ts';
import type { AppRoute } from '../../types/navigation.ts';
import { SessionAnalyticsCard } from './SessionAnalyticsCard.tsx';
import { SessionFeedbackCard } from '../feedback/SessionFeedbackCard.tsx';
import { Badge, Button, Card } from '../ui/Primitives.tsx';

interface SessionReportViewProps {
  report: SessionReportBundle;
  onClose?: () => void;
  onNavigate?: (route: AppRoute, topicId?: string) => void;
  onSaveVocabWord?: (vocab: SessionFeedbackRecord['vocabularyRecommendations'][number], sessionId: string) => void;
}

export function SessionReportView({
  report,
  onClose,
  onNavigate,
  onSaveVocabWord,
}: SessionReportViewProps) {
  const mins = Math.floor(report.overview.durationSeconds / 60);
  const secs = report.overview.durationSeconds % 60;

  const handleDownloadReportJson = () => {
    const json = JSON.stringify(report, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ene-session-report-${report.overview.sessionId}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintReport = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <Card className="space-y-5 border-[#007D80]/40 bg-[#FFFFFF] p-5 print:border-none print:shadow-none">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E0DCD5] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="cyan">Session Report · {report.methodologyVersion}</Badge>
            <Badge tone="slate">{report.overview.interactionMode}</Badge>
            {report.overview.roleplayDifficulty && (
              <Badge tone="emerald">Roleplay · {report.overview.roleplayDifficulty}</Badge>
            )}
          </div>
          <h2 className="font-editorial text-xl font-semibold text-[#172335]">
            {report.overview.scenarioTitle}
          </h2>
          <p className="text-xs text-[#657080]">
            Tutor: <strong className="text-[#172335]">{report.overview.tutorName}</strong> · Date:{' '}
            {new Date(report.overview.startedAt).toLocaleString()} · Actual Duration:{' '}
            <strong className="text-[#172335]">{mins}m {secs}s</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="secondary" size="sm" onClick={handleDownloadReportJson}>
            Download JSON
          </Button>
          <Button variant="secondary" size="sm" onClick={handlePrintReport}>
            Print / Save PDF
          </Button>
          {onClose && (
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </div>

      {/* Roleplay Objectives if present */}
      {report.overview.roleplayObjectives.length > 0 && (
        <div className="rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] p-3.5 text-xs">
          <p className="font-semibold text-[#172335]">Scenario Objectives</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#4E5A6A]">
            {report.overview.roleplayObjectives.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Measured Phase E1 Analytics */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#172335]">Measured Speech Analytics (Phase E1)</h3>
          <span className="text-[11px] text-[#657080]">Empirical signal & transcript metrics</span>
        </div>
        {report.measuredSpeechAnalytics ? (
          <SessionAnalyticsCard analytics={report.measuredSpeechAnalytics} compact />
        ) : (
          <div className="rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] p-4 text-xs text-[#657080]">
            {report.privacyNotice.analyticsConsent
              ? 'Measured speech analytics were not recorded for this session.'
              : 'Analytics storage is disabled in Settings consent controls.'}
          </div>
        )}
      </div>

      {/* Educational Observations (Phase E2 Reuse) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#172335]">Educational Observations (Phase E2)</h3>
          <span className="text-[11px] text-[#657080]">Reused completed review · No duplicate AI calls</span>
        </div>
        {report.educationalObservations ? (
          <SessionFeedbackCard
            feedback={report.educationalObservations}
            ephemeralOnly={!report.privacyNotice.feedbackConsent}
            onSaveVocabWord={
              onSaveVocabWord
                ? (v) => onSaveVocabWord(v, report.overview.sessionId)
                : undefined
            }
          />
        ) : (
          <div className="rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] p-4 text-xs text-[#657080]">
            {report.privacyNotice.feedbackConsent
              ? 'Educational feedback is not available for this session (for example, fewer than 2 spoken words were recorded or the conversation was ended early).'
              : 'Educational feedback visibility is turned off by consent settings.'}
          </div>
        )}
      </div>

      {/* Actionable Next Steps */}
      {report.recommendedActions.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-[#172335]">Actionable Next Steps</h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {report.recommendedActions.map((act, idx) => (
              <div
                key={`${act.route}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E0DCD5] bg-[#FAF8F4] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#172335]">{act.label}</p>
                  <p className="mt-0.5 text-[11px] text-[#657080]">{act.detail}</p>
                </div>
                {onNavigate && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onNavigate(act.route as AppRoute, act.topicId)}
                  >
                    Open
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Privacy & Quality Limitations */}
      {report.dataQualityNotes.length > 0 && (
        <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3 text-[11px] text-[#657080]">
          <p className="font-semibold text-[#172335]">Measurement & Data Quality Notes</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {report.dataQualityNotes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
