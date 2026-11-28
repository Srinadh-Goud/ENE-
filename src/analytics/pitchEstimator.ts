export interface PitchEstimateResult {
  frequencyHz: number | null;
  confidence: number;
  valid: boolean;
  rejectionReason: string | null;
}

export interface PitchSummary {
  pitchMeanHz: number | null;
  pitchMedianHz: number | null;
  pitchStdDevHz: number | null;
  pitchRangeHz: number | null;
  validVoicedFrameCount: number;
  analyzedFrameCount: number;
  rejectedFrameCount: number;
  pitchQuality: 'good' | 'limited' | 'insufficient' | 'not_applicable';
}

const MIN_PITCH_HZ = 65;
const MAX_PITCH_HZ = 420;
const YIN_THRESHOLD = 0.16;
const MIN_VOICED_RMS = 0.015;
export const MIN_VALID_PITCH_FRAMES = 12;

/**
 * Lightweight YIN cumulative mean normalized difference fundamental frequency estimator.
 * Designed strictly for 16 kHz mono Float32 frames without emotional or proficiency claims.
 */
export function estimatePitchYin(
  samples: Float32Array,
  sampleRate = 16000,
  rmsOverride?: number
): PitchEstimateResult {
  if (!samples || samples.length < 512 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return { frequencyHz: null, confidence: 0, valid: false, rejectionReason: 'frame_too_short' };
  }

  let rms = rmsOverride;
  if (rms === undefined) {
    let sumSq = 0;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      if (!Number.isFinite(s)) {
        return { frequencyHz: null, confidence: 0, valid: false, rejectionReason: 'non_finite_samples' };
      }
      sumSq += s * s;
    }
    rms = Math.sqrt(sumSq / samples.length);
  }

  if (!Number.isFinite(rms) || rms < MIN_VOICED_RMS) {
    return { frequencyHz: null, confidence: 0, valid: false, rejectionReason: 'low_energy' };
  }

  // Reject heavily clipped or DC-stuck signals
  let clippedCount = 0;
  let mean = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    mean += v;
    if (Math.abs(v) >= 0.995) clippedCount += 1;
  }
  mean /= samples.length;
  if (clippedCount > samples.length * 0.15) {
    return { frequencyHz: null, confidence: 0, valid: false, rejectionReason: 'clipped_audio' };
  }

  const maxLag = Math.min(Math.floor(samples.length / 2), Math.floor(sampleRate / MIN_PITCH_HZ));
  const minLag = Math.max(2, Math.floor(sampleRate / MAX_PITCH_HZ));
  if (maxLag <= minLag + 2) {
    return { frequencyHz: null, confidence: 0, valid: false, rejectionReason: 'invalid_lag_bounds' };
  }

  const windowSize = samples.length - maxLag;
  if (windowSize < 128) {
    return { frequencyHz: null, confidence: 0, valid: false, rejectionReason: 'insufficient_window' };
  }

  // Squared difference function d(tau) on DC-removed samples
  const diff = new Float64Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let sum = 0;
    for (let i = 0; i < windowSize; i++) {
      const delta = (samples[i] - mean) - (samples[i + tau] - mean);
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // Cumulative mean normalized difference d'(tau)
  const cmndf = new Float64Array(maxLag + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 1e-12 ? (diff[tau] * tau) / runningSum : 1;
  }

  // Search for first local minimum below YIN threshold
  let chosenTau = -1;
  for (let tau = minLag; tau <= maxLag; tau++) {
    if (cmndf[tau] < YIN_THRESHOLD) {
      while (tau + 1 <= maxLag && cmndf[tau + 1] < cmndf[tau]) {
        tau += 1;
      }
      chosenTau = tau;
      break;
    }
  }

  if (chosenTau === -1) {
    return { frequencyHz: null, confidence: 0, valid: false, rejectionReason: 'unvoiced_or_aperiodic' };
  }

  // Parabolic interpolation around chosenTau for sub-sample precision
  let betterTau = chosenTau;
  if (chosenTau > minLag && chosenTau < maxLag) {
    const s0 = cmndf[chosenTau - 1];
    const s1 = cmndf[chosenTau];
    const s2 = cmndf[chosenTau + 1];
    const denom = 2 * s1 - s2 - s0;
    if (Math.abs(denom) > 1e-12) {
      const shift = (s2 - s0) / (2 * denom);
      if (Math.abs(shift) < 1) {
        betterTau = chosenTau + shift;
      }
    }
  }

  const frequencyHz = sampleRate / betterTau;
  const confidence = Math.max(0, Math.min(1, 1 - cmndf[chosenTau]));

  if (!Number.isFinite(frequencyHz) || frequencyHz < MIN_PITCH_HZ || frequencyHz > MAX_PITCH_HZ) {
    return { frequencyHz: null, confidence, valid: false, rejectionReason: 'out_of_human_range' };
  }

  return {
    frequencyHz: Math.round(frequencyHz * 10) / 10,
    confidence: Math.round(confidence * 1000) / 1000,
    valid: true,
    rejectionReason: null,
  };
}

