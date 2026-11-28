# ENE 2.0 (*Ee Nagaraniki Emaindi*) — Final Technical & Production Verification Report

> **Technical Reference Document** — Prepared as an accurate, evidence-based technical reference for the project team's human-written academic report. Zero participant records, usage metrics, or empirical findings have been fabricated.

- **Production Deployment URL:** `https://ene-ee-nagaraniki-emaindi.onrender.com`
- **GitHub Repository:** `https://github.com/Srinadh-Goud/ENE-` (`main` branch)
- **Verified Application Codebase Commit:** `67c9fd9ef427150b3222e953588ae370ba15da9e` *(Note: documentation commit adding this file follows `67c9fd9`)*

---

## 1. Project Overview

**ENE 2.0 (*Ee Nagaraniki Emaindi*)** — *"Think freely. Speak confidently."* — is a calm, multilingual AI English communication companion designed to improve natural spoken fluency through real-time voice, text, and opt-in video interaction, genuine acoustic speech analytics, schema-validated AI educational feedback, adaptive practice studios, and an academic Human-AI Interaction (HAI) comparative user study module.

ENE intentionally avoids competitive gimmicks, fabricated proficiency scores, scripted dialogue trees, and intrusive UI chrome. Ordinary learner usage and voluntary academic research are kept strictly separate.

---

## 2. Actual Implemented Features (Phases A through E7)

