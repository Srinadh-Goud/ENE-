import path from 'node:path';
import {
  PROJECT_ROOT,
  discoverLiveModels,
  loadEnvironment,
  runLiveSmokeTest,
  sanitizeErrorMessage,
} from '../server/provider/liveProbe.mjs';

async function main() {
  const start = Date.now();
  const env = loadEnvironment();

  console.log('ENE 2.0 — Phase A Provider Smoke Test');
  console.log('======================================');

  if (!env.hasApiKey) {
    console.error('[FAIL] GEMINI_API_KEY is not configured.');
    console.error('Set GEMINI_API_KEY in .env (see .env.example) or in your shell environment, then rerun:');
    console.error('  npm run smoke');
    process.exitCode = 1;
    return;
  }

  console.log('[OK] GEMINI_API_KEY detected in environment (value redacted).');

  let discovery;
  try {
    discovery = await discoverLiveModels({
      apiKey: env.apiKey,
      apiVersion: env.apiVersion,
      preferredModel: env.configuredModel,
    });
  } catch (err) {
    console.error(`[FAIL] Model discovery / authentication failed: ${sanitizeErrorMessage(err)}`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `[OK] Authenticated with Gemini API. Accessible models: ${discovery.totalModels}, Live-capable (bidiGenerateContent): ${discovery.allBidiModels.length}`
  );

  if (discovery.candidates.length === 0) {
    console.error('[FAIL] No Live-capable (bidiGenerateContent) models are accessible with this API key.');
    process.exitCode = 1;
    return;
  }

  for (const candidate of discovery.candidates) {
    console.log(`  - Candidate Live model: ${candidate.id}`);
  }

  const outputPath = path.join(PROJECT_ROOT, 'smoke-output', 'greeting.wav');
  let lastError = null;

  for (const candidate of discovery.candidates) {
    console.log(`\nTesting Live session with model: ${candidate.id} ...`);
    try {
      const result = await runLiveSmokeTest({
        apiKey: env.apiKey,
        model: candidate.id,
        apiVersion: env.apiVersion,
        outputPath,
      });

      console.log(`[PASS] Live session connected and generated real audio!`);
      console.log(`  Model:            ${result.model}`);
      console.log(`  Audio chunks:     ${result.chunkCount}`);
      console.log(`  PCM bytes:        ${result.audioBytes}`);
      console.log(`  Sample rate:      ${result.sampleRate} Hz (16-bit mono PCM)`);
      console.log(`  Audio duration:   ${result.durationSeconds}s`);
      console.log(`  Saved WAV file:   ${result.outputPath}`);
      console.log(`  Setup latency:    ${result.timingsMs.setup} ms`);
      console.log(`  First audio:      ${result.timingsMs.firstAudioAfterSetup} ms after setupComplete`);
      console.log(`  Total elapsed:    ${Date.now() - start} ms`);
      if (result.textPreview) {
        console.log(`  Model text note:  ${result.textPreview}`);
      }
      return;
    } catch (err) {
      lastError = err;
      console.warn(`[WARN] Model ${candidate.id} failed: ${sanitizeErrorMessage(err)}`);
    }
  }

  console.error(`\n[FAIL] All Live model candidates failed. Last error: ${sanitizeErrorMessage(lastError)}`);
  console.error(`Total elapsed: ${Date.now() - start} ms`);
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(`[FATAL] ${sanitizeErrorMessage(err)}`);
  process.exitCode = 1;
});
