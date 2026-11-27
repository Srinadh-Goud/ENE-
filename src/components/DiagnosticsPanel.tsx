import { useState } from 'react';
import type { RuntimeDiagnostics } from '../types/voice.ts';

interface DiagnosticsPanelProps {
  diagnostics: RuntimeDiagnostics;
  onCopyReport: () => string;
}

export function DiagnosticsPanel({ diagnostics, onCopyReport }: DiagnosticsPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const report = onCopyReport();
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const rows: Array<{ label: string; value: string }> = [
    { label: 'Backend availability', value: diagnostics.backendAvailable },
    { label: 'Provider readiness', value: diagnostics.providerReady ? 'Ready' : 'Not ready' },
    { label: 'Selected model', value: diagnostics.selectedModel ?? 'Pending discovery' },
    {
      label: 'Active tutor / voice',
      value: diagnostics.tutorName
        ? `${diagnostics.tutorName}${diagnostics.voiceName ? ` (${diagnostics.voiceName})` : ''}`
        : 'Default',
    },
    { label: 'SDK version', value: diagnostics.sdkVersion ? `@google/genai ${diagnostics.sdkVersion}` : 'Unknown' },
    { label: 'Session connection status', value: diagnostics.sessionConnectionStatus },
    { label: 'Greeting requested', value: diagnostics.greetingRequested ? 'Yes' : 'No' },
    {
      label: 'First greeting audio received',
      value: diagnostics.firstGreetingAudioReceived
        ? `Yes${diagnostics.greetingLatencyMs !== null ? ` (${diagnostics.greetingLatencyMs} ms)` : ''}`
        : 'No',
    },
    { label: 'Microphone permission', value: diagnostics.micPermission },
    { label: 'AudioContext state', value: diagnostics.audioContextState },
    { label: 'Input audio chunks sent', value: String(diagnostics.inputChunksSent) },
    { label: 'Output audio chunks received', value: String(diagnostics.outputChunksReceived) },
    {
      label: 'Playback queue status',
      value: `${diagnostics.playbackQueueStatus} (${diagnostics.playbackActiveNodes} active)`,
    },
    { label: 'Current conversation state', value: diagnostics.conversationState },
    { label: 'Last provider event', value: diagnostics.lastProviderEvent ?? 'None' },
    { label: 'Latest sanitized error', value: diagnostics.lastSanitizedError ?? 'None' },
    {
      label: 'Measured response latency',
      value: diagnostics.lastResponseLatencyMs !== null ? `${diagnostics.lastResponseLatencyMs} ms` : 'Not measured yet',
    },
  ];

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex items-center gap-2 text-sm font-medium text-slate-200 hover:text-white"
        >
          <span className="inline-block w-4 text-center text-slate-400">{expanded ? '▾' : '▸'}</span>
          Runtime Diagnostics
          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-400">
            {diagnostics.inputChunksSent} in / {diagnostics.outputChunksReceived} out
          </span>
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
        >
          {copied ? 'Copied Safe Report' : 'Copy Diagnostic Report'}
        </button>
      </div>

      {expanded && (
        <div className="border-t border-slate-800 px-4 py-3">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex items-baseline justify-between gap-3 border-b border-slate-800/60 pb-1.5"
              >
                <dt className="text-slate-400">{row.label}</dt>
                <dd className="max-w-[60%] truncate text-right font-mono text-slate-200" title={row.value}>
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