| Module / Phase | Implemented Functionality | Verification Status |
|---|---|---|
| **Core Architecture & Design System** | Warm Ivory (`#F9F7F3`), Primary Teal (`#007D80`), Deep Navy (`#172335`) editorial UI, lazy-loaded route splitting, custom `EneLogo`, responsive desktop/mobile layout (`AppShell`). | Verified live via headless Chromium (`Edge 1280×820` & `390×844` mobile, zero overflow, zero console/page/HTTP errors). |
| **Live Gemini Companion (`LiveRoomPage`)** | Real-time Gemini Live bidirectional audio, automatic contextual single greeting, continuous listening, natural barge-in (`interrupted` audio queue clear), Mute/Unmute + explicit `audio_end`, text chat continuity mid-call, local webcam PiP + opt-in **Visual Awareness** frame sharing, runtime diagnostics drawer (with dev-only latency breakdown). | **WebSocket, greeting, speech VAD, partial transcription, barge-in, Telugu/English text, simulated Chrome mic/camera + Visual Awareness consent, and End Call → Analytics/Feedback UI verified live on Render.** Physical hardware mic/webcam check pending owner walkthrough. |
| **Multilingual Tutor Personalization** | 4 distinct tutors (*Maya*, *Anand*, *Sofia*, *Alex*) with official Gemini Live voices, configurable proficiency, correction style (`conversation_first`, `balanced`, `intensive`), progressive bilingual mode (`native_supported`, `balanced_bilingual`, `english_immersion`), and native-language support (*English*, *Telugu*, *Tamil*, *Hindi*, *Kannada*, *Malayalam* + mixed code-switching). | Unit/integration tested + live bilingual turn verified on Render (`"Sure, absolutely! Nenu help chesta..."`). |
| **Supabase Auth & Guest Mode** | Email/password signup, email confirmation (`mailer_autoconfirm = false`), sign-in, password reset, session restoration, Guest Mode with per-IP rate/duration limits, full `DELETE /api/account` removal, and RLS isolation across 19 tables. | Verified live against remote Supabase project using isolated ephemeral users (`0` RLS leaks across 11 private tables) + `HTTP 401` auth gates verified live on Render. Manual UI signup/email-link check in Chrome pending. |
| **Phase E1 Speech Analytics** | Client/Worker non-blocking YIN fundamental frequency ($F_0$) estimator, RMS speech bursts vs. noise floor, meaningful pauses ($\ge 400\text{ ms}$), WPM with non-Latin/short-phrase reliability guards, filler tracking, response latency, and background exclusion (`muted`, `tutor`, `disconnected`). | Unit & persistence tested (PostgreSQL `analytics_summary` verified live). |
| **Phase E2 Educational Feedback** | Schema-validated Gemini structured post-session review (`EducationalAnalysisService`) returning strengths, verbatim-anchored grammar clarifications, natural alternatives, vocabulary upgrades, cautious speech observations, and native explanations; deduplicated requests + consent gating. | **Verified live on Render** (`POST /api/analyze-session`, `gemini-3.5-flash-lite`, `HTTP 200`). |
| **Phase E3 Learning Intelligence** | **Grammar Studio** (11 structured curriculum topics, deterministic + AI-assisted evaluation), **Vocabulary Vault** (spaced repetition SRS scheduling, duplicate meaning-key prevention, search/filter), **Mistake Memory** (concept grouping, consent-gated adaptive tutor focus brief). | Unit/integration tests + live PostgreSQL sync (`vocabulary_records`, `grammar_mistake_records`, `grammar_exercise_attempts`, `learner_learning_state`) verified. Interactive UI click-through pending. |
| **Phase E4 Bridge & Pronunciation Lab** | **Native Language Bridge** (*Simple*, *Natural*, *Professional* English variants from native/mixed thoughts, semantic speech check, browser TTS), **Pronunciation Lab** (Needleman-Wunsch word-level transcript alignment using transient PCM->WAV audio capture with live-call mic conflict guard and zero fake acoustic IPA scores). | **Bridge translation verified live on Render (`POST /api/practice/bridge-translate`, `HTTP 200`).** Physical mic recording in UI pending. |
| **Phase E5 Roleplay & Adaptive Learning** | Predefined interview, viva, presentation, group discussion, everyday, workplace, and travel roleplays + injection-sanitized **Custom Scenario Builder** (`RoleplayService`) + evidence-based **Adaptive Learning Pathways**. | **Custom scenario generation verified live on Render (`POST /api/roleplay/custom-scenario`, `HTTP 200`).** Live roleplay DB sync verified against Supabase. |
| **Phase E6 Progress Dashboard & Reports** | Unified date-filtered analytics (`today`, `last7`, `last30`, `custom`, `all`), weighted aggregation across modules with empty states for new users, printable session reports, CSV & JSON exports. | Unit tests + remote `/api/analytics/summary` verified against Supabase. Visual UI inspection pending. |
| **Phase E7 HAI Research Lab** | Voluntary adult (18+) Informed Consent Gate, pseudonymous `HAI-XXXX-XXXX` IDs, counterbalanced `AB` / `BA` assignment, **static zero-AI Baseline practice units**, blinded pre/post speaking assessments (`StudyAssessmentService`), Pre-Study / 5-point Likert / neutral comparative questionnaires, researcher-authorized (`RESEARCHER_EMAILS` / `app_metadata.role = "researcher"`) dashboard, de-identified CSV/JSON + Codebook exports, and withdrawal/deletion. | **Blinded rubric verified live on Render (`POST /api/research/assess`, `HTTP 200`).** Live `403` isolation, researcher dashboard, withdrawal, and PostgreSQL persistence verified against Supabase. Real human participant recruitment pending institutional ethics oversight. |

---

## 3. System Architecture

ENE 2.0 runs as a single persistent Node.js server (`server/index.mjs`) in production—or behind Vite's `/api` + `/ws` dev proxy during local development—designed specifically to sustain stateful WebSocket audio streams (`wss://.../ws/live`) between learners and Gemini Live:

1. **Browser Layer (`src/`):**
   - **Audio Capture:** `getUserMedia` (`echoCancellation: true`, `noiseSuppression: true`, `autoGainControl: true`) → `AudioWorkletNode` (`public/pcm-capture-worklet.js`, resampled to **16 kHz mono PCM16** at **640 samples / 40 ms** per frame) → base64 JSON chunks guarded by `WebSocket.bufferedAmount <= 64 KB`.
   - **Audio Playback:** Incoming 24 kHz mono PCM16 chunks decoded into scheduled Web Audio `AudioBufferSourceNode` nodes (`src/audio/pcmPlayer.ts`) with generation-tagged instant queue cancellation (`interrupt()`) on user barge-in.
   - **Acoustic Analytics:** Off-main-thread Web Worker (`src/analytics/speechAnalyticsWorker.ts`) runs energy thresholding, echo gating during tutor playback, and YIN $F_0$ estimation asynchronously without blocking audio frames.
   - **Video:** Video-only `MediaStream` (`audio: false`) for local PiP; optional explicit-consent resized JPEG frame sampling (`~0.5 fps`) sent via `sendRealtimeInput({ video })`.
