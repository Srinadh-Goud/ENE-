# ENE 2.0 (*Ee Nagaraniki Emaindi*)

> **Think freely. Speak confidently.** — A calm, multilingual AI English communication companion combining real-time Gemini Live voice/video/text tutoring, acoustic speech analytics, personalized educational feedback, adaptive practice studios, and an academic Human-AI Interaction (HAI) research module.

---

## System Architecture

ENE 2.0 uses a decoupled **React/Vite client** paired with a **persistent Node.js HTTP + WebSocket relay server** backed by **Gemini API (`@google/genai`)** and **Supabase Auth & PostgreSQL (with Row Level Security)**:

- **Frontend (`src/`):** React 19 + TypeScript + Tailwind CSS v4 (Warm Ivory `#F9F7F3`, Primary Teal `#007D80`, Deep Navy `#172335`), lazy-loaded feature modules, AudioWorklet (`public/pcm-capture-worklet.js`, 16 kHz mono PCM16 capture with echo cancellation), streaming 24 kHz PCM16 playback (`src/audio/pcmPlayer.ts`), Web Worker / main-thread YIN acoustic speech analytics (`src/analytics/`), and consent-only local camera preview + optional visual awareness (`src/video/cameraController.ts`).
- **Backend (`server/index.mjs`):** Single Node.js HTTP + `/ws/live` WebSocket server (`ws`) that keeps `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` strictly server-side, proxies Gemini Live bidirectional audio/text/video (`LiveSessionBridge`), serves the production `dist/` bundle or split-origin CORS APIs, and enforces authentication, rate limits, input sanitization, and researcher authorization.
- **Database (`supabase/migrations/`):** Sequential PostgreSQL migrations `0001`–`0009` with strict `auth.uid() = user_id` RLS policies across profiles, sessions, transcripts, speech analytics, educational feedback, vocabulary SRS, mistake memory, bilingual practice, pronunciation alignment, roleplay scenarios, and HAI comparative study tables.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Web Audio API + AudioWorklet, MediaDevices Camera API
- **Backend:** Node.js `>= 20`, native `http`, `ws`, official `@google/genai` SDK (`1.52.0`), `dotenv`
- **Auth & Database:** Supabase Auth (`@supabase/supabase-js` v2) + PostgreSQL + Row Level Security
- **AI Models (via server-side `@google/genai`):**
  - Live voice/multimodal companion: `gemini-2.5-flash-native-audio-latest` (auto-discovered via `models.list` `bidiGenerateContent`)
  - Structured educational analysis, bridge translation, custom roleplay & blinded study evaluation: `gemini-3.5-flash-lite` (with configurable override via `GEMINI_ANALYSIS_MODEL`)

---

## Installation & Setup (Windows PowerShell)

```powershell
# 1. Install dependencies
npm install

# 2. Configure environment variables
Copy-Item .env.example .env
# Edit .env with your GEMINI_API_KEY and Supabase credentials
```

### Required Environment Variables

