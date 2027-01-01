export function Privacy() {
  return (
    <main className="prose">
      <p className="brand">Family Weigh-In</p>
      <h1>Privacy</h1>
      <p className="lede">Last updated January 1, 2027</p>

      <h2>What your family sees</h2>
      <p>
        Your name, the percentage you’ve lost or gained, and whether you’ve weighed in this week. They never see your
        weight, notes, weigh-in times or email. Other families see nothing about you.
      </p>

      <h2>Who else can see your weight</h2>
      <p>
        The person who runs this site can see everything in its database, including weights and notes. They can’t see
        your password.
      </p>

      <h2>What we keep</h2>
      <ul>
        <li>Your name, email and family</li>
        <li>Your weights, and any weigh-in times and notes you add</li>
        <li>Your password, in scrambled form</li>
      </ul>
      <p>
        We use this only to run Family Weigh-In. We don’t sell it, show ads or use tracking cookies. Your browser
        remembers that you’re signed in until you sign out.
      </p>

      <h2>Companies that help run the site</h2>
      <p>
        Supabase stores the data and handles sign-in, in the United States. Vercel hosts the site. Google delivers our
        emails. They also keep technical records, such as IP addresses.
      </p>

      <h2>Deleting your data</h2>
      <p>
        When you’re signed in, choose “Delete account” at the bottom of any page. Your account, weights and notes are
        removed from the site right away and can’t be recovered. Technical records and any backups can take longer to
        clear.
      </p>

      <h2>Children</h2>
      <p>Family Weigh-In isn’t for children under 13. Please don’t create an account for one.</p>

      <h2>Questions</h2>
      <p>Reply to any email you’ve had from Family Weigh-In.</p>

      <p><a href="#dashboard">Back to Family Weigh-In</a></p>
    </main>
  );
}