/**
 * Summarize validated pitch frames with IQR outlier rejection.
 * Returns null metrics when fewer than MIN_VALID_PITCH_FRAMES voiced frames exist.
 */
export function summarizePitchSamples(
  validFrequenciesHz: number[],
  analyzedFrameCount: number,
  rejectedFrameCount: number,
  applicable = true
): PitchSummary {
  if (!applicable) {
    return {
      pitchMeanHz: null,
      pitchMedianHz: null,
      pitchStdDevHz: null,
      pitchRangeHz: null,
      validVoicedFrameCount: 0,
      analyzedFrameCount: 0,
      rejectedFrameCount: 0,
      pitchQuality: 'not_applicable',
    };
  }

  const sortedAll = validFrequenciesHz
    .filter((f) => Number.isFinite(f) && f >= MIN_PITCH_HZ && f <= MAX_PITCH_HZ)
    .sort((a, b) => a - b);

  if (sortedAll.length < MIN_VALID_PITCH_FRAMES) {
    return {
      pitchMeanHz: null,
      pitchMedianHz: null,
      pitchStdDevHz: null,
      pitchRangeHz: null,
      validVoicedFrameCount: sortedAll.length,
      analyzedFrameCount,
      rejectedFrameCount,
      pitchQuality: 'insufficient',
    };
  }

  // Trim isolated octave jumps beyond 1.5 * IQR
  const q1 = sortedAll[Math.floor(sortedAll.length * 0.25)];
  const q3 = sortedAll[Math.floor(sortedAll.length * 0.75)];
  const iqr = Math.max(10, q3 - q1);
  const lowFence = q1 - 1.5 * iqr;
  const highFence = q3 + 1.5 * iqr;
  const filtered = sortedAll.filter((f) => f >= lowFence && f <= highFence);
  const series = filtered.length >= MIN_VALID_PITCH_FRAMES ? filtered : sortedAll;

  const n = series.length;
  const mean = series.reduce((acc, v) => acc + v, 0) / n;
  const mid = Math.floor(n / 2);
  const median = n % 2 === 0 ? (series[mid - 1] + series[mid]) / 2 : series[mid];
  const variance = series.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / n;
  const stdDev = Math.sqrt(variance);
  const range = series[n - 1] - series[0];

  return {
    pitchMeanHz: Math.round(mean * 10) / 10,
    pitchMedianHz: Math.round(median * 10) / 10,
    pitchStdDevHz: Math.round(stdDev * 10) / 10,
    pitchRangeHz: Math.round(range * 10) / 10,
    validVoicedFrameCount: n,
    analyzedFrameCount,
    rejectedFrameCount,
    pitchQuality: n >= 40 ? 'good' : 'limited',
  };
}
