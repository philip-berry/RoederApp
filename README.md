# Family Weigh-In

A family weight-loss tracker. Everyone sees what percentage of their starting weight each person has lost. Only you see your weight.

React + TypeScript (Vite) in the browser, Supabase for login and data.

## Rules

- **Dashboard:** everyone's first and last name, with percent of starting weight lost or gained, overall and for January and February, and whether each person has weighed in this week. Never pounds, because pounds lost ÷ percent lost gives away the starting weight.
- **Tracking:** a daily check-in with optional weight, time of weigh-in and note, plus private charts of weight and weekly change.
- **Competition:** starts January 1, 2027. Your first weigh-in from that day on is your starting weight; anything earlier doesn't count.
- **Fridays, from January 1, 2027:** a weight is required. If you miss one, your next check-in requires it.
- **Leaving:** anyone can delete their account, which erases their weigh-ins and notes. `src/Privacy.tsx` is the public privacy page; keep it true when you change what the app stores or who can see it.
- **Joining:** anyone can create a login, but each family has its own private code and board. You either start a family or join one with its code, and no family can see another.

The database enforces all of this, not just the screens. See `supabase/migrations`.

**Who can still see weights:** whoever administers the Supabase project can read the tables in its dashboard. Tell every family who that is.

## Set up Supabase

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. Open **SQL Editor**, then paste in and run each file in `supabase/migrations`, once each, in filename order. (Or use the CLI: `npx supabase link`, then `npx supabase db push`.)
3. Start your family from the app's sign-up. Its code is at the bottom of the Dashboard.
4. In the **Authentication** settings:
   - Set the Site URL to the address where the app will live.
   - Connect an SMTP provider (a Gmail app password is enough). Sign-up confirmation and password-reset emails need it: Supabase's built-in email only delivers to members of your Supabase organization. Keep **Confirm email** on.

## Run it

```sh
npm install
cp .env.example .env.local   # fill in the project URL and publishable key
npm run dev
```

The live site is https://familyweighin.com, built from this repo by Vercel. It uses the public Supabase values in `.env.production`. To point it at a different Supabase project, change that file. Never use the secret / service_role key.

## Test

```sh
npm test                 # date and percentage logic
npx supabase start       # local Supabase, needs Docker
npm run test:db          # privacy and Friday rules
```
