# Architecture

## System boundary

The product has three actors:

- Teacher: creates quote packs, reviews questions, hosts games, and sees class results.
- Student: joins a game with a code and nickname, answers questions, uses power-ups, and sees personal/game results.
- Server: owns the authoritative game state, scoring, timing, and validation.

## Main flow

~~~text
Teacher creates quote
  -> App generates question drafts
  -> Teacher reviews and publishes quote pack
  -> Teacher starts game
  -> Students join with code
  -> Server broadcasts question phase
  -> Students reserve/use power-ups and submit answer/confidence
  -> Server locks submissions and calculates scores
  -> Server broadcasts reveal and explanation
  -> Next question
~~~

## Game state

A game moves through explicit phases:

- lobby
- power_up_selection
- question_open
- answer_lock
- reveal
- finished

The server is the source of truth for the current phase and deadlines. Clients may display optimistic UI, but they cannot decide whether an action is valid.

## Realtime events

Initial event vocabulary:

- game:joined
- game:player_updated
- question:opened
- powerup:reserved
- powerup:activated
- answer:submitted
- question:revealed
- scoreboard:updated
- game:finished

Each event should include a game identifier, question identifier when relevant, server timestamp, and enough data for clients to recover after reconnecting.

## Local classroom simulation

Before an external realtime provider is configured, T-005A uses a provider-neutral room transport interface with a `BroadcastChannel` implementation. The teacher tab acts as the authoritative room coordinator for the local simulation. Students receive public room snapshots and send answer submissions back through the transport.

The local transport is the fallback when Supabase env vars are absent. It works only between compatible tabs or windows on the same origin and browser profile. It is not secure internet multiplayer.

When `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are set, the same `RoomTransport` interface is implemented with two private Supabase Realtime broadcast channels. The teacher tab remains authoritative and still publishes `toPublicRoomState` snapshots, so the answer key is not in the payload before reveal. `classroom-room:{code}:state` carries snapshots. `classroom-room:{code}:actions` carries joins and answers. Joining a private channel requires a SELECT policy, so students subscribe only to the state topic. They send joins and answers with `httpSend` on an unsubscribed private actions channel, which checks INSERT and does not let them read other answers. Authenticated Realtime access requires a row in `public.classroom_teachers`. A refreshed teacher restores the full room, including the answer key, from that browser's localStorage. A refreshed student reuses the participant id and join token stored in that browser. See README, "Supabase setup for the playtest".

## Scoring

## Offline teacher content

When Supabase is unavailable, the browser repository stores complete quote-pack records under a localStorage key. The record includes the teacher-entered quote and generated question variations. `questionsFromLocalQuotePack` converts only reviewed variations into local game questions. Imported JSON and CSV content starts as draft/unreviewed content and cannot enter a local room until the teacher reviews it.

Local quote packs are development data, not secure persistence. A future Supabase repository should preserve the same repository-level operations without treating localStorage as an authorization boundary.

T-007 stores a pack as multiple `LocalQuoteEntry` records. The adapter flattens reviewed drafts across entries into a game question list. Legacy T-006 records with one `quote` and `drafts` pair are normalized into a one-entry `quotes` array when read. Local room settings travel with the public snapshot for display; the countdown is a rehearsal convenience, not a trusted timing authority.

The server calculates:

1. Base points from correctness and optionally response time.
2. Confidence multiplier after the student locks a 1-10 confidence value.
3. Valid power-up effects.
4. Catch-up adjustments, if enabled by the game settings.

Recommended initial confidence behavior:

- Correct answer: confidence 1-10 maps from 0.65x to 2.0x.
- Incorrect answer: 0 points in the classroom MVP.
- Competitive risk mode can be added later; it must be an explicit game setting.

## Security and privacy

- Students use temporary nicknames for the MVP.
- Teacher-only actions require authentication.
- Game codes must be difficult to guess and expire after the game.
- The server validates all submitted answer IDs against the active question.
- Do not expose answer keys before reveal.
- Do not store unnecessary student identifiers.
- Never put service-role Supabase credentials in browser code.
