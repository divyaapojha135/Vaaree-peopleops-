import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { commandCentre } from '@/lib/commandcentre';
import { PageHeader, Card, Flash } from '@/components/ui';
import { q } from '@/lib/db';
import CommandCentre from './CommandCentre';

export const dynamic = 'force-dynamic';

export default async function Dashboard({ searchParams: sp }: { searchParams: Record<string, string> }) {
  const u = await requireUser();
  if (u.role === 'employee') {
    const me = (await q("SELECT e.* FROM users us JOIN employees e ON e.id=us.employee_ref WHERE us.id=$1", [u.id]))[0];
    return (<><PageHeader title={`Hello, ${u.name.split(' ')[0]}`} sub="Your employee space" /><Flash sp={sp} /><Card title="My record">{me ? <p>Employee ID <b>{me.employee_id}</b> · {me.designation}, {me.department}. <Link className="underline" href="/employees">View my master record</Link></p> : <p className="text-sage-500">No record linked yet.</p>}</Card></>);
  }
  const data = await commandCentre(u.role === 'manager' ? { manager: u.name } : undefined);
  return (
    <>
      {sp.denied && <div className="mb-4 rounded-lg tone-red px-3 py-2">You don’t have access to that section.</div>}
      <CommandCentre data={data} viewer={{ name: u.name }} />
    </>
  );
}
