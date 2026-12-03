# Implementation Status

## T-005A — Local classroom multiplayer simulation

Status: in progress

The local classroom slice is being built without Supabase or another external backend. It will use a provider-neutral transport boundary and `BroadcastChannel` for compatible browser tabs. It is a testing prototype, not production multiplayer.

T-006 adds offline-first content readiness on top of that local room. It does not change the security boundary: browser storage and BroadcastChannel remain development-only.

T-007 extends the offline rehearsal path to multiple quote entries, local game settings, countdown behavior, and simulated answer submissions.

T-003 and T-004 are merged into `main`. Their historical status documents remain in the repository; this document is the current implementation summary.

## Completed in this slice

- Next.js and TypeScript project foundation.
- Zod quote validation schema.
- Question draft generation for five initial question types.
- Editable question options in the teacher prototype.
- Teacher-review gating before a quote can be marked ready.
- Confidence multiplier and points calculation.
- Power-up eligibility rules.
- Unit tests for quote validation, question generation, and scoring.
- Full local quote-pack records with import/export and review gating.
- Local teacher room selection of reviewed quote-pack questions.
- Tests for local content parsing and answer-key withholding.
- Multi-quote local packs with legacy-record migration.
- Multi-row CSV import/export and multiple-quote authoring.
- Local timer/settings and simulated-student answer behavior.

## Not yet connected

- Supabase persistence.
- Teacher authentication.
- Realtime game state.
- Actual quote-pack saving.
- Server-side authorization.
- CI workflow.
- Playwright browser tests.
- Supabase-backed editing and shared persistence.
- Playwright multi-context classroom coverage.

## Known implementation note

The offline prototype persists content only in the current browser. It is suitable for rehearsal and development, not as a shared or secure classroom data store. T-006/T-007 still need manual browser verification and future Playwright multi-context coverage.
