import { PublicShell, InvalidLink } from '@/components/PublicShell';
import { candidateFromToken, candLink } from '@/lib/onboarding';
import { offerRespond } from '../../public-actions';
import { fmtDate, fmtDT } from '@/lib/util';
import { Flash, Kv, Badge } from '@/components/ui';
import { q, one } from '@/lib/db';
import { signToken } from '@/lib/crypto';

export const dynamic = 'force-dynamic';
export default async function Offer({ params, searchParams }: { params: { token: string }; searchParams: Record<string, string> }) {
  const { c, error } = await candidateFromToken('offer', params.token);
  if (!c) return <InvalidLink msg={error!} />;
  const letter = await one<any>("SELECT file_id FROM candidate_documents WHERE candidate_id=$1 AND doc_type='offer_letter'", [c.id]);
  const open = ['Offer Released', 'Acceptance Pending'].includes(c.status) && new Date(c.offer_deadline) > new Date();
  const dl = letter?.file_id ? `/api/files/${letter.file_id}?t=${signToken({ k: 'offer', id: c.id, v: c.token_version }, 3600)}` : null;
  return (
    <PublicShell title={`Hello ${c.name.split(' ')[0]}, your offer from Vaaree`}>
      <Flash sp={searchParams} />
      <div className="card space-y-4">
        <dl className="grid gap-4 sm:grid-cols-2"><Kv k="Designation" v={c.designation} /><Kv k="Department" v={c.department + (c.sub_department ? ' / ' + c.sub_department : '')} /><Kv k="Reporting manager" v={c.reporting_manager} /><Kv k="Employment type" v={c.employment_type} /><Kv k="Proposed date of joining" v={fmtDate(c.date_of_joining)} /><Kv k="Respond by" v={fmtDT(c.offer_deadline)} /></dl>
        {dl && <a href={dl} target="_blank" className="btn-ghost">📄 View offer letter</a>}
        <div className="flex items-center gap-2 text-sm">Status: <Badge s={c.status} /></div>
      </div>
      {open ? (
        <form action={offerRespond} className="card space-y-3"><input type="hidden" name="token" value={params.token} />
          <h2>Your response</h2>
          <div><label htmlFor="reason">If declining, tell us why (optional)</label><textarea id="reason" name="reason" rows={2} /></div>
          <div className="flex flex-wrap gap-2"><button name="decision" value="accept" className="btn">Accept offer</button><button name="decision" value="decline" className="btn-danger">Decline offer</button></div>
          <p className="label-muted">By accepting you agree to the terms in your offer letter. This link is personal to you.</p>
        </form>
      ) : c.status === 'Offer Accepted' ? <div className="card tone-green">Thank you for accepting! Watch your inbox – you’ll receive a link to complete your pre-joining formalities.</div>
        : c.status === 'Acceptance Overdue' || new Date(c.offer_deadline) <= new Date() ? <div className="card tone-red">The acceptance window has closed. Please contact the People Team to extend your deadline.</div>
        : <div className="card tone-gray">This offer is no longer open for response.</div>}
    </PublicShell>
  );
}