2. **Backend Relay & Services (`server/`):**
   - `LiveSessionBridge` proxies WebSocket `/ws/live` (`perMessageDeflate: false`) to official `@google/genai` (`1.52.0`) `ai.live.connect`, keeping `GEMINI_API_KEY` server-side.
   - Structured educational AI services (`EducationalAnalysisService`, `LearningPracticeService`, `BridgeAndPronunciationService`, `RoleplayService`, `StudyAssessmentService`) validate inputs against prompt injection (`<untrusted_...>` delimiters), enforce JSON schemas, and handle quota/timeout errors without fabricated fallbacks.
   - `supabaseServer.mjs` authenticates user Bearer tokens and accesses PostgreSQL through user-scoped RLS clients (`SUPABASE_SERVICE_ROLE_KEY` restricted strictly to `DELETE /api/account` user deletion and researcher-authorized `RESEARCHER_EMAILS` aggregate queries).

---

## 4. Technology Stack

- **Frontend:** React 19, TypeScript 7, Vite 8 (Rolldown), Tailwind CSS v4, Web Audio API + `AudioWorklet`, Web Workers, MediaDevices Camera API
- **Backend:** Node.js (`v24.13.1` verified; `>= 20` supported), native `http`, `ws` (`8.23.0`), `@google/genai` (`1.52.0`), `dotenv` (`16.6.1`)
- **Database & Auth:** Supabase Auth (`@supabase/supabase-js` `2.119.2`) + PostgreSQL + Row Level Security (19 tables across migrations `0001`–`0009`)
- **AI Models (via `@google/genai`):**
  - Live Voice/Multimodal: `gemini-2.5-flash-native-audio-latest`
  - Structured Educational & Study Analysis: `gemini-3.5-flash-lite` (with configured model fallbacks)
- **Hosting:** Render persistent Node.js Web Service (`render.yaml`, `Dockerfile`)

---

## 5. HAI Learning Objective Mapping

| HAI Learning / Evaluation Objective | System Mechanism | Verification Status |
|---|---|---|
| **Speech-only interaction** | Voice mode (`AudioWorklet` + streaming PCM16 playback without camera/text input) | Implemented & WS audio streaming tested live; physical browser mic pending |
| **Bilingual & multilingual interaction** | System instructions + Native Language Bridge (*Telugu, Tamil, Hindi, Kannada, Malayalam, English*) respecting code-switching | Tested live on Render (`/ws/live` + `/api/practice/bridge-translate`) |
| **Synchronous speech, video & text interaction** | Live multimodal mode: mic PCM16 + WebSocket mid-call text (`sendRealtimeInput({ text })`) + opt-in `image/jpeg` frames | Voice + text tested live; multimodal camera tested in `multimodalCamera.test.mjs`, hardware UI pending |
| **Comparative AI vs. Non-AI user studies** | Phase E7 within-subject `AB`/`BA` crossover protocol contrasting static zero-AI units vs. Gemini Live tutoring | Tested end-to-end (`shared/haiResearch.mjs`, `/api/research/*`) |
| **Actual vocal variation measurement** | YIN autocorrelation fundamental frequency ($F_0$ mean, std dev, range in Hz) computed from mic frames | Unit tested (`phaseE1SpeechAnalytics.test.mjs`) on synthetic voiced waveforms |
| **Actual pause frequency measurement** | Silence gaps ($400\text{–}12000\text{ ms}$) between speech bursts inside unmuted listening state (`paused/min`) | Unit tested (`phaseE1SpeechAnalytics.test.mjs`) |
| **Actual speech duration measurement** | Cumulative confirmed voiced burst duration excluding muted, tutor-speaking, and disconnected windows | Unit tested (`phaseE1SpeechAnalytics.test.mjs`) |
| **Reference-based content accuracy evaluation** | `EducationalAnalysisService` & `StudyAssessmentService` anchor observations to verbatim quotes / prompt tasks (`not_assessed` for external trivia) | Tested live on Render (`HTTP 200`, `analysisStatus = completed`, blinded rubric `rating = 4`) |
| **Conversion of measured speech data into actionable feedback** | Phase E1 summary object passed directly into Phase E2 prompt (`speechObservations`, `grammarCorrections`, `recommendedExercises`) → ingested into Phase E3 SRS & Mistake Memory | Verified end-to-end via unit tests & live `/api/analyze-session` + Supabase persistence |