| Variable | Scope | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Backend only | Required for Gemini Live voice/video calls & structured educational AI services |
| `GEMINI_LIVE_MODEL` | Backend only | Optional explicit override for Gemini Live model |
| `GEMINI_ANALYSIS_MODEL` | Backend only | Optional override for E2/E3/E4/E5/E7 structured JSON model |
| `NODE_ENV` | Backend | `development` locally or `production` when deployed |
| `HOST` | Backend | Bind host (`127.0.0.1` local, `0.0.0.0` containers/PaaS) |
| `PORT` | Backend | Backend HTTP/WS port (default `3001`) |
| `CLIENT_PORT` | Dev Vite | Vite dev server port (default `5173`) |
| `ALLOWED_ORIGINS` | Backend | Comma-separated allowed origins when frontend & backend are split-hosted |
| `VITE_API_BASE_URL` | Frontend build | Optional backend HTTP base URL for split CDN deployments (blank for single-origin) |
| `VITE_WS_BASE_URL` | Frontend build | Optional backend WS base URL (`wss://...`) for split CDN deployments |
| `VITE_SUPABASE_URL` | Frontend public | Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | Frontend public | Supabase public anon or `sb_publishable_*` key |
| `VITE_SUPABASE_GOOGLE_OAUTH_ENABLED` | Frontend public | `true` only when Google OAuth is enabled in Supabase Auth |
| `SUPABASE_URL` | Backend | Supabase Project URL |
| `SUPABASE_ANON_KEY` | Backend | Supabase public anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend secret | Supabase `service_role` or `sb_secret_*` key for admin account deletion & researcher queries |
| `RESEARCHER_EMAILS` | Backend | Comma-separated emails authorized to view Phase E7 aggregate dashboard & exports |
| `GUEST_MAX_SESSIONS_PER_HOUR` | Backend | Per-IP hourly live-session cap for guests (default `5`) |
| `GUEST_MAX_SESSION_SECONDS` | Backend | Guest call duration cap in seconds (default `600`) |

> **Never place `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in any `VITE_*` variable or commit `.env` to Git.**

---

## Supabase SQL Migration Execution Order

Run migrations in **exact numerical order** in Supabase Dashboard → SQL Editor:

1. `supabase/migrations/0001_ene_auth_and_learning.sql` — base profiles, sessions, transcripts, goals, vocabulary, mistakes, feedback, progress + `on_auth_user_created` trigger + RLS
2. `supabase/migrations/0002_grant_table_privileges.sql` — explicit `GRANT` privileges to `authenticated` and `service_role` (prevents `42501` permission denied on tables created via `0001`)
3. `supabase/migrations/0003_session_speech_analytics.sql` — `conversation_sessions.analytics_summary` + update RLS policy
4. `supabase/migrations/0004_session_educational_feedback.sql` — `conversation_sessions.feedback_summary`
5. `supabase/migrations/0005_phase_e3_learning_memory.sql` — SRS columns on `vocabulary_records`, mistake memory columns + unique indexes, `grammar_exercise_attempts`, `learner_learning_state`
6. `supabase/migrations/0006_phase_e4_bridge_and_pronunciation.sql` — `learner_profiles.bilingual_mode`, `bridge_practice_records`, `pronunciation_practice_attempts`, `learner_practice_state`
7. `supabase/migrations/0007_phase_e5_roleplay_and_adaptive.sql` — `custom_roleplay_scenarios`, `roleplay_sessions`, `learner_adaptive_state`
8. `supabase/migrations/0008_phase_e6_analytics_indexes.sql` — `learner_profiles.study_consent` + composite user-date indexes
9. `supabase/migrations/0009_phase_e7_hai_research.sql` — `research_study_configs`, `research_participants`, `research_assessments` + RLS

### Verification Query After Running Migrations

```sql
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;
```

**Expected result:** All 19 ENE tables listed with `rowsecurity = true`.

---

## Development, Diagnostics & Production Commands

```powershell
# Start controlled frontend (5173) + backend (3001)
npm run dev

# Inspect running ENE server status and port occupancy
npm run dev:status

# Stop only ENE processes cleanly without touching unrelated Node apps
npm run dev:stop

# Safely stop & restart ENE dev servers
npm run dev:restart

# Verify Node, dependencies, .env, Supabase config, and live Gemini audio
npm run doctor

# Verify real two-call WebSocket relay & greeting synthesis
npm run smoke

# TypeScript check, full automated test suite, and production build
npm run typecheck
npm test
npm run build

