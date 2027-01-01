# Roeder Weigh-In

A family weight-loss tracker. Everyone sees what percentage of their starting weight each person has lost. Only you see your weight.

React + TypeScript (Vite) in the browser, Supabase for login and data.

## Rules

- **Family page:** percent of starting weight lost, in total and this month, and whether each person has weighed in this week. Never pounds, because pounds lost ÷ percent lost gives away the starting weight.
- **My check-in:** a daily check-in where weight is optional.
- **Fridays, from January 1, 2027:** a weight is required. If you miss one, your next check-in requires it.
- **Joining:** anyone can create a login, but nobody sees the family or joins it without the family code.

The database enforces all of this, not just the screens. See `supabase/migrations`.

**Who can still see weights:** whoever administers the Supabase project can read the tables in its dashboard. Tell the family who that is.

## Set up Supabase

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. Open **SQL Editor**, paste in `supabase/migrations/20270101000000_weigh_in.sql`, and run it once. (Or use the CLI: `npx supabase link`, then `npx supabase db push`.)
3. In the SQL Editor, get your family code: `select join_code from family_settings;`
   To choose your own, in capitals: `update family_settings set join_code = 'SOMETHING-HARD-TO-GUESS';`
4. In the **Authentication** settings:
   - Set the Site URL to the address where the app will live.
   - Supabase's built-in email only delivers to members of your Supabase organization. Either turn off **Confirm email** (the family code still keeps strangers out), or connect your own SMTP provider. "Forgot password?" emails need SMTP either way.

## Run it

```sh
npm install
cp .env.example .env.local   # fill in the project URL and publishable key
npm run dev
```

To host it, deploy to any static host (Vercel, Netlify): build command `npm run build`, output folder `dist`, with the same two environment variables. Never use the secret / service_role key.

## Test

```sh
npm test                 # date and percentage logic
npx supabase start       # local Supabase, needs Docker
npm run test:db          # privacy and Friday rules
```
