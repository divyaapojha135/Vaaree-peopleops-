import { taskAction } from '@/app/(app)/onboarding/actions';
import { TASK_STATUSES } from '@/lib/schema';

export function TaskForm({ t, back, canEdit }: { t: any; back: string; canEdit: boolean }) {
  if (!canEdit) return <span className="label-muted">{t.remarks || 'View only'}</span>;
  const sys = ['fnf_approval', 'fnf_payment', 'fnf_statement'].includes(t.task_key);
  const emailTask = ['d1_email', 'official_email_prep'].includes(t.task_key);
  return (
    <form action={taskAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} />
      <select name="status" className="!w-auto !py-1 text-xs">{TASK_STATUSES.filter((s) => !(sys && s === 'Completed')).map((s) => <option key={s} value={s} selected={s === t.status}>{s}</option>)}{sys && t.status === 'Completed' && <option>Completed</option>}</select>
      <input name="remarks" defaultValue={t.remarks || ''} placeholder={emailTask ? 'Official email ID (on completion)' : 'Remarks'} className="!w-44 !py-1 text-xs" />
      <button className="btn-ghost btn-sm">Save</button>
    </form>
  );
}