---

## 6. Database Architecture

PostgreSQL schema defined sequentially in `supabase/migrations/`:
- `0001`–`0002`: `learner_profiles`, `conversation_sessions`, `conversation_transcripts`, `learning_goals`, `vocabulary_records`, `grammar_mistake_records`, `session_feedback`, `learning_progress` (+ `on_auth_user_created` trigger & explicit `GRANT`s).
- `0003`–`0004`: Added `conversation_sessions.analytics_summary` and `feedback_summary` + update RLS policy.
- `0005`: Added SRS & mistake memory columns (`meaning_key`, `concept_key`, `revision_history`, etc.), `grammar_exercise_attempts`, `learner_learning_state`.
- `0006`: Added `learner_profiles.bilingual_mode`, `bridge_practice_records`, `pronunciation_practice_attempts`, `learner_practice_state`.
- `0007`: Added `custom_roleplay_scenarios`, `roleplay_sessions`, `learner_adaptive_state`.
- `0008`: Added `learner_profiles.study_consent` + composite user/timestamp indexes.
- `0009`: Added `research_study_configs`, `research_participants` (`UNIQUE(user_id, study_version)`), `research_assessments` (`UNIQUE(participant_code, condition, timing, task_id)`).

All **19 tables** were verified live on Supabase with **`service_role` HTTP `200`**, **`anon` HTTP `401`**, and **0 cross-user rows leaked across 11 private tables**.

---

## 7. AI Conversation Workflow & Latency Tuning

1. Browser checks `/api/health` and opens `wss://<host>/ws/live` (`perMessageDeflate: false`).
2. Client sends `{ type: 'start', personalization, mode, authToken }`. `LiveSessionBridge` validates auth/rate limit, resolves `GEMINI_LIVE_MODEL` (`0 ms` when set), connects to `@google/genai` Live with `responseModalities: [Modality.AUDIO]`, `inputAudioTranscription: {}`, `outputAudioTranscription: {}`, `contextWindowCompression: { slidingWindow: {} }`, `sessionResumption: {}`, and explicit VAD sensitivity (`START_SENSITIVITY_HIGH`, `END_SENSITIVITY_HIGH`, `prefixPaddingMs: 120`, `silenceDurationMs: 500`).
3. Once `setupComplete` fires, `LiveSessionBridge` triggers one contextual personalized greeting (`triggerGreetingOnce`) and enters active streaming.
4. User speech (`16 kHz PCM16`, `40 ms` / `640` samples) and text/video stream continuously via `sendRealtimeInput`. When the user pauses (`>= 500 ms` silence), Gemini emits progressive `inputTranscription` deltas followed by `24 kHz PCM16` audio + `outputTranscription`. User speech mid-response triggers `serverContent.interrupted`, clearing the browser `AudioPlayer` queue immediately.

---

## 8. Speech Analytics Methodology

