# T-007 Plan Review — Complete the offline classroom MVP

## Goal

Turn the local-only prototype into a complete rehearsal environment without adding an external backend. The primary contracts are multi-quote local packs, reviewed-question selection, local room settings, and development-only simulated students.

## Scope

- Migrate one-quote local records to a multi-quote record without losing existing data.
- Add multi-row CSV and JSON pack handling.
- Let teachers add and review multiple quotes.
- Pass local game settings into teacher and student room state.
- Add a visible local timer and simulated answer controls.
- Add unit coverage for multi-quote adaptation and import behavior.

## Boundaries

- LocalStorage and BroadcastChannel remain development-only and are not internet multiplayer.
- The teacher tab remains authoritative only inside the local simulation.
- Imported and edited questions remain unreviewed until teacher approval.
- No authentication, external service, or unverified quotation is introduced.

## Verification plan

- Run `npm test`, `npm run build`, and `git diff --check`.
- Manually verify adding multiple quotes, refreshing, editing, importing/exporting, selecting a pack, and running a local round.
- Browser multi-context automation remains a follow-up if Playwright is not available in the repository.
