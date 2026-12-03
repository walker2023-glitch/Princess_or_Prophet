-- Playtest access for signed-in teachers, plus private Realtime channels.
-- Do not disable row level security. Do not grant these tables to anon.
-- Re-running this file is safe: grants and policies are replaced, not stacked.

revoke all on table public.profiles from anon, public;
revoke all on table public.quote_packs from anon, public;
revoke all on table public.quotes from anon, public;
revoke all on table public.question_variations from anon, public;
revoke all on table public.games from anon, public;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.quote_packs to authenticated;
grant select, insert, update, delete on table public.quotes to authenticated;
grant select, insert, update, delete on table public.question_variations to authenticated;
grant select, insert, update, delete on table public.games to authenticated;

-- Realtime Authorization checks these policies when a client joins a private channel.
-- Do not ALTER realtime.messages; the hosted project already owns that table and its RLS.
-- Students use the anon key. Teachers use an authenticated session.
-- Anon may read state snapshots and send joins/answers. Anon may not publish snapshots
-- and may not read other students' answers. 003_classroom_teachers.sql then limits the
-- authenticated policies to rows in public.classroom_teachers. Run that file too.

drop policy if exists classroom_anon_read_state on realtime.messages;
create policy classroom_anon_read_state
on realtime.messages
for select
to anon
using (
  (select realtime.topic()) like 'classroom-room:%:state'
  and realtime.messages.extension = 'broadcast'
);

drop policy if exists classroom_anon_send_actions on realtime.messages;
create policy classroom_anon_send_actions
on realtime.messages
for insert
to anon
with check (
  (select realtime.topic()) like 'classroom-room:%:actions'
  and realtime.messages.extension = 'broadcast'
);

drop policy if exists classroom_teacher_read_room on realtime.messages;
create policy classroom_teacher_read_room
on realtime.messages
for select
to authenticated
using (
  (select realtime.topic()) like 'classroom-room:%'
  and realtime.messages.extension = 'broadcast'
);

drop policy if exists classroom_teacher_send_room on realtime.messages;
create policy classroom_teacher_send_room
on realtime.messages
for insert
to authenticated
with check (
  (select realtime.topic()) like 'classroom-room:%'
  and realtime.messages.extension = 'broadcast'
);
