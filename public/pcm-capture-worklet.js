const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 640; // 40ms at 16kHz — balances sub-50ms capture latency with low WS frame overhead

class PcmCaptureWorkletProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phase = 0;
    this.prevSample = 0;
    this.hasPrev = false;
    this.buffer = new Int16Array(CHUNK_SAMPLES);
    this.bufferOffset = 0;
    this.rmsAccum = 0;
  }

  pushOutputSample(sample) {
    const clamped = Math.max(-1, Math.min(1, sample));
    this.rmsAccum += clamped * clamped;
    this.buffer[this.bufferOffset++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;

    if (this.bufferOffset >= CHUNK_SAMPLES) {
      const rms = Math.sqrt(this.rmsAccum / CHUNK_SAMPLES);
      const out = this.buffer.buffer;
      this.port.postMessage({ pcmBuffer: out, rms }, [out]);
      this.buffer = new Int16Array(CHUNK_SAMPLES);
      this.bufferOffset = 0;
      this.rmsAccum = 0;
    }
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channel = input[0];
    if (!channel || channel.length === 0) return true;

    const inputRate = sampleRate;
    if (inputRate === TARGET_SAMPLE_RATE) {
      for (let i = 0; i < channel.length; i++) {
        this.pushOutputSample(channel[i]);
      }
      return true;
    }

    const step = inputRate / TARGET_SAMPLE_RATE;

    if (!this.hasPrev) {
      this.prevSample = channel[0];
      this.hasPrev = true;
    }

    // Continuous linear resampler across render quanta using fractional phase.
    while (this.phase < channel.length) {
      const idx = Math.floor(this.phase);
      const frac = this.phase - idx;
      const s0 = idx === 0 ? this.prevSample : channel[idx - 1];
      const s1 = channel[idx];
      const interpolated = s0 + (s1 - s0) * frac;
      this.pushOutputSample(interpolated);
      this.phase += step;
    }

    this.phase -= channel.length;
    this.prevSample = channel[channel.length - 1];
    return true;
  }
}

registerProcessor('pcm-capture-worklet', PcmCaptureWorkletProcessor);
