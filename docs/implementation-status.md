# Implementation Status

## T-005A — Local classroom multiplayer simulation

Status: in progress

The local classroom slice is being built without Supabase or another external backend. It will use a provider-neutral transport boundary and `BroadcastChannel` for compatible browser tabs. It is a testing prototype, not production multiplayer.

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

## Not yet connected

- Supabase persistence.
- Teacher authentication.
- Realtime game state.
- Actual quote-pack saving.
- Server-side authorization.
- CI workflow.
- Playwright browser tests.

## Known implementation note

The prototype currently keeps form state in the browser. The Save button confirms the review gate but does not persist data yet. Persistence is intentionally the next task after this local behavior is tested.
