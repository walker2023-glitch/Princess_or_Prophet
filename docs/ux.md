# UX Plan

## Teacher experience

The teacher should be able to create playable content quickly.

### Quote authoring

1. Click New Quote.
2. Paste or type the quote.
3. Enter speaker, category, year, source, and link.
4. Optionally add an explanation and theme.
5. Click Generate Question Variations.
6. Review, edit, enable, or disable the drafts.
7. Save the quote to a pack.

The teacher must enter the quote once. Generated distractors should be editable and must never be treated as verified automatically.

### Game hosting

- Select a quote pack.
- Choose number of questions and time limit.
- Choose whether confidence wagers are enabled.
- Choose whether catch-up power-ups are enabled.
- Display a join code.
- Start, pause, skip, or advance questions.
- Show answer explanations and discussion prompts.
- End the game and view learning results.

### Local classroom prototype

When backend setup is unavailable, the teacher can open the local control room, create a demo room, and share the six-digit code with student tabs on the same browser origin. The UI must show a visible `LOCAL DEMO` label and explain that this mode is for development only.

## Student experience

1. Enter the game code.
2. Choose a temporary nickname.
3. Wait in the lobby.
4. Before each question, choose whether to reserve a power-up.
5. Read the question.
6. Activate an eligible power-up if desired.
7. Select an answer.
8. Set confidence from 1-10.
9. Lock the response before reveal.
10. See correctness, explanation, points, and updated position.

In local demo mode, students enter the room code at `/classroom/student`, join with a temporary nickname, and receive room updates through the local browser transport. The student payload must omit the answer key until the reveal phase.

### Offline quote-pack workflow

In demo mode, teachers can save quote packs to the current browser, reopen and edit question variations, duplicate or delete packs, and import/export JSON or CSV. Imported and edited questions are visibly unreviewed until the teacher checks them again. A local room requires a selected pack with enough reviewed questions, unless the teacher explicitly chooses the labeled demo-question set.

T-007 allows a pack to contain multiple quotes. The teacher can add another quote during authoring, select individual quotes during review, and use reviewed questions across the pack in a local room. The local teacher setup also exposes time limit, confidence, catch-up, leaderboard, and shuffle settings. Simulated students are visibly marked as development-only.

## Timing rules

- Help power-ups may be reserved before the question and activated before answer lock.
- Confidence must be submitted before reveal.
- Score or protection power-ups may be used after the question opens but before reveal.
- No power-up may change the answer after the reveal.
- If a student disconnects, the server preserves the last valid state and allows rejoin with the game code.

## Accessibility

- Do not rely on color alone for answer choices.
- Use keyboard-accessible controls.
- Make timer state available in text, not only animation.
- Keep quote text readable on phones.
- Respect reduced-motion preferences.
- Make the confidence slider usable with keyboard arrows and touch.

## Tone

The game should feel energetic and playful, but not mock religious figures or fictional characters. The learning reveal should be calm and informative after the competitive answer phase.
