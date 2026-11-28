# ENE 2.0 — Phase E7 Technical Methodology & Researcher Operating Guide

> **Academic Transparency Notice:** This document specifies the implemented experimental design, measurement pipelines, non-AI baseline isolation, assessment rubric, privacy safeguards, and operating steps for exploratory pilot evaluation of ENE 2.0. It does **not** report study outcomes or empirical findings prior to real participant data collection.

---

## 1. Research Objective
To conduct an exploratory, counterbalanced within-subject comparative evaluation comparing **Condition A (Conventional Self-Guided Non-AI Practice)** against **Condition B (ENE AI-Assisted Practice)** across measurable short-session speech indicators, blinded structured task ratings, and learner perceptions.

## 2. Experimental Design
- **Design Type:** Counterbalanced within-subject crossover design (`AB` vs `BA`).
- **Balanced Allocation:** `assignBalancedConditionOrder` assigns new consenting participants to `AB` (`Non-AI first -> AI second`) or `BA` (`AI first -> Non-AI second`) to minimize sequence imbalance. Assignments lock on enrollment (`lockedAt`) and are not changed silently.
- **Independent Variables (IV):** Practice Condition (`non_ai` vs `ai`), Sequence Order (`AB` vs `BA`), and recorded Interaction Modality (`voice`, `text`, `video`, `multimodal`).
- **Dependent Variables (DV):**
  - *Speech Performance (Phase E1)*: unmuted learner speaking duration (seconds), reliable speaking rate (WPM), meaningful pause frequency (pauses/speaking minute), mean pause duration (seconds), pitch F0 standard deviation (Hz), finalized word count.
  - *Task Quality Rubric (1–5 Anchored)*: `overallClarityRating` (1 = difficult to follow / off-topic, 3 = understandable main points with some gaps, 5 = clear, relevant, well-organized expression) + qualitative task observations marked with evaluator provenance (`ratedBy: 'ai' | 'human'`).
  - *Learner Experience & Preference*: Project-specific 5-point agreement post-condition items (disclosed as non-standardized) and neutral final preference choice.

## 3. Non-AI Baseline Isolation (`Condition A`)
- Delivered via static reference guides, grammar explanations, vocabulary cards, timed self-practice speaking prompts, and deterministic client-side multiple-choice checks (`NON_AI_BASELINE_UNITS`).
- Makes **zero generative AI calls** during practice (`Condition A`).
- Practice timers match the configured duration of Condition B (`practiceDurationMinutes`).

## 4. AI-Assisted Condition (`Condition B`)
- Uses the verified **Gemini Live (`gemini-2.5-flash-native-audio-latest`)** companion session via existing `ConversationController` / `LiveSessionBridge`, logging only features actually activated (`aiFeaturesUsed`).

## 5. Standardized Speaking Assessments
- Four parallel pre/post speaking tasks (`task-pre-a`, `task-post-a`, `task-pre-b`, `task-post-b`) are captured using the exact same isolated `AudioWorklet` PCM16 recorder (`SpeechAnalyticsSession`) and transient backend recognition pipeline across both conditions.
- No tutoring hints or live corrections appear during standardized assessment recording, and rubric evaluation prompts strip condition labels where practical (`StudyAssessmentService`) before post-study debrief/review.

## 6. Privacy, Ethical Constraints & Statistical Rules
- Separate explicit opt-in consent restricted to consenting adults (`18+`), with institutional/instructor approval disclosure, voluntary pause/stop/withdrawal, and zero PII/raw audio/video/transcripts exported by default.
- Pseudonymous participant codes (`HAI-XXXX-XXXX`) mitigate re-identification in exports while explicitly avoiding claims of absolute anonymity.
- Descriptive small-N statistics (`n`, mean, median, SD, min, max, strictly paired complete-pair differences) exclude incomplete pairs, prohibit substituting missing metrics, prohibit attributing higher pitch or speed as inherently superior communication, and make **no** claims of long-term learning gains or statistical significance unless separately tested externally.

## 7. Researcher Operating Guide
1. Run all Supabase migrations `0001` through `0009_phase_e7_hai_research.sql` in the SQL Editor.
2. Configure `RESEARCHER_EMAILS=your-researcher-email@domain.com` in server `.env` (or assign `app_metadata.role = "researcher"` in Supabase Auth).
3. Open **HAI Research Lab**, verify configurable study parameters (`studyVersion`, `taskVersion`, durations, topic, modality).
4. Guide consenting adult participants through **Consent -> Pre-Study -> Sequence Block 1 (Pre-Test -> Practice -> Post-Test -> Post-Questionnaire) -> Sequence Block 2 -> Final Preference**.
5. Inspect descriptive summaries under the **Researcher Dashboard**, perform optional manual `ratedBy: 'human'` rubric review, and export anonymized-by-pseudonym CSV/JSON + Research Codebook.

## 8. Academic Disclosure (AI-Assisted Software Engineering)
Portions of ENE 2.0's software architecture and implementation were built with AI coding assistance and verified against automated tests (`node --test`), TypeScript static checks, and production bundling before pilot execution. All research study datasets remain strictly participant-generated and non-fabricated.