- **Fundamental Frequency ($F_0$):** YIN estimator (`src/analytics/pitchEstimator.ts`) over `1024`-sample windows (`64 ms`) with validity rejection on clipping, low RMS, or sub-threshold confidence.
- **Voice Activity & Pause Accounting:** Adaptive noise-floor RMS bursts (`>= 120 ms` minimum speech, `240 ms` hangover) classified into timeline spans. Gaps during `tutor` audio playback, `muted`, or `disconnected` states are explicitly excluded from hesitation counts.
- **Speech Rate:** Words per speaking minute computed solely when `learnerSpeakingSeconds >= 10` and `multilingualOrNonLatinDetected === false`, preventing distorted rates on short fragments or mixed scripts.
- **Strict Non-Diagnosis Guarantee:** Acoustic pitch/rate metrics never infer confidence scores, emotion, anxiety, or intelligence.

---

## 9. Research Methodology (Phase E7)

- **Design:** Voluntary adult (18+) **within-subject crossover comparative design** (`AB`: Non-AI static baseline first → AI-assisted second; `BA`: AI-assisted first → Non-AI baseline second) with balanced sequential allocation (`assignBalancedConditionOrder`).
- **Blinded Evaluation:** `StudyAssessmentService` strips experimental condition labels (`non_ai` vs. `ai`) before LLM rubric scoring (`1–5` anchored scale) and supports manual human review override.
- **Statistical Integrity:** `computeResearchStudyAnalytics` reports descriptive small-$N$ summaries and paired post-condition differences strictly across complete non-withdrawn pairs. Exports (`CSV`, `JSON`, `RESEARCH_CODEBOOK`) use pseudonymous `HAI-XXXX-XXXX` codes and omit names, emails, and unconsented transcripts.

---

## 10. Actual Technical Test & Production Verification Results

| Check / Suite | Scope | Actual Result |
|---|---|---|
| `npm run typecheck` (`tsc --noEmit`) | Complete TypeScript frontend + shared `.d.mts` | **PASS** — `0` errors |
| `npm test` (`node --test tests/*.test.mjs`) | Unit + HTTP/WS integration regression suite | **PASS** — `87 / 87` tests passed (`26,846.87 ms`) |
| `npm run build` (`tsc --noEmit && vite build`) | Production client bundle compilation | **PASS** — `121` modules built cleanly (`387 ms`) |
| **Live Supabase E2E Verification (`0001`–`0009`)** | Remote DB schema (19 tables), RLS (`anon=401`, cross-user 0/11 leaks), Auth login/refresh, E1–E7 cloud writes/reads, researcher `403`/`200`, `DELETE /api/account` | **PASS** (using isolated temporary users deleted cleanly afterward) |
| **Live Production Bundle & Auth (`Render`)** | `GET /`, `GET /assets/index-CvczQdXV.js`, `GET /api/health`, unauth `/api/profile`, `/sessions`, `/learning/state`, `/analytics/summary`, `/research/dashboard` | **PASS** — Bundle `HTTP 200` (`699,378 B`, zero server secrets leaked); all 5 private routes returned **`401`** |
| **Live Production AI Endpoints (`Render`)** | `/api/analyze-session` (E2), `/api/practice/bridge-translate` (E4), `/api/roleplay/custom-scenario` (E5), `/api/research/assess` (E7) | **PASS** — All 4 returned **`HTTP 200`** with real Gemini structured outputs |
| **Live Production WebSocket Gemini Live (`Render`)** | `wss://ene-ee-nagaraniki-emaindi.onrender.com/ws/live` (`67c9fd9` verified via `modelResolutionMs: 0`) | **PASS** — Setup `100 ms`; Greeting first audio `+3,461 ms`; **First partial `inputTranscription` `+570 ms` after speech end** *(improved from `+1,915 ms`)*; **First tutor audio `+2,790 ms` after speech end** *(improved from `+4,494 ms`)*; **Multilingual Telugu turn** (`"Sure, absolutely! Nenu help chesta. Edi kavali neeku?"`); **Barge-in `interrupted` at `5,611 ms`** |
| **Headless Chromium E2E UI Acceptance (`Edge` on Render)** | Landing (Desktop `1280×820` + Mobile `390×844`), Guest login, 4-step Onboarding, Live Call (`Connected`, greeting, fake mic/camera, Visual Awareness consent, mid-call text, `End Call` → `Session Speech & Conversation Measurements` + `Session Educational Review`), Grammar Studio, Vocabulary Vault, Native Bridge (`Telugu`), Pronunciation Lab, Roleplay Studio, Mistake Memory, Progress Analytics, History, HAI Research Lab, Mobile AppShell, Settings Reset | **PASS (`15 / 15` UI checks)** — `0` console errors, `0` uncaught exceptions, `0` HTTP `>= 400` errors on `https://ene-ee-nagaraniki-emaindi.onrender.com` |

