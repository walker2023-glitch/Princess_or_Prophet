# T-006 Plan Review — Offline-first teacher content and classroom readiness

## Goal

Make the local-only product usable for content authoring and classroom rehearsal while Supabase remains unconfigured. A teacher should be able to save a complete quote pack locally, review its generated questions, import/export it, and select its reviewed questions in a local classroom room.

## Scope

- Extend the browser repository from summary-only records to full local quote-pack records.
- Convert reviewed local question variations into classroom questions.
- Add local quote-pack review/edit, duplication, deletion, JSON export, and JSON/CSV import.
- Require a selected local pack or an explicit demo-question choice before creating a local room.
- Add domain tests for import validation and reviewed-question gating.

## Contracts affected

- `LocalQuotePack` is the local persistence shape and remains separate from Supabase rows.
- `questionsFromLocalQuotePack` is the boundary between teacher content and local game questions.
- Reviewed question variations are the only questions eligible for a local game.
- BroadcastChannel remains development-only and unchanged as the room transport boundary.

## Security and content boundaries

- LocalStorage is not secure storage and is not shared over the internet.
- Student payloads continue to receive public room snapshots without answer keys before reveal.
- Imported content starts as unreviewed and requires teacher review.
- No new quotations or external services are added.

## Verification plan

- Unit-test local pack parsing, CSV parsing, review gating, and answer-key withholding.
- Run `npm test` and `npm run build`.
- Manually verify create/edit/save/reopen/import/export and a local room with a selected pack.
- Document any browser-only limitations and remaining backend work.
