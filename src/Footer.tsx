/** Shown on every page. `signedIn` adds account deletion. */
export function Footer({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <footer>
      <a href="#privacy">Privacy</a>
      {signedIn && <a href="#delete-account">Delete account</a>}
    </footer>
  );
}
