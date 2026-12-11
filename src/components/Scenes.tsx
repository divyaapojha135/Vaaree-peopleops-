/** Small animated cartoon scenes (pure SVG + CSS). Same frame size as OfficeScene so they can be dropped into any banner. */
const Frame = ({ children, sun = true }: { children: React.ReactNode; sun?: boolean }) => (
  <svg viewBox="0 0 880 124" width="100%" aria-hidden className="office-scene block w-full">
    <rect x="2" y="2" width="876" height="104" rx="16" fill="rgba(255,255,255,.10)" stroke="rgba(255,255,255,.28)" />
    {sun && <g className="sun"><circle cx="842" cy="26" r="11" fill="#ffe3a8" />{Array.from({ length: 8 }).map((_, i) => <line key={i} x1="842" y1="8" x2="842" y2="12" stroke="#ffe3a8" strokeWidth="2.5" strokeLinecap="round" transform={`rotate(${i * 45} 842 26)`} />)}</g>}
    <g className="cloud c1"><ellipse cx="90" cy="26" rx="20" ry="7" fill="#fff" opacity=".8" /><ellipse cx="104" cy="22" rx="12" ry="7" fill="#fff" opacity=".8" /></g>
    <g className="cloud c2"><ellipse cx="560" cy="18" rx="16" ry="5.5" fill="#fff" opacity=".7" /><ellipse cx="571" cy="15" rx="9" ry="5" fill="#fff" opacity=".7" /></g>
    {children}
  </svg>
);

/** A standing cartoon person at (x, floor). */
function Guy({ x, skin, hair, shirt, wave, delay = 0, bag, className = '' }: { x: number; skin: string; hair: string; shirt: string; wave?: boolean; delay?: number; bag?: string; className?: string }) {
  return (
    <g transform={`translate(${x} 0)`}><g className={className}>
      <rect className="leg" style={{ animationDelay: `${delay}s` }} x="-8" y="88" width="7" height="18" rx="3" fill="#4a4a5a" /><rect className="leg legB" style={{ animationDelay: `${delay}s` }} x="1" y="88" width="7" height="18" rx="3" fill="#4a4a5a" />
      <rect x="-12" y="54" width="24" height="38" rx="11" fill={shirt} />
      <g className="head" style={{ animationDelay: `${delay}s` }}><circle cx="0" cy="42" r="11" fill={skin} /><path d="M-11 41 a11 11 0 0 1 22 0 q-6 -6 -11 -4 q-5 -3 -11 4z" fill={hair} /><circle cx="4" cy="43" r="1.5" fill="#2b2622" /><path d="M2 48 q3 2.5 6 0" stroke="#2b2622" strokeWidth="1.4" fill="none" strokeLinecap="round" /></g>
      <line x1="-10" y1="62" x2="-16" y2="80" stroke={shirt} strokeWidth="6" strokeLinecap="round" />
      <g transform="translate(10 62)"><g className={wave ? 'armwave' : ''}><line x1="0" y1="0" x2={wave ? 8 : 6} y2={wave ? -16 : 18} stroke={shirt} strokeWidth="6" strokeLinecap="round" /><circle cx={wave ? 8 : 6} cy={wave ? -19 : 20} r="3.4" fill={skin} /></g></g>
      {bag && <rect x="14" y="76" width="16" height="20" rx="3" fill={bag} />}
    </g></g>
  );
}
const Bubble = ({ x, y, t, d = 0 }: { x: number; y: number; t: string; d?: number }) => (
  <g className="bubble" style={{ animationDelay: `${d}s` }}><rect x={x} y={y} width={t.length > 3 ? 74 : 30} height="22" rx="9" fill="#fff" /><path d={`M${x + 10} ${y + 22} l-4 8 l11 -8z`} fill="#fff" /><text x={x + (t.length > 3 ? 37 : 15)} y={y + 16} fontSize="11" fontWeight="700" fill="#4d0c18" textAnchor="middle">{t}</text></g>
);
const Bunting = ({ x0, x1, y = 8 }: { x0: number; x1: number; y?: number }) => {
  const n = Math.floor((x1 - x0) / 28); const cols = ['#f08a8a', '#ffe3a8', '#8fd0b0', '#9ec5e8', '#d6b0f0'];
  return <g><path d={`M${x0} ${y} Q${(x0 + x1) / 2} ${y + 16} ${x1} ${y}`} stroke="rgba(255,255,255,.6)" fill="none" />{Array.from({ length: n }).map((_, i) => { const px = x0 + 14 + i * 28; const py = y + 4 + 12 * Math.sin((Math.PI * (px - x0)) / (x1 - x0)); return <g key={i} transform={`translate(${px} ${py})`}><path className="flag" style={{ animationDelay: `${i * 0.2}s` }} d="M-7 0 L7 0 L0 14z" fill={cols[i % 5]} /></g>; })}</g>;
};
const Balloon = ({ x, c, d = 0 }: { x: number; c: string; d?: number }) => (
  <g transform={`translate(${x} 70)`}><g className="balloon" style={{ animationDelay: `${d}s` }}><ellipse cx="0" cy="-30" rx="11" ry="14" fill={c} /><path d="M0 -16 l-3 4 h6z" fill={c} /><path d="M0 -12 q-6 14 0 28" stroke="rgba(255,255,255,.7)" fill="none" /></g></g>
);

