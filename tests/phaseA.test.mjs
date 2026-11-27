import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeModelName,
  parsePcmSampleRate,
  pcm16ToWavBuffer,
  runLiveSmokeTest,
  sanitizeErrorMessage,
  selectLiveModelCandidates,
} from '../server/provider/liveProbe.mjs';

test('parsePcmSampleRate extracts sample rate and falls back safely', () => {
  assert.equal(parsePcmSampleRate('audio/pcm;rate=24000'), 24000);
  assert.equal(parsePcmSampleRate('audio/pcm; rate=16000'), 16000);
  assert.equal(parsePcmSampleRate('audio/pcm', 24000), 24000);
  assert.equal(parsePcmSampleRate(undefined, 24000), 24000);
});

test('pcm16ToWavBuffer writes valid RIFF/WAVE header and payload length', () => {
  const pcm = Buffer.from([0x00, 0x00, 0x10, 0x00, 0xfe, 0xff, 0x20, 0x00]);
  const wav = pcm16ToWavBuffer(pcm, 24000, 1);
  assert.equal(wav.length, 44 + pcm.length);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(4), 36 + pcm.length);
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.toString('ascii', 36, 40), 'data');
  assert.equal(wav.readUInt32LE(40), pcm.length);
});

test('sanitizeErrorMessage redacts API keys and tokens', () => {
  const raw = new Error('WebSocket failed at wss://example.com?key=AIzaSyDummySecretValue123456&access_token=tok_abc');
  const sanitized = sanitizeErrorMessage(raw);
  assert.equal(sanitized.includes('AIzaSyDummySecretValue123456'), false);
  assert.equal(sanitized.includes('tok_abc'), false);
  assert.equal(sanitized.includes('[REDACTED'), true);
});

test('selectLiveModelCandidates filters bidiGenerateContent and ranks native-audio first', () => {
  const models = [
    { name: 'models/gemini-2.5-flash', supportedActions: ['generateContent'] },
    { name: 'models/gemini-2.0-flash-exp', supportedActions: ['generateContent', 'bidiGenerateContent'] },
    {
      name: 'models/gemini-2.5-flash-native-audio-preview-12-2025',
      supportedActions: ['bidiGenerateContent'],
    },
  ];
  const result = selectLiveModelCandidates(models);
  assert.equal(result.candidates.length, 2);
  assert.equal(result.candidates[0].id, 'gemini-2.5-flash-native-audio-preview-12-2025');
  assert.equal(normalizeModelName('models/gemini-2.5-flash'), 'gemini-2.5-flash');
});

test('runLiveSmokeTest fails immediately with clear error when API key is missing', async () => {
  await assert.rejects(
    () => runLiveSmokeTest({ apiKey: '', model: 'gemini-2.5-flash-native-audio-preview-12-2025' }),
    /GEMINI_API_KEY is missing/
  );
});
