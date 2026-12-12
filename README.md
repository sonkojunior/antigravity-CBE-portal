# Kenyan CBC School Portal

Next.js 15 (App Router) · TypeScript · Tailwind · Supabase (Auth + Postgres + Storage). Runs on Vercel + Supabase free tiers.

## 1. Supabase setup
1. Create a project at https://supabase.com (free plan).
2. **SQL Editor** → paste all of `supabase/schema.sql` → Run.
3. **Authentication → Providers → Email**: keep Email enabled, turn **off** "Allow new users to sign up" (accounts are created only by the admin).
4. **Authentication → Users → Add user**: create your admin (email + password, tick *Auto Confirm*). Copy the user's UUID.
5. In the SQL Editor run:
   ```sql
   insert into public.profiles (id, role, full_name, email)
   values ('<UUID-from-step-4>', 'admin', 'School Administrator', 'admin@yourschool.ac.ke');
   ```

## 2. Environment keys (`.env.local`)
Copy `.env.example` to `.env.local`. In Supabase go to **Project Settings → API**:

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | "Project URL" |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | "Project API keys → anon / public" |
| `SUPABASE_SERVICE_ROLE_KEY` | "Project API keys → service_role" (**secret**: server only, never prefix with `NEXT_PUBLIC_`, never commit) |
| `NEXT_PUBLIC_SCHOOL_NAME` | Your school name (shown on report cards) |

## 3. Run locally
```bash
npm install
npm run dev     # http://localhost:3000
```
Sign in as the admin → **Subjects & Weights** (add subjects) → **Teachers** (create accounts) → **Students**.

## 4. Deploy to Vercel
Push to GitHub → import in Vercel → add the same four env vars (Production + Preview) → Deploy.

## How it fits together
- `middleware.ts` – verifies the JWT, re-reads role/status from the DB on every request, enforces `/admin`, `/teacher`, `/student`, redirects disabled accounts to `/suspended`.
- `lib/auth.ts` `requireRole()` – the same check inside every page and server action (defence in depth).
- `lib/grading.ts` – weighted total + CBC level logic (used live in the grid). The DB trigger `compute_assessment()` re-computes authoritatively on every save.
- Disabling a teacher: profile status → `disabled` **and** Supabase Auth ban (blocks login + token refresh). RLS helper functions also require `status = 'active'`, so even a still-valid session can't write.
- Deleting a teacher removes their login only; `assessments.entered_by` becomes NULL and `entered_by_name` is kept, so marks are preserved.
- Student login: admission number is resolved server-side to the auth email (a synthetic `@students.cbcportal.local` address unless a real email was supplied).

## Notes
- Evidence uploads are capped at 4 MB (Vercel free body limit).
- Admins can also use `/teacher` (marks grid) to enter/publish for any class.
- Changing weights/max marks re-grades all stored assessments.
- A blank Project mark in the grid is filled from the learner's portfolio score on save.
