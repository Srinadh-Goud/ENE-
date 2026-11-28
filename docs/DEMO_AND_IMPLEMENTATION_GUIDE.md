# ENE 2.0 — Final Demonstration & Technical Implementation Disclosure

## Part 1: Step-by-Step Live Demonstration Guide

### 1. Start the Application Cleanly
```powershell
npm run dev:status
npm run doctor
npm run dev
```
Open the Vite frontend at `http://localhost:5173` (or run `npm run build; npm start` and open `http://127.0.0.1:3001` for unified production preview).

### 2. Onboarding, Guest Mode & Account Persistence
1. Open the Landing page and click **Get Started** or **Start Conversation**.
2. Create an account (with email confirmation in Supabase Auth) or click **Continue as Guest**.
3. Complete Onboarding: choose preferred tutor (*Maya*, *Anand*, *Sofia*, or *Alex*), native language (e.g., *Telugu*, *Hindi*, *Tamil*, *Kannada*, *Malayalam*, or *English*), level, and learning goal.

### 3. Natural Real-Time Voice, Multilingual Assistance, Text & Video
1. Open **Live Companion** and click **Start Call**.
2. Verify automatic greeting from the selected tutor and hands-free listening.
3. Speak naturally in English, or mix native words (e.g., asking how to phrase a thought politely). Interrupt the tutor mid-sentence to demonstrate barge-in cancellation of queued audio.
4. Type a message in the side transcript panel during the call to demonstrate unified **Text Mode** continuity.
5. Toggle **Camera On** (local-only preview), then optionally click **Visual Awareness**, read the consent banner, confirm **Share Camera Context**, and ask the tutor what you are holding.
6. Click **End Call** and verify camera LED/mic indicators turn off immediately.

### 4. Phase E1 Speech Analytics & Phase E2 Educational Feedback
- Immediately after ending a 2+ word call, inspect the **Session Speech Analytics** card (speaking time, pause rate, WPM, pitch variation / quality notes) and the **AI Educational Feedback** card (strengths, grammar clarifications anchored to verbatim phrases, natural alternatives, and native-language explanations).
- Save a suggested vocabulary phrase directly into **Vocabulary Vault**.

### 5. Adaptive Learning Modules (Phases E3–E6)
- **Grammar Studio:** Filter topics, complete deterministic/AI-evaluated exercises, and view explanations.
- **Vocabulary Vault:** Search, filter due items, and review cards with spaced repetition.
- **Mistake Memory:** Inspect recurring grammar concepts and consent toggles.
- **Native Language Bridge:** Enter or speak a native/mixed thought to compare *Simple*, *Natural*, and *Professional* English variants and practice speaking it back.
- **Pronunciation Lab:** Listen to browser reference speech, record an isolated attempt (blocked if live call is active), and review word-level transcript alignment.
- **Roleplay Studio:** Select *Internship Interview* or create a sanitized custom scenario, choose difficulty, and launch a contextual Live conversation.
- **Progress Analytics & History:** Filter date ranges (`today`, `last7`, `last30`, `custom`), inspect empty states vs. real measurements, view/print Session Reports, and download CSV/JSON exports.

### 6. HAI Research Lab (Phase E7)
1. Open **HAI Research Lab** from the sidebar (separate from ordinary learner usage).
2. Read the **Informed Consent Disclosure**, confirm adult (18+) & institutional protocol checks, and receive a pseudonymous `HAI-XXXX-XXXX` code with counterbalanced `AB` or `BA` condition assignment.
3. Walk through Pre-Study baseline, Condition Practice (**Non-AI Static Baseline** vs. **ENE AI-Assisted**), Pre/Post standardized assessments, 5-point Likert surveys, and neutral final preference choices.
4. Authorized researchers (`RESEARCHER_EMAILS` or guest pilot test mode) can view comparative paired statistics (`ai - non_ai`), inspect `RESEARCH_CODEBOOK`, export de-identified CSV/JSON files, or test participant withdrawal.

---

## Part 2: Technical Implementation & AI-Assisted Development Disclosure

- **Engineering Architecture:** ENE 2.0 was developed iteratively across Phases A through E7 with Git checkpoints separating each milestone. Core business rules, statistical estimators (YIN F0, Needleman-Wunsch alignment, spaced repetition, paired study stats), consent gates, and schemas live in shared pure ES modules (`shared/*.mjs`) verified by deterministic unit and HTTP/WebSocket integration tests (`tests/*.test.mjs`).
- **AI-Assisted Development Disclosure:** Portions of software scaffolding, unit tests, documentation, and code auditing were developed with AI coding assistance, while architectural specifications, provider credentials, Supabase database ownership, real-device audio/camera testing, academic study oversight, and final deployment approval remain under human engineering review.
- **Evidence Integrity:** All runtime metrics, session analytics, and comparative research tables compute strictly from observed user activity; no synthetic participants, mock scores, or unverified claims are emitted to learners or researchers.