/** Onboarding: a joiner walks in through the door, HR waves "Welcome!", the checklist ticks itself. */
export function OnboardingScene() {
  return (
    <Frame>
      <Bunting x0={140} x1={560} />
      <g><rect x="44" y="36" width="52" height="70" rx="3" fill="#6e553b" /><rect className="door" x="48" y="40" width="44" height="66" rx="2" fill="#a9825a" /><circle cx="84" cy="74" r="2.2" fill="#ffe3a8" /></g>
      <g className="walker"><Guy x={70} skin="#f2c9a0" hair="#3a2a20" shirt="#7fb6d9" bag="#d98f6a" delay={0} /></g>
      <Guy x={470} skin="#c98f66" hair="#1f1a1a" shirt="#e9a86b" wave />
      <Bubble x={440} y={4} t="Welcome!" d={0.4} />
      <Guy x={590} skin="#f7d6b5" hair="#a8552e" shirt="#b58fd6" wave delay={0.4} />
      <g transform="translate(700 24)"><rect width="130" height="78" rx="8" fill="#fff" opacity=".95" /><rect x="40" y="-6" width="50" height="12" rx="5" fill="#8a6b4a" />
        {['HR details', 'Laptop', 'PeopleHum'].map((l, i) => <g key={l} transform={`translate(12 ${20 + i * 20})`}><rect width="13" height="13" rx="3" fill="none" stroke="#4d0c18" strokeWidth="1.6" /><path className="tickmark" style={{ animationDelay: `${0.8 + i * 1.3}s` }} d="M2.5 7 l3 3 l5.5 -7" stroke="#2f9e5e" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /><text x="20" y="11" fontSize="10.5" fill="#4d0c18" fontWeight="600">{l}</text></g>)}</g>
    </Frame>
  );
}

/** Candidate welcome: balloons, bunting, a gift and two cheerful colleagues waving at "Welcome aboard!". */
export function WelcomeScene() {
  return (
    <Frame>
      <Bunting x0={20} x1={860} y={6} />
      <Balloon x={60} c="#f08a8a" /><Balloon x={100} c="#ffe3a8" d={0.8} /><Balloon x={780} c="#9ec5e8" d={0.4} /><Balloon x={820} c="#b9e0c0" d={1.2} />
      <Guy x={230} skin="#f2c9a0" hair="#3a2a20" shirt="#e9a86b" wave />
      <Guy x={650} skin="#c98f66" hair="#1f1a1a" shirt="#7fb6d9" wave delay={0.5} />
      <text x="440" y="68" fontSize="30" fontWeight="800" textAnchor="middle" fill="#fff" className="wtext">Welcome aboard!</text>
      <text x="440" y="90" fontSize="12" textAnchor="middle" fill="#e3ddc0">We saved you a seat ☕</text>
      <g transform="translate(540 80)"><g className="gift"><rect x="-14" y="0" width="28" height="22" rx="3" fill="#f08a8a" /><rect x="-3" y="0" width="6" height="22" fill="#ffe3a8" /><rect x="-16" y="-6" width="32" height="8" rx="3" fill="#f6a0a0" /><path d="M0 -6 q-10 -12 -14 -4 q4 6 14 4 q10 2 14 -4 q-4 -8 -14 4z" fill="#ffe3a8" /></g></g>
    </Frame>
  );
}

