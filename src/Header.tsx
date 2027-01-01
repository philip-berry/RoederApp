export type Tab = 'dashboard' | 'tracking';
type Props = { tab: Tab; due: boolean; onTab: (t: Tab) => void; onSignOut: () => void };

export function Header({ tab, due, onTab, onSignOut }: Props) {
  const current = (t: Tab) => (tab === t ? 'page' : undefined);
  return (
    <header className="top">
      <div className="bar">
        <span className="brand">Family Weigh-In</span>
        <nav aria-label="Main">
          <button aria-current={current('dashboard')} onClick={() => onTab('dashboard')}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 4h14M3 10h9M3 16h5" /></svg>
            Dashboard
          </button>
          <button aria-current={current('tracking')} onClick={() => onTab('tracking')}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 14a7 7 0 0 1 14 0M10 14l3.5-4" /></svg>
            Tracking
            {due && <span className="badge">Due</span>}
          </button>
        </nav>
        <button className="quiet" onClick={onSignOut}>Sign out</button>
      </div>
    </header>
  );
}
