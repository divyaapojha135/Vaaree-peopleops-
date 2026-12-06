import { requireUser } from '@/lib/auth';
import { getIntegration } from '@/lib/core';
import { PageHeader, Flash, Card, Field, Grid, Badge } from '@/components/ui';
import { saveGoogleAction, testGoogleAction, savePeopleHumAction, testPeopleHumAction } from './actions';
import { PH_TARGETS } from '@/lib/peoplehum';
import { q } from '@/lib/db';

export default async function Integrations({ searchParams: sp }: { searchParams: Record<string, string> }) {
  await requireUser(['hr_admin']);
  const g = await getIntegration('google'), ph = await getIntegration('peoplehum');
  const gOk = !!(g.service_account_json || process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const last = (await q("SELECT count(*)::int n FROM email_log WHERE status='Failed'"))[0].n;
  return (
    <>
      <PageHeader title="Integrations" sub="Credentials are encrypted at rest, never shown again after saving, and never logged." />
      <Flash sp={sp} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Google Workspace (Gmail · Drive · Sheets · Forms)" action={<Badge s={gOk ? 'Configured' : 'Not configured'} tone={gOk ? 'green' : 'amber'} />}>
          <form action={saveGoogleAction} className="space-y-3">
            <Field label={`Service account JSON key ${g.service_account_json ? '(saved – paste a new one to replace)' : ''}`} name="service_account_json" type="textarea" rows={4} placeholder={g.service_account_json ? '•••••••• stored encrypted ••••••••' : '{ "type": "service_account", … }'} hint="Enable domain-wide delegation for scopes: gmail.send, drive, spreadsheets." />
            <Grid cols={2}>
              <Field label="Send-as / impersonated mailbox" name="impersonate_user" defaultValue={g.impersonate_user} placeholder="people@vaaree.com" /><Field label="Sender display name" name="sender_name" defaultValue={g.sender_name} />
              <Field label="Drive root folder ID (candidate folders are created inside)" name="drive_root_folder_id" defaultValue={g.drive_root_folder_id} /><Field label="HR Master Google Sheet ID" name="sheet_id" defaultValue={g.sheet_id} />
              <Field label="Sheet tab name" name="sheet_tab" defaultValue={g.sheet_tab || 'HR Master'} /><Field label="Google Form URL (optional)" name="forms_url" defaultValue={g.forms_url} hint="Optional – candidates complete everything in-portal by default." />
            </Grid>
            <button className="btn">Save Google settings</button>
          </form>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-sage-100 pt-3">{[['auth', 'Test authentication'], ['gmail', 'Test Gmail'], ['drive', 'Test Drive'], ['sheets', 'Test Sheets']].map(([w, l]) => <form key={w} action={testGoogleAction}><input type="hidden" name="which" value={w} /><button className="btn-ghost btn-sm">{l}</button></form>)}</div>
          <ul className="label-muted mt-3 list-disc space-y-0.5 pl-4"><li>Drive: a private folder per candidate is created, shared only with HR & Payroll mailboxes (no link sharing).</li><li>Gmail: used only when Settings → Email mode is “Live”. Sandbox never sends.</li><li>Failed deliveries today: {last}</li></ul>
        </Card>
        <Card title="PeopleHum" action={<Badge s={ph.api_key ? 'Configured' : 'Not configured'} tone={ph.api_key ? 'green' : 'amber'} />}>
          <p className="mb-3 rounded-lg bg-ivory-100 p-2 text-xs">Endpoints are <b>not assumed</b>. Enter the base URL and the resignation/employee endpoint path that your PeopleHum account’s API permissions allow, then map its JSON fields. If access is denied, use CSV/Excel import or manual entry in Offboarding.</p>
          <form action={savePeopleHumAction} className="space-y-3">
            <Grid cols={2}>
              <Field label="API base URL (https)" name="base_url" defaultValue={ph.base_url} /><Field label={`API key ${ph.api_key ? '(saved)' : ''}`} name="api_key" type="password" placeholder={ph.api_key ? '••••••••' : ''} />
              <Field label="Auth header name" name="auth_header" defaultValue={ph.auth_header || 'Authorization'} /><Field label="Auth value prefix" name="auth_prefix" defaultValue={ph.auth_prefix ?? 'Bearer '} />
              <Field label="Resignations endpoint path" name="resignations_path" defaultValue={ph.resignations_path} placeholder="from your PeopleHum API docs" /><Field label="Test path (optional)" name="test_path" defaultValue={ph.test_path} />
              <Field label="List key in response (optional)" name="list_key" defaultValue={ph.list_key} />
            </Grid>
            <Field label="Field mapping (JSON: portal field → PeopleHum field)" name="field_map" type="textarea" rows={5} defaultValue={ph.field_map} placeholder={JSON.stringify(Object.fromEntries(PH_TARGETS.slice(0, 4).map((t) => [t, 'yourFieldName'])), null, 1)} hint={`Portal fields: ${PH_TARGETS.join(', ')}`} />
            <div className="flex gap-2"><button className="btn">Save PeopleHum settings</button></div>
          </form>
          <form action={testPeopleHumAction} className="mt-3 border-t border-sage-100 pt-3"><button className="btn-ghost btn-sm">Test connection</button></form>
        </Card>
        <Card title="Excel (PF details & HR master)" action={<Badge s="Built in" tone="green" />}>
          <p className="text-sm text-sage-600">PF exports fill your original <code>PF DETAILS.xlsx</code> template (stored in <code>templates/</code>) with all 27 columns in original order. HR master exports keep the 38 original column names and order, including the duplicate “Kid name / Kid DOB” columns.</p>
        </Card>
        <Card title="Google Forms (optional)" action={<Badge s={g.forms_url ? 'Linked' : 'Not used'} tone={g.forms_url ? 'green' : 'gray'} />}>
          <p className="text-sm text-sage-600">The onboarding form is fully native in the portal and editable under Settings → Onboarding form. If you still want a Google Form, add its URL above; it is shown to candidates as an alternative link.</p>
        </Card>
      </div>
    </>
  );
}