/** Scorecard: bars that breathe, a rising line, popping stars and a trophy. */
export function ScorecardScene() {
  const bars = [[60, '#8fd0b0'], [104, '#9ec5e8'], [148, '#ffe3a8'], [192, '#d6b0f0'], [236, '#f08a8a']] as const;
  return (
    <Frame sun={false}>
      {bars.map(([x, c], i) => <rect key={x} className="barpulse" style={{ animationDelay: `${i * 0.25}s` }} x={x + 40} y={92 - (28 + ((i * 17) % 40) + i * 6)} width="26" height={28 + ((i * 17) % 40) + i * 6} rx="5" fill={c} />)}
      <line x1="90" x2="330" y1="100" y2="100" stroke="rgba(255,255,255,.5)" />
      <polyline className="drawline" points="400,90 470,70 540,78 610,48 680,40 750,22" fill="none" stroke="#ffe3a8" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      {[[400, 90], [540, 78], [680, 40], [750, 22]].map(([cx, cy], i) => <circle key={i} className="dotpop" style={{ animationDelay: `${i * 0.5}s` }} cx={cx} cy={cy} r="4.5" fill="#fff" />)}
      <g transform="translate(790 56)"><g className="trophy"><path d="M-14 -22 h28 v14 a14 14 0 0 1 -28 0z" fill="#ffd36b" /><rect x="-4" y="6" width="8" height="12" fill="#e9b94a" /><rect x="-12" y="18" width="24" height="6" rx="2" fill="#e9b94a" /></g></g>
      {[[372, 30], [760, 50], [820, 34], [330, 60]].map(([x, y], i) => <text key={i} className="starpop" style={{ animationDelay: `${i * 0.6}s` }} x={x} y={y} fontSize="18" textAnchor="middle">⭐</text>)}
      <Guy x={345} skin="#f2c9a0" hair="#3a2a20" shirt="#7fcf9f" wave />
    </Frame>
  );
}

/** Offboarding: a kind goodbye. A colleague leaves with a box, others wave, hearts float. */
export function OffboardingScene() {
  return (
    <Frame>
      <g><rect x="780" y="36" width="52" height="70" rx="3" fill="#6e553b" /><rect x="784" y="40" width="44" height="66" rx="2" fill="#a9825a" /><circle cx="796" cy="74" r="2.2" fill="#ffe3a8" /></g>
      <g className="leaver"><Guy x={90} skin="#e8b78d" hair="#2a1f35" shirt="#f3cf6b" bag="#d98f6a" /></g>
      <Guy x={330} skin="#f7d6b5" hair="#a8552e" shirt="#b58fd6" wave />
      <Guy x={450} skin="#a97452" hair="#14100e" shirt="#7fb6d9" wave delay={0.4} />
      <Bubble x={300} y={4} t="Thank you!" d={0.2} />
      {[[360, 60], [420, 70], [500, 56], [560, 74]].map(([x, y], i) => <text key={i} className="heart" style={{ animationDelay: `${i * 0.7}s` }} x={x} y={y} fontSize="16" textAnchor="middle">💚</text>)}
      <text x="640" y="66" fontSize="22" fontWeight="800" fill="#fff" textAnchor="middle" className="wtext">Wishing you the best!</text>
    </Frame>
  );
}

/** Green rounded strip that holds a scene, for the top of a page. */
export function SceneBanner({ children }: { children: React.ReactNode }) {
  return <div className="mb-4 hidden rounded-2xl bg-gradient-to-r from-[#4d0c18] via-[#6b1020] to-[#6b1020] p-3 shadow-sm md:block">{children}</div>;
}
