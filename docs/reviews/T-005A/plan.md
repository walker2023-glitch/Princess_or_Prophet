# T-005A Plan Review — Local Classroom Multiplayer Simulation

## Goal

Validate the live teacher/student classroom experience without requiring a database or external account.

## Scope

- Add a provider-neutral room transport contract.
- Implement a `BroadcastChannel` transport with local storage snapshots for compatible browser tabs.
- Add a teacher control room for creating and advancing a local game.
- Add a student room for joining with a code, answering, locking confidence, and viewing reveals.
- Keep answer evaluation and scoring in the room/domain layer.
- Keep existing `/play`, teacher authoring, local quote-pack storage, and Supabase code working.

## Explicit limitations

- This is a development-only local simulation, not internet multiplayer.
- BroadcastChannel only connects compatible browser contexts on the same origin/profile.
- Local room state is not secure or durable across browsers.
- Mock questions are used because the local quote-pack summary does not yet contain a complete playable question payload.
- Supabase, authentication, and external services are intentionally not used.

## Affected contracts

- New room message and participant types under `lib/classroom/`.
- New teacher room state and transport boundary.
- New local classroom routes.
- Documentation describing local state and the future realtime adapter boundary.

## Verification plan

1. Run unit tests covering room transitions, answer locking, scoring, and answer-key withholding.
2. Run the production build.
3. Open the teacher and student local routes in separate tabs.
4. Join at least three students with different nicknames.
5. Run multiple questions through reveal and leaderboard states.
6. Confirm the student payload has no correct answer before reveal.
