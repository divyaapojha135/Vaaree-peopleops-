/** Tiny animated cartoon office: three colleagues typing, steaming coffee, a swaying plant, drifting clouds and a paper plane. Pure SVG + CSS. */
const PEOPLE = [
  { x: 74, skin: '#f2c9a0', hair: '#3a2a20', shirt: '#e9a86b', bubble: '✓' },
  { x: 196, skin: '#c98f66', hair: '#1f1a1a', shirt: '#7fb6d9', bubble: '' },
  { x: 318, skin: '#f7d6b5', hair: '#a8552e', shirt: '#b58fd6', bubble: '💡' },
  { x: 440, skin: '#e8b78d', hair: '#2a1f35', shirt: '#7fcf9f', bubble: '' },
  { x: 562, skin: '#a97452', hair: '#14100e', shirt: '#f08a8a', bubble: '🎉' },
  { x: 684, skin: '#f4d2b3', hair: '#6b4a2b', shirt: '#f3cf6b', bubble: '' },
];
export function OfficeScene() {
  return (
    <svg viewBox="0 0 880 124" width="100%" aria-hidden className="office-scene block w-full">
      <rect x="2" y="2" width="876" height="104" rx="16" fill="rgba(255,255,255,.10)" stroke="rgba(255,255,255,.28)" />
      <g className="sun"><circle cx="842" cy="26" r="11" fill="#ffe3a8" />{Array.from({ length: 8 }).map((_, i) => <line key={i} x1="842" y1="8" x2="842" y2="12" stroke="#ffe3a8" strokeWidth="2.5" strokeLinecap="round" transform={`rotate(${i * 45} 842 26)`} />)}</g>
      <g className="cloud c1"><ellipse cx="60" cy="24" rx="20" ry="7" fill="#fff" opacity=".85" /><ellipse cx="74" cy="20" rx="12" ry="7" fill="#fff" opacity=".85" /></g>
      <g className="cloud c3"><ellipse cx="520" cy="22" rx="18" ry="6" fill="#fff" opacity=".75" /><ellipse cx="532" cy="18" rx="10" ry="6" fill="#fff" opacity=".75" /></g>
      <g className="cloud c2"><ellipse cx="250" cy="16" rx="16" ry="5.5" fill="#fff" opacity=".7" /><ellipse cx="261" cy="13" rx="9" ry="5" fill="#fff" opacity=".7" /></g>
      <g className="plane"><path d="M0 0 L22 -6 L8 4 L6 12 L3 5 Z" fill="#fff" opacity=".95" /><path d="M22 -6 L6 2" stroke="#cfd6c8" strokeWidth="1" /></g>

      {PEOPLE.map((p, i) => (
        <g key={i} transform={`translate(${p.x} 0)`}>
          <rect x="-44" y="90" width="108" height="6" rx="3" fill="#8a6b4a" /><rect x="-38" y="96" width="5" height="22" fill="#6e553b" /><rect x="52" y="96" width="5" height="22" fill="#6e553b" />
          <rect x="-34" y="58" width="26" height="34" rx="11" fill={p.shirt} />
          <g className="head" style={{ animationDelay: `${i * 0.5}s` }}>
            <circle cx="-21" cy="46" r="11" fill={p.skin} /><path d="M-32 45 a11 11 0 0 1 22 0 q-6 -6 -11 -4 q-5 -3 -11 4z" fill={p.hair} />
            <circle cx="-17" cy="47" r="1.5" fill="#2b2622" /><path d="M-19 52 q3 2.5 6 0" stroke="#2b2622" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          </g>
          <rect x="-2" y="82" width="38" height="8" rx="3" fill="#d7ddd0" />
          <rect x="2" y="60" width="30" height="23" rx="3.5" fill="#2b3a28" stroke="#d7ddd0" strokeWidth="2" />
          {[0, 1, 2].map((l) => <rect key={l} className="code" style={{ animationDelay: `${i * 0.3 + l * 0.35}s` }} x="7" y={65 + l * 5.5} width={12 + ((l + i) % 3) * 4} height="2.4" rx="1.2" fill="#9be0b0" />)}
          <line className={i % 2 ? 'arm armB' : 'arm armA'} x1="-14" y1="70" x2="2" y2="84" stroke={p.shirt} strokeWidth="6" strokeLinecap="round" />
          <circle className={i % 2 ? 'arm armA' : 'arm armB'} cx="3" cy="84" r="3" fill={p.skin} />
          {p.bubble && <g className="bubble" style={{ animationDelay: `${i * 1.1}s` }}><rect x="-8" y="14" width="30" height="20" rx="8" fill="#fff" /><path d="M0 34 l-4 7 l10 -7z" fill="#fff" /><text x="7" y="29" fontSize="12" textAnchor="middle">{p.bubble}</text></g>}
          {(i === 1 || i === 4) && <g transform="translate(46 0)"><rect x="-6" y="78" width="11" height="12" rx="3" fill="#fff" /><path d="M5 81 q5 1 0 6" stroke="#fff" strokeWidth="1.6" fill="none" /><path className="steam" d="M-3 74 q3 -4 0 -8 q-3 -4 0 -8" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" /><path className="steam s2" d="M1 74 q3 -4 0 -8 q-3 -4 0 -8" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" /></g>}
        </g>
      ))}
      <g transform="translate(852 106)"><g className="plant"><rect x="-7" y="-14" width="14" height="14" rx="3" fill="#d98f6a" /><path d="M0 -14 q-12 -10 -8 -24 q10 4 8 24z" fill="#6bb07a" /><path d="M0 -14 q12 -12 8 -26 q-10 6 -8 26z" fill="#8fd0a0" /></g></g>
    </svg>
  );
}
