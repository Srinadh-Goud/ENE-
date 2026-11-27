import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createAppServer } from '../server/index.mjs';
import { sanitizeErrorMessage } from '../server/provider/liveProbe.mjs';

async function runRelaySession(port, label) {
  const start = Date.now();
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/live`);
  let sessionInfo = null;
  let providerReady = null;
  let greetingRequested = false;
  let audioChunks = 0;
  let audioBytes = 0;
  let tutorTranscript = '';
  let turnComplete = false;

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      try {
        ws.close();
      } catch {
        // Ignore
      }
      reject(new Error(`${label}: timed out after 20000ms`));
    }, 20000);

    ws.on('open', () => {
      ws.send(JSON.stringify({ type: 'start' }));
    });

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString('utf8'));
      if (msg.type === 'session_info') sessionInfo = msg;
      if (msg.type === 'provider_ready') providerReady = msg;
      if (msg.type === 'greeting_requested') greetingRequested = true;
      if (msg.type === 'audio') {
        audioChunks += 1;
        audioBytes += Buffer.from(msg.data, 'base64').length;
      }
      if (msg.type === 'transcript' && msg.role === 'tutor') {
        tutorTranscript += msg.delta;
      }
      if (msg.type === 'turn_complete') {
        turnComplete = true;
        clearTimeout(timeout);
        ws.send(JSON.stringify({ type: 'stop' }));
        ws.once('close', resolve);
      }
      if (msg.type === 'error') {
        clearTimeout(timeout);
        reject(new Error(`${label}: ${msg.code} - ${msg.message}`));
      }
    });

    ws.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });

  assert.ok(sessionInfo?.model, 'Expected session_info with model');
  assert.ok(providerReady, 'Expected provider_ready');
  assert.equal(greetingRequested, true, 'Expected greeting_requested');
  assert.ok(audioChunks > 0 && audioBytes > 0, 'Expected real audio chunks');
  assert.equal(turnComplete, true, 'Expected turn_complete');

  return {
    model: sessionInfo.model,
    setupLatencyMs: providerReady.setupLatencyMs,
    audioChunks,
    audioBytes,
    tutorTranscript: tutorTranscript.trim(),
    elapsedMs: Date.now() - start,
  };
}

async function main() {
  console.log('ENE 2.0 — Phase B Real-Provider Relay Verification');
  console.log('==================================================');
  const srv = await createAppServer({ port: 0 });
  try {
    const health = await fetch(`http://127.0.0.1:${srv.port}/api/health`).then((r) => r.json());
    console.log(`[OK] /api/health -> ok=${health.ok}, sdk=${health.sdkVersion}, hasApiKey=${health.hasApiKey}`);

    const first = await runRelaySession(srv.port, 'Call-1');
    console.log(`[PASS] Call 1: model=${first.model}, setup=${first.setupLatencyMs}ms, chunks=${first.audioChunks}, bytes=${first.audioBytes}, elapsed=${first.elapsedMs}ms`);
    console.log(`       Tutor transcript: "${first.tutorTranscript}"`);

    const second = await runRelaySession(srv.port, 'Call-2');
    console.log(`[PASS] Call 2 (reconnect/cleanup check): chunks=${second.audioChunks}, bytes=${second.audioBytes}, elapsed=${second.elapsedMs}ms`);
    console.log(`       Tutor transcript: "${second.tutorTranscript}"`);
  } catch (err) {
    console.error(`[FAIL] ${sanitizeErrorMessage(err)}`);
    process.exitCode = 1;
  } finally {
    await srv.closeAll();
  }
}

main();
