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
    { label: 'Video frames shared', value: String(diagnostics.videoFramesSent ?? 0) },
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

  const isDev = Boolean(import.meta.env?.DEV);
  const devRows: Array<{ label: string; value: string }> = isDev
    ? [
        {
          label: 'WS handshake latency',
          value: diagnostics.wsConnectMs != null ? `${diagnostics.wsConnectMs} ms` : 'Pending',
        },
        {
          label: 'Model resolution latency',
          value:
            diagnostics.modelResolutionMs != null ? `${diagnostics.modelResolutionMs} ms` : 'Pending',
        },
        {
          label: 'First partial transcript latency',
          value:
            diagnostics.firstPartialTranscriptMs != null
              ? `${diagnostics.firstPartialTranscriptMs} ms`
              : 'Pending',
        },
        {
          label: 'Average response latency',
          value:
            diagnostics.avgResponseLatencyMs != null
              ? `${diagnostics.avgResponseLatencyMs} ms`
              : 'Not measured yet',
        },
        {
          label: 'Audio chunk cadence',
          value: `${diagnostics.chunkCadenceMs ?? 40} ms`,
        },
        {
          label: 'WS backpressure / dropped chunks',
          value: `${diagnostics.wsBufferedBytes ?? 0} B / ${diagnostics.droppedInputChunks ?? 0} dropped`,
        },
      ]
    : [];

  return (
    <section className="rounded-2xl border border-[#E0DCD5] bg-[#FFFFFF]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex items-center gap-2 text-sm font-medium text-[#172335] hover:text-[#007D80]"
        >
          <span className="inline-block w-4 text-center text-[#657080]">{expanded ? '▾' : '▸'}</span>
          Runtime Diagnostics
          <span className="rounded-full border border-[#E0DCD5] bg-[#F5F2EC] px-2.5 py-0.5 text-xs text-[#657080]">
            {diagnostics.inputChunksSent} in / {diagnostics.outputChunksReceived} out
          </span>
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="rounded-lg border border-[#E0DCD5] bg-[#F9F7F3] px-3 py-1.5 text-xs font-medium text-[#172335] transition hover:bg-[#EFEBE3]"
        >
          {copied ? 'Copied Safe Report' : 'Copy Diagnostic Report'}
        </button>
      </div>

      {expanded && (
        <div className="space-y-4 border-t border-[#E0DCD5] px-4 py-3">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex items-baseline justify-between gap-3 border-b border-[#E0DCD5]/60 pb-1.5"
              >
                <dt className="text-[#657080]">{row.label}</dt>
                <dd className="max-w-[60%] truncate text-right font-mono text-[#172335]" title={row.value}>
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>

          {devRows.length > 0 && (
            <div className="rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#007D80]">
                Development Pipeline Latency Breakdown (No Secrets / No Transcripts)
              </p>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
                {devRows.map((row) => (
                  <div key={row.label} className="flex items-baseline justify-between gap-3">
                    <dt className="text-[#657080]">{row.label}</dt>
                    <dd className="font-mono text-[#172335]">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