# Start unified production server (serves dist/ + /api/* + /ws/live)
npm start
```

---

## Production Deployment

Because ENE 2.0 maintains persistent stateful `/ws/live` WebSocket connections bridged to Gemini Live, **do not deploy the backend to stateless serverless functions**. Use a persistent Node.js or container host:

- **Single-Origin Deployment (Recommended — Render / Railway / Fly.io / Docker):**
  - Included manifests: [`render.yaml`](render.yaml) and [`Dockerfile`](Dockerfile).
  - Build command: `npm ci && npm run build`
  - Start command: `NODE_ENV=production HOST=0.0.0.0 node server/index.mjs`
  - Health check path: `/api/health`
  - Add your deployed HTTPS origin in **Supabase Dashboard → Authentication → URL Configuration → Site URL & Redirect URLs**.
- **Split Hosting (Static CDN frontend + Node WebSocket backend):**
  - Deploy `dist/` built with `VITE_API_BASE_URL=https://api.example.com` and `VITE_WS_BASE_URL=wss://api.example.com`.
  - Set `ALLOWED_ORIGINS=https://app.example.com` on the Node backend so HTTP CORS and `/ws/live` WebSocket `Origin` verification accept only your frontend domain.

---

## Implemented Feature Modules (Phases A–E7)

- **Live Companion:** Real-time Gemini Live voice, text, and opt-in Visual Awareness camera interaction across 4 tutors (*Maya*, *Anand*, *Sofia*, *Alex*), multilingual support (English, Telugu, Tamil, Hindi, Kannada, Malayalam + mixed code-switching), natural interruptions, mute/unmute, and resource cleanup.
- **Speech Analytics (Phase E1):** Genuine speaking duration (excluding muted/tutor/disconnect gaps), meaningful pauses (`>= 400 ms`), WPM with non-Latin/short-utterance guards, YIN F0 pitch variation, filler tracking, and response latency.
- **Educational Feedback (Phase E2):** Schema-validated grammar corrections anchored to verbatim learner phrases, natural alternatives, vocabulary upgrades, content observations, and native-language explanations.
- **Grammar Studio, Vocabulary Vault & Mistake Memory (Phase E3):** 11 interactive grammar topics, deterministic & AI-assisted evaluation, spaced-repetition vocabulary flashcards, grouped mistake memory, and consent-gated adaptive tutor briefs.
- **Native Language Bridge & Pronunciation Lab (Phase E4):** Thought-to-natural-English translation (`Simple` / `Natural` / `Professional`), progressive bilingual modes, semantic speaking checks, and Needleman-Wunsch word/transcript comparison using transient audio capture.
- **Roleplay Studio & Adaptive Learning (Phase E5):** Contextual workplace, interview, viva, travel, everyday, and sanitized custom scenarios plus adaptive pathways.
- **Progress Dashboard & Reports (Phase E6):** Zero fabricated metrics; unified date-filtered aggregation, printable/exportable session reports, CSV/JSON exports.
- **HAI Research Lab (Phase E7):** Voluntary, adult-confirmed crossover comparative study (`AB` / `BA`), static non-AI baseline condition, blinded pre/post assessments, Likert & neutral comparative questionnaires, researcher-authorized analytics/codebook export, and withdrawal/deletion.

---

## Known Limitations & Security/Privacy Guarantees

- Pronunciation Lab uses speech-to-text alignment rather than phoneme-level acoustic IPA scoring.
- Visual Awareness shares periodic resized JPEG frames only after explicit in-call consent; camera video and raw microphone audio are never stored persistently.
- Gemini Live API usage and free-tier hosting remain subject to external provider quotas and wake/cold-start policies.
- Speech variation metrics never infer psychological confidence, anxiety, or intelligence.

---

## Troubleshooting

- **`EADDRINUSE` on ports 3001 / 5173:** Run `npm run dev:status` and `npm run dev:stop`.
- **`42501 permission denied` or `PGRST205` from Supabase:** Execute migrations `0002` through `0009` in Supabase SQL Editor in numerical order.
- **`403` on Research Lab Dashboard:** Add the researcher's login email to `RESEARCHER_EMAILS` in `.env` (or set `app_metadata.role = "researcher"` on the Supabase user) and restart the backend.
- **Live audio interrupted by speaker output:** Use headphones or verify browser echo cancellation is enabled in OS audio settings.
