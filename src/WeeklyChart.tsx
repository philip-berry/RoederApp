import { useEffect, useRef, useState } from 'react';
import { describeLb, formatDay, type Week } from './progress';

const H = 200;
const MID = { top: 24, bottom: 48 };

/** Pounds lost (down) or gained (up) from one weekly weigh-in to the next. */
export function WeeklyChart({ weeks }: { weeks: Week[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);

  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const shown = weeks.slice(-8); // as many as stay readable on a phone
  const up = Math.max(0, ...shown.map((w) => -w.lost));
  const down = Math.max(0, ...shown.map((w) => w.lost));
  const scale = (H - MID.top - MID.bottom) / (up + down || 1);
  const zero = MID.top + up * scale;
  const band = width / Math.max(shown.length, 4);
  const bar = Math.min(24, band - 8);
  const day = (d: string) => formatDay(d, { month: 'short', day: 'numeric' });

  return (
    <div ref={box} className={shown.length ? 'chart' : 'chart empty'}>
      {shown.length === 0 ? (
        <p>This chart starts with your second weekly weigh-in.</p>
      ) : (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={shown.map((w) => `Week of ${day(w.friday)}: ${describeLb(w.lost)}`).join('. ')}
        >
          {shown.map((w, i) => {
            const cx = band * (i + 0.5);
            const h = Math.abs(w.lost) * scale;
            const r = Math.min(4, h);
            const dir = w.lost > 0 ? 1 : -1;
            const end = zero + dir * h;
            const text = w.lost.toFixed(1).replace('-', '');
            return (
              <g key={w.friday}>
                <title>{`Week of ${day(w.friday)}: ${describeLb(w.lost)}`}</title>
                <rect x={cx - band / 2} y={0} width={band} height={H} fill="transparent" />
                <path
                  className={w.lost > 0 ? 'lost' : 'gained'}
                  d={`M${cx - bar / 2},${zero}V${end - dir * r}q0,${dir * r} ${r},${dir * r}H${cx + bar / 2 - r}q${r},0 ${r},${-dir * r}V${zero}Z`}
                />
                <text className="end" x={cx} y={dir > 0 ? end + 16 : end - 6} textAnchor="middle">
                  {text === '0.0' ? '0' : `${dir > 0 ? '−' : '+'}${text}`}
                </text>
                <text x={cx} y={H - 6} textAnchor="middle">{day(w.friday)}</text>
              </g>
            );
          })}
          <line className="cross" x1={0} x2={width} y1={zero} y2={zero} />
        </svg>
      )}
    </div>
  );
}
