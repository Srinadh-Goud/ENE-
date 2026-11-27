import fs from 'node:fs/promises';
import path from 'node:path';
import {
  PROJECT_ROOT,
  checkPortAvailability,
  discoverLiveModels,
  loadEnvironment,
  runLiveSmokeTest,
  sanitizeErrorMessage,
} from '../server/provider/liveProbe.mjs';
import { loadSupabaseEnv } from '../server/auth/supabaseServer.mjs';

function printStage(status, stage, detail) {
  const tag = status.padEnd(4, ' ');
  console.log(`[${tag}] ${stage}: ${detail}`);
}

async function readInstalledPackageVersion(pkgName) {
  const pkgPath = path.join(PROJECT_ROOT, 'node_modules', ...pkgName.split('/'), 'package.json');
  const raw = await fs.readFile(pkgPath, 'utf8');
  return JSON.parse(raw).version;
}

async function main() {
  console.log('ENE 2.0 — System & Provider Doctor');
  console.log('==================================');

  let hasFailure = false;

  // 1. Node.js version
  const nodeMajor = Number.parseInt(process.versions.node.split('.')[0], 10);
  if (nodeMajor >= 20) {
    printStage('PASS', 'Node.js', `v${process.versions.node} (>= 20 required)`);
  } else {
    printStage('FAIL', 'Node.js', `v${process.versions.node} detected; Node.js >= 20 is required.`);
    hasFailure = true;
  }

  // 2. Dependencies
  for (const dep of ['@google/genai', 'dotenv']) {
    try {
      const version = await readInstalledPackageVersion(dep);
      printStage('PASS', 'Dependency', `${dep}@${version}`);
    } catch {
      printStage('FAIL', 'Dependency', `${dep} is not installed. Run: npm install`);
      hasFailure = true;
    }
  }

  // 3. Environment configuration
  const env = loadEnvironment();
  if (env.hasApiKey) {
    printStage('PASS', 'Environment', 'GEMINI_API_KEY is configured (value never printed).');
  } else {
    printStage(
      'FAIL',
      'Environment',
      'GEMINI_API_KEY is missing. Copy .env.example to .env and set GEMINI_API_KEY.'
    );
    hasFailure = true;
  }

  const supabaseEnv = loadSupabaseEnv();
  if (supabaseEnv.authConfigured) {
    printStage(
      'PASS',
      'Supabase Auth',
      `Configured (admin delete: ${supabaseEnv.adminConfigured ? 'ready' : 'not set'}, Google OAuth flag: ${supabaseEnv.googleOAuthConfigured}).`
    );
  } else {
    printStage(
      'WARN',
      'Supabase Auth',
      'Not configured (Guest Mode works; set SUPABASE_URL, SUPABASE_ANON_KEY, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY for accounts).'
    );
  }

  // 4. Backend port availability
  const portResult = await checkPortAvailability(env.port);
  if (portResult.available) {
    printStage('PASS', 'Backend Port', `Port ${env.port} is available on 127.0.0.1.`);
  } else {
    printStage(
      'FAIL',
      'Backend Port',
      `Port ${env.port} is busy (${portResult.code}). Stop the conflicting process or change PORT in .env.`
    );
    hasFailure = true;
  }

  if (!env.hasApiKey) {
    printStage('SKIP', 'Provider Auth', 'Skipped because GEMINI_API_KEY is missing.');
    printStage('SKIP', 'Model Compatibility', 'Skipped because GEMINI_API_KEY is missing.');
    printStage('SKIP', 'Live Session', 'Skipped because GEMINI_API_KEY is missing.');
    printStage('SKIP', 'Audio Generation', 'Skipped because GEMINI_API_KEY is missing.');
    process.exitCode = 1;
    return;
  }

  // 5 & 6. Provider authentication and model compatibility
  let discovery;
  try {
    discovery = await discoverLiveModels({
      apiKey: env.apiKey,
      apiVersion: env.apiVersion,
      preferredModel: env.configuredModel,
    });
    printStage('PASS', 'Provider Auth', `Authenticated (${discovery.totalModels} models listed).`);
  } catch (err) {
    printStage('FAIL', 'Provider Auth', sanitizeErrorMessage(err));
    printStage('SKIP', 'Model Compatibility', 'Skipped because authentication/network failed.');
    printStage('SKIP', 'Live Session', 'Skipped because authentication/network failed.');
    printStage('SKIP', 'Audio Generation', 'Skipped because authentication/network failed.');
    process.exitCode = 1;
    return;
  }

  if (discovery.candidates.length === 0) {
    printStage(
      'FAIL',
      'Model Compatibility',
      'No models supporting bidiGenerateContent were found for this key.'
    );
    printStage('SKIP', 'Live Session', 'No compatible model.');
    printStage('SKIP', 'Audio Generation', 'No compatible model.');
    process.exitCode = 1;
    return;
  }

  const candidateIds = discovery.candidates.map((c) => c.id).join(', ');
  printStage('PASS', 'Model Compatibility', `Live candidates: ${candidateIds}`);

  // 7 & 8. Actual Live session connection and real audio generation
  const outputPath = path.join(PROJECT_ROOT, 'smoke-output', 'doctor-greeting.wav');
  let passedModel = null;
  let lastErr = null;

  for (const candidate of discovery.candidates) {
    try {
      const result = await runLiveSmokeTest({
        apiKey: env.apiKey,
        model: candidate.id,
        apiVersion: env.apiVersion,
        outputPath,
      });
      passedModel = result;
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (passedModel) {
    printStage(
      'PASS',
      'Live Session',
      `Connected to ${passedModel.model} (setup in ${passedModel.timingsMs.setup}ms).`
    );
    printStage(
      'PASS',
      'Audio Generation',
      `Received ${passedModel.audioBytes} PCM bytes (${passedModel.durationSeconds}s @ ${passedModel.sampleRate}Hz), saved to ${passedModel.outputPath}.`
    );
  } else {
    printStage('FAIL', 'Live Session', sanitizeErrorMessage(lastErr));
    printStage('FAIL', 'Audio Generation', 'No audio produced.');
    hasFailure = true;
  }

  if (hasFailure) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  printStage('FAIL', 'Doctor', sanitizeErrorMessage(err));
  process.exitCode = 1;
});