---

## 11. Production Deployment Details

- **Live Web URL:** `https://ene-ee-nagaraniki-emaindi.onrender.com`
- **Start / Build Configuration:** `render.yaml` (`buildCommand: npm ci && npm run build`, `startCommand: NODE_ENV=production HOST=0.0.0.0 node server/index.mjs`, `healthCheckPath: /api/health`, `PORT=10000` assigned by Render)
- **Environment Security:** `.env` ignored by `.gitignore`; `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` reside exclusively in Render & local backend environment variables and are absent from the client bundle.

---

## 12. Known Limitations

1. **Render Free Tier Cold Start & Geography:** Render free instances spin down after inactivity (`~7.7 s` first `/api/health` wake observed when cold) and add ~`700–1,400 ms` WAN RTT from India to Render's US host region, causing total end-of-speech → first AI audio turnaround (~`2.8 s` measured from India) to exceed `1–2 s` despite `570 ms` VAD transcription commit.
2. **Pronunciation Assessment Scope:** Uses Gemini audio transcription + Needleman-Wunsch word-level alignment rather than acoustic phoneme-level IPA forced alignment.
3. **External Provider Quotas:** Subject to Gemini API developer/tier rate limits and Render instance sleep policies.
4. **No Empirical Human Study Claims:** No real human study participants have been enrolled yet.

---

## 13. LLM-Assisted Development Disclosure

Portions of code scaffolding, refactoring, regression test authoring, latency diagnostics, and technical documentation across Phases A–E7 were prepared with AI coding assistance under human architectural direction, verification, credential ownership, and final deployment approval. All reported test counts, HTTP statuses, database states, and millisecond measurements reflect actual tool observations on the repository and live deployment.

---

## 14. Manual Tests Still Requiring Human Verification

Automated headless Chromium E2E UI verification on the live Render URL passed cleanly (`15/15` UI suites, zero console/HTTP errors) using simulated media streams. Because physical microphone/speaker acoustics, webcam optics, real inbox email delivery, and real human ethics/study participation cannot be executed in headless browser automation, the project team should manually complete:
1. **End-to-End Physical Microphone & Speaker Test (Chrome on Render URL):** Confirm echo cancellation (especially without headphones), live progressive partial captions while speaking, spoken barge-in while tutor speaks, Mute/Unmute, and LED mic turn-off on `End Call`.
2. **Physical Webcam & Opt-In Visual Awareness Test:** Verify local PiP preview, corner move/expand controls, consent dialog before `Visual Awareness`, holding up a physical object for contextual recognition, and camera hardware indicator off after `End Call`.
3. **Real Inbox Signup & Confirmation Test:** Register a real email on the deployed Render URL, click the Supabase verification link in your inbox, sign out, log back in, and verify dashboard/history restoration across browser reload.
4. **Desktop & Mobile Viewport Check:** Spot-check responsive navigation, sidebar drawer, and Live stage layout on a physical smartphone screen.
5. **Pre-Study Ethics & Pilot Check:** Obtain institutional approval and run a human pilot in **HAI Research Lab** before collecting study participant data.

---

## 15. Final Commit Identifier

- **Verified Codebase Commit (Live on Render):** `67c9fd9ef427150b3222e953588ae370ba15da9e`
- **Documentation Deliverable Commit:** Included in the subsequent push adding `FINAL_PROJECT_REPORT.md`.
