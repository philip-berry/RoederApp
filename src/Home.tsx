import { describePct } from './progress';

const EXAMPLE = [
  { name: 'Grandpa Joe', pct: 4.2 },
  { name: 'Aunt Rosa', pct: 3.1 },
  { name: 'You', pct: 2.6 },
];

export function Pitch() {
  return (
    <section className="pitch">
      <p className="brand">Family Weigh-In</p>
      <h1>Lose weight together. Keep the number private.</h1>
      <p>
        A friendly weigh-in for your whole family. Everyone sees what percentage each person has lost,
        never what anyone weighs.
      </p>
    </section>
  );
}

export function Steps() {
  return (
    <section className="steps">
      <figure>
        <figcaption>What your family sees (example)</figcaption>
        <ul>
          {EXAMPLE.map((e) => (
            <li key={e.name}>
              <span>{e.name}</span>
              <strong className="lost-text">{describePct(e.pct)}</strong>
              <div className="ruler" aria-hidden="true"><div style={{ left: 0, width: `${e.pct * 20}%` }} /></div>
            </li>
          ))}
        </ul>
      </figure>
      <ol>
        <li><strong>Start your family.</strong> You get a private code to share.</li>
        <li><strong>Invite everyone.</strong> Only people with your code can join or see your family.</li>
        <li><strong>Weigh in every Friday.</strong> Check in on other days too, if you like.</li>
      </ol>
    </section>
  );
}
