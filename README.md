# Prophets or Princesses

A live classroom quote game inspired by Kahoot and Mario Kart.

Students answer questions such as:

- Was this said by a Latter-day Saint prophet or a fictional princess?
- Who actually said it?
- Which quote is authentic?
- What year was it said?
- Which talk, movie, or book was it from?

Students can reserve power-ups, use confidence ratings, and compete in a catch-up-aware game. Teachers enter each quote once, then review generated question variations instead of manually creating every question.

## Product principle

Easy for a teacher to author, fun for students to play, and accurate enough to teach from.

## Planned MVP

1. Teacher creates a quote pack.
2. Teacher enters a quote, speaker, source, year, explanation, and link.
3. The app generates editable question variations.
4. Teacher starts a live game and receives a join code.
5. Students join with temporary nicknames.
6. Students answer questions in realtime.
7. Students can use power-ups and confidence wagers before the answer reveal.
8. The game reveals the source, explanation, score, and learning feedback.

## Planned stack

- Next.js and TypeScript
- Supabase Postgres, Auth, and Realtime
- Vercel deployment
- Vitest for unit tests
- Playwright for end-to-end tests

The stack can change if a technical spike shows a simpler option.

## Current status

Teacher quote packs, a same-browser classroom demo, and a Supabase Realtime room transport are in the app. Phones can join only after the playtest setup below. The teacher laptop remains the authority for scores and the answer key.

See:

- Architecture: docs/architecture.md
- Data model: docs/data-model.md
- UX plan: docs/ux.md
- Roadmap: docs/roadmap.md
- Task index: tasks/INDEX.md

## Supabase setup for the playtest

Students do not create accounts. The teacher signs in. Both the teacher laptop and the student phones must open the same deployed site.

1. Create a Supabase project. In Authentication, add the teacher user (Add user). Leave "Allow new users to sign up" off. The app hides Create an account unless `NEXT_PUBLIC_ALLOW_TEACHER_SIGNUP=true`, and that flag should stay unset for the playtest. After the teacher can sign in, confirm Authentication still has "Allow new users to sign up" turned off. A student who can call the Auth API directly would otherwise become a signed-in user.
2. In Realtime settings, turn off "Allow public access". The app joins private channels only. If public access stays on, a modified client can ignore the policies below.
3. In the SQL editor, paste and run these files in order if they are not already applied: `supabase/migrations/001_initial_schema.sql`, `supabase/migrations/002_playtest_grants.sql`, and `supabase/migrations/003_classroom_teachers.sql`. Do not disable row level security. Do not add the service-role key to the site. Then approve that teacher. Replace the uuid with the id from Authentication, or from `select id, email from auth.users;`:

```sql
insert into public.classroom_teachers (user_id)
values ('00000000-0000-0000-0000-000000000000');
```

There is no client insert policy on `classroom_teachers`. Only this SQL-editor insert, which bypasses row level security, can add a teacher.
4. Confirm the grants. This query should list `select`, `insert`, `update`, and `delete` for `authenticated`, and no rows for `anon`:

```sql
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'quote_packs'
  and grantee in ('anon', 'authenticated')
order by grantee, privilege_type;
```

5. Host the app with `npm run build` and `npm start`, or an equivalent Node host. Set only these environment variables:

```text
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
```

The variable name is `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The older `NEXT_PUBLIC_SUPABASE_ANON_KEY` name is not read. The publishable key is safe to expose in the browser. The service-role key is not.

6. Check a signed-in insert from the approved teacher account, not from the SQL editor (the SQL editor bypasses row level security):
   - Open `/teacher/sign-in` and sign in. The page should not offer Create an account.
   - Open `/teacher/quote-packs/new`, generate questions, mark each one reviewed, and choose Save quote pack.
   - The dashboard should list the pack. If the database rejects it, the message appears next to the button.
   - Open Classroom room, choose that pack, and create the room. The six-digit code on that screen is the only join code.
   - On a phone, open `/classroom/student`, enter that code and a nickname, and wait for the teacher to start the question.

Without those two environment variables, the room falls back to this browser only. Refreshing the teacher laptop restores the same code, roster, scores, and phase. Refreshing a student phone rejoins as the same player.
