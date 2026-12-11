import { q } from './db';

export const DIMS = [
  { k: 'performance', label: 'Performance', w: 0.30, hint: 'Delivers against goals' },
  { k: 'quality', label: 'Quality of work', w: 0.20, hint: 'Accuracy and standards' },
  { k: 'ownership', label: 'Ownership', w: 0.20, hint: 'Takes initiative, follows through' },
  { k: 'teamwork', label: 'Teamwork', w: 0.15, hint: 'Collaboration and communication' },
  { k: 'learning', label: 'Learning & growth', w: 0.10, hint: 'Picks up new skills' },
  { k: 'attendance', label: 'Reliability', w: 0.05, hint: 'Punctuality and dependability' },
] as const;
export type DimKey = typeof DIMS[number]['k'];
export type Review = { id: number; period: string; reviewed_on: string; reviewer: string | null; strengths: string | null; improvements: string | null; recognition: string | null } & Record<DimKey, number>;

export const overall = (r: Record<DimKey, number>) => Math.round(DIMS.reduce((s, d) => s + (Number(r[d.k]) || 0) * d.w, 0) * 100) / 100;

export function verdict(score: number | null) {
  if (score == null) return { label: 'Not enough data yet', tone: 'gray', note: 'Add a review to see how this person is doing.' };
  if (score >= 4.3) return { label: 'Key asset', tone: 'green', note: 'Consistently outstanding. Retain, recognise and grow this person.' };
  if (score >= 3.6) return { label: 'Valued asset', tone: 'green', note: 'Strong contributor who adds clear value to the team.' };
  if (score >= 2.8) return { label: 'Steady contributor', tone: 'blue', note: 'Meets expectations. Room to grow with the right stretch goals.' };
  if (score >= 2.0) return { label: 'Needs support', tone: 'amber', note: 'Below expectations. Agree a clear improvement plan with the manager.' };
  return { label: 'At risk', tone: 'red', note: 'Significant gaps. Needs immediate attention and a structured plan.' };
}

export async function reviewsFor(id: number): Promise<Review[]> {
  return (await q<any>('SELECT id,period,reviewed_on::text AS reviewed_on,reviewer,performance,quality,teamwork,ownership,learning,attendance,strengths,improvements,recognition FROM employee_reviews WHERE employee_id=$1 ORDER BY reviewed_on,id', [id])) as Review[];
}

/** Fictional reviews for demo employees only (deterministic by index). */
const PROFILES: [number, number][] = [[4.6, 0.1], [4.0, 0.3], [3.4, -0.3], [4.4, 0], [3.0, 0.4], [3.8, -0.5], [2.6, -0.2], [4.2, 0.2], [3.2, 0.1], [4.7, 0.1], [2.3, -0.4], [3.6, 0.3], [3.9, 0], [3.1, -0.2], [4.1, 0.4]];
const clamp = (x: number) => Math.max(1, Math.min(5, Math.round(x)));
const NOTES: Record<string, [string, string, string]> = {
  hi: ['Owns outcomes end to end and unblocks others without being asked.', 'Delegate more to create room for growth.', 'Star performer of the quarter'],
  mid: ['Reliable, collaborative and steady on delivery.', 'Take on a stretch project and speak up earlier on risks.', ''],
  lo: ['Willing and well liked in the team.', 'Missed deadlines and quality checks; needs a clear 60-day plan.', ''],
};
export async function addSampleReviews(): Promise<number> {
  const emps = await q<any>("SELECT id,reporting_manager,date_of_joining::text AS doj FROM employees WHERE personal_email LIKE '%@mail.example' AND status IN ('Active','Notice Period') AND NOT EXISTS (SELECT 1 FROM employee_reviews r WHERE r.employee_id=employees.id) ORDER BY id");
  let n = 0;
  for (let i = 0; i < emps.length; i++) {
    const e = emps[i]; const [base, slope] = PROFILES[i % PROFILES.length];
    const tenure = e.doj ? (Date.now() - new Date(e.doj).getTime()) / 86400000 : 0;
    const slots = [[330, 'H2 2025'], [150, 'H1 2026'], [30, 'Q4 2026']].filter(([ago]) => (ago as number) + 20 < tenure) as [number, string][];
    for (let s = 0; s < slots.length; s++) {
      const b = base + slope * (s - (slots.length - 1));
      const v = (off: number) => clamp(b + off);
      const note = base >= 4.2 ? NOTES.hi : base >= 3 ? NOTES.mid : NOTES.lo;
      const last = s === slots.length - 1;
      await q('INSERT INTO employee_reviews(employee_id,period,reviewed_on,reviewer,performance,quality,teamwork,ownership,learning,attendance,strengths,improvements,recognition) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
        [e.id, slots[s][1], new Date(Date.now() - slots[s][0] * 86400000).toISOString().slice(0, 10), e.reporting_manager, v(0), v(i % 2 ? 0 : 1), v(i % 3 ? 0 : 1), v(-(i % 2)), v(slope > 0 ? 1 : 0), clamp(4 + (i % 3 === 0 ? 0 : 1)), last ? note[0] : null, last ? note[1] : null, last && note[2] ? note[2] : null]);
      n++;
    }
  }
  return n;
}
