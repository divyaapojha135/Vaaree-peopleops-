'use client';
import { useRef } from 'react';

/** Wrapper whose glow follows the mouse (sets --mx / --my for the .spot overlay). */
export function Spotlight({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} className={`aurora spot-host ${className}`}
      onMouseMove={(e) => { const r = ref.current!.getBoundingClientRect(); ref.current!.style.setProperty('--mx', e.clientX - r.left + 'px'); ref.current!.style.setProperty('--my', e.clientY - r.top + 'px'); }}
      onMouseLeave={() => { ref.current?.style.removeProperty('--mx'); ref.current?.style.removeProperty('--my'); }}>
      <span aria-hidden className="blob blob1" /><span aria-hidden className="blob blob2" /><span aria-hidden className="blob blob3" /><span aria-hidden className="spot" />
      {[['8%', '22%', '0s'], ['27%', '70%', '.7s'], ['64%', '16%', '1.3s'], ['82%', '62%', '.3s'], ['92%', '24%', '1.9s'], ['46%', '84%', '1.1s']].map(([l, t, d], i) => <span key={i} aria-hidden className="twinkle" style={{ left: l, top: t, animationDelay: d }}>✦</span>)}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
