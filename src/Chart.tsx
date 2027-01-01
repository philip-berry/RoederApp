import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Weighed } from './progress';

const H = 220;
const PAD = { top: 16, right: 62, bottom: 28, left: 40 };

/** Weight over time. The table under it carries the same numbers. */
export function Chart({ points, label }: { points: Weighed[]; label: (date: string) => string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  if (points.length < 2) {
    return (
      <div ref={box} className="chart empty">
        <p>Your chart starts once there are two weights to compare.</p>
      </div>
    );
  }

  const time = (d: string) => Date.parse(d);
  const t0 = time(points[0].date);
  const span = time(points.at(-1)!.date) - t0;
  const weights = points.map((p) => p.weight);
  const low = Math.min(...weights);
  const high = Math.max(...weights);
  const step = [1, 2, 5, 10, 20, 50, 100, 200].find((s) => (high - low) / s <= 3) ?? 500;
  const y0 = Math.floor(low / step) * step;
  const y1 = Math.max(y0 + step, Math.ceil(high / step) * step);
  const ticks: number[] = [];
  for (let v = y0; v <= y1; v += step) ticks.push(v);

  const x = (d: string) => PAD.left + ((time(d) - t0) / span) * (width - PAD.left - PAD.right);
  const y = (w: number) => PAD.top + ((y1 - w) / (y1 - y0)) * (H - PAD.top - PAD.bottom);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date)},${y(p.weight)}`).join('');
  const last = points.at(-1)!;
  const shown = active === null ? undefined : points[active];

  const onMove = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i;
    });
    setActive(best);
  };
  const onKey = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setActive((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length - 1) + move)));
  };

  return (
    <div
      ref={box}
      className="chart"
      role="group"
      tabIndex={0}
      aria-label="Your weight over time. Use the left and right arrow keys to read values."
      onPointerMove={onMove}
      onPointerDown={onMove}
      onPointerLeave={() => setActive(null)}
      onKeyDown={onKey}
      onFocus={() => setActive((i) => i ?? points.length - 1)}
      onBlur={() => setActive(null)}
    >
      <svg width={width} height={H} aria-hidden="true">
        {ticks.map((v) => (
          <g key={v}>
            <line className="grid" x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} />
            <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end">{v}</text>
          </g>
        ))}
        <text x={PAD.left} y={H - 6}>{label(points[0].date)}</text>
        <text x={width - PAD.right} y={H - 6} textAnchor="end">{label(last.date)}</text>
        {shown && <line className="cross" x1={x(shown.date)} x2={x(shown.date)} y1={PAD.top} y2={H - PAD.bottom} />}
        <path className="line" d={line} />
        <circle className="dot" cx={x(last.date)} cy={y(last.weight)} r={4.5} />
        <text className="end" x={x(last.date) + 10} y={y(last.weight) + 4}>{last.weight.toFixed(1)}</text>
        {shown && <circle className="dot" cx={x(shown.date)} cy={y(shown.weight)} r={5.5} />}
      </svg>
      {shown && (
        <div className="tip" role="status" style={{ left: Math.min(Math.max(x(shown.date), 60), width - 60) }}>
          <strong>{shown.weight.toFixed(1)} lb</strong> {label(shown.date)}
        </div>
      )}
    </div>
  );
}
