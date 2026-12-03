-- Only rows in public.classroom_teachers may publish or read classroom Realtime traffic.
-- A signed-in student account is not enough. The owner inserts the teacher id from the SQL editor.
-- Clients cannot insert into this table. Re-running this file is safe.

create table if not exists public.classroom_teachers (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.classroom_teachers enable row level security;

revoke all on table public.classroom_teachers from anon, public;
grant select on table public.classroom_teachers to authenticated;

drop policy if exists classroom_teachers_self_read on public.classroom_teachers;
create policy classroom_teachers_self_read
on public.classroom_teachers
for select
to authenticated
using (user_id = (select auth.uid()));

drop policy if exists classroom_teacher_read_room on realtime.messages;
create policy classroom_teacher_read_room
on realtime.messages
for select
to authenticated
using (
  (select realtime.topic()) like 'classroom-room:%'
  and realtime.messages.extension = 'broadcast'
  and exists (
    select 1 from public.classroom_teachers
    where user_id = (select auth.uid())
  )
);

drop policy if exists classroom_teacher_send_room on realtime.messages;
create policy classroom_teacher_send_room
on realtime.messages
for insert
to authenticated
with check (
  (select realtime.topic()) like 'classroom-room:%'
  and realtime.messages.extension = 'broadcast'
  and exists (
    select 1 from public.classroom_teachers
    where user_id = (select auth.uid())
  )
);
