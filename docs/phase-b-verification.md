# ENE 2.0 — Phase B Verification Record

Checkpoint: `Phase B - Verified Live Voice Foundation`

## 1. Preserved Foundation
- **SDK:** `@google/genai@1.52.0` (`package.json`, `package-lock.json`)
- **Verified Live Model:** `gemini-2.5-flash-native-audio-latest`
- **Backend Relay:** `server/index.mjs`, `server/provider/liveSessionBridge.mjs`, `server/provider/errorClassifier.mjs`
- **Browser Audio & Lifecycle:** `public/pcm-capture-worklet.js`, `src/audio/pcmCodec.ts`, `src/audio/microphoneCapture.ts`, `src/audio/pcmPlayer.ts`, `src/voice/transcriptReducer.ts`, `src/voice/conversationController.ts`, `src/components/DiagnosticsPanel.tsx`, `src/App.tsx`

## 2. Verified Runtime & Automated Results

### Windows Real-Browser Conversation Run (User-Verified)
- Provider ready: `true`
- Model: `gemini-2.5-flash-native-audio-latest`
- SDK version: `1.52.0`
- Session connected and greeting requested successfully
- First greeting audio received (`Greeting latency: 2005 ms`)
- Response latency: `2013 ms`
- Microphone permission granted and `AudioContext` running
- Input audio chunks transmitted: `1202`
- Output audio chunks received: `334`
- Provider `turnComplete` received and conversation returned to `LISTENING`
- No reported provider error

### Automated & CLI Verification (Previously Executed)
- `npm run doctor`: Passed (Node `v24.13.1`, `@google/genai@1.52.0`, `dotenv@16.6.1`, Live connection to `gemini-2.5-flash-native-audio-latest`, `90240` PCM bytes generated).
- `npm run smoke`: Passed (`37` chunks / `115200` PCM bytes @ `24000 Hz`, `2.4s`, saved to `smoke-output/greeting.wav`).
- `node scripts/relay-smoke-test.mjs`: Passed two consecutive backend WebSocket relay calls (`Call 1`: `59` chunks / `157440` bytes, `Call 2`: `59` chunks / `157440` bytes).
- `npm run typecheck` and `npm run build`: Passed cleanly.
- `npm test`: `12/12` local unit/integration tests passed across `tests/phaseA.test.mjs` and `tests/phaseB.test.mjs`.

## 3. Acceptance Criteria Status
- **Verified in real runtime / automated checks:**
  - **Test A (Audible automatic greeting without user speaking first):** Passed in browser runtime (`2005 ms` greeting latency) and `relay-smoke-test.mjs`.
  - **Test B / J (Real speech understanding & non-template audible response):** Passed in real browser runtime (`1202` input chunks -> `334` output chunks, `2013 ms` response latency, returned to `LISTENING`).
  - **Backend-only second call cleanup & reconnect:** Passed in `relay-smoke-test.mjs` (`Call 1` + `Call 2`) and mocked controller tests (`tests/phaseB.test.mjs`).
- **Remaining unverified interactive browser scenarios (not yet explicitly confirmed in live browser runtime):**
  - **Test C:** 10 consecutive uninterrupted conversation turns in a single browser call.
  - **Test D:** Natural mid-speech thinking pauses in the browser without premature cutoff.
  - **Test E:** Mid-conversation topic switching in the browser.
  - **Test F:** Real-audio mid-speech interruption / barge-in cancellation in the browser (verified in unit tests only).
  - **Test G:** Ending a browser call and starting a second browser call in the UI (verified on backend relay and unit tests, not yet confirmed interactively in browser UI).
  - **Test H:** Live network disconnect error recovery in the browser UI.
  - **Test I:** Live microphone mute/unmute toggle during an active browser call (verified in unit tests only).
