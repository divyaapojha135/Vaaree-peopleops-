import './_boot';
import { q, one, db } from '../src/lib/db';
import { hashPassword, enc } from '../src/lib/crypto';
import { seedTemplates } from '../src/lib/email';
import { saveAutomation, setSetting } from '../src/lib/core';
import * as ob from '../src/lib/onboarding';
import * as off from '../src/lib/offboarding';
import { tick } from '../src/lib/automation';
import { addDays, ymdOf } from '../src/lib/util';

const FRESH = process.argv.includes('--reset');
const today = new Date();
const d = (n: number) => ymdOf(addDays(today, n));

async function main() {
  await db();
  if (FRESH) for (const t of ['consents','notifications','audit_logs','jobs','email_log','email_templates','tasks','fnf','offboarding','employees','pf_details','form_responses','candidate_documents','files','candidates','form_questions','settings','users','backups'])
    await q(`TRUNCATE ${t} RESTART IDENTITY CASCADE`);
  if ((await one<any>('SELECT count(*)::int n FROM users'))!.n > 0) { console.log('Already seeded (use --reset to rebuild).'); return; }

  const pw = hashPassword(process.env.SEED_DEMO_PASSWORD || 'Vaaree@2026');
  const users: [string, string, string][] = [
    ['priya.nair@vaaree.example', 'Priya Nair', 'hr_admin'], ['rohan.mehta@vaaree.example', 'Rohan Mehta', 'payroll'], ['karthik.s@vaaree.example', 'Karthik Subramanian', 'it'],
    ['meera.iyer@vaaree.example', 'Meera Iyer', 'manager'], ['arjun.kapoor@vaaree.example', 'Arjun Kapoor', 'manager'], ['sana.khan@vaaree.example', 'Sana Khan', 'employee'],
  ];
  for (const [e, n, r] of users) await q('INSERT INTO users(email,name,role,password_hash) VALUES($1,$2,$3,$4)', [e, n, r, pw]);
  await saveAutomation({ hr_email: 'hr@vaaree.example', hr_admin_email: 'priya.nair@vaaree.example', it_email: 'it@vaaree.example', payroll_email: 'payroll@vaaree.example', email_mode: 'sandbox' });
  await seedTemplates();

  // Configurable onboarding form (modelled on Vaaree's Google Form – edit in Settings → Onboarding Form)
  const Q: [string, string, string, string[]?, boolean?, string?][] = [
    ['Personal details', 'Date of Birth (as per Aadhaar)', 'date', undefined, true, 'dob'],
    ['Personal details', 'Gender', 'radio', ['Male', 'Female', 'Other'], true, 'gender'],
    ['Personal details', 'Marital Status', 'select', ['Single', 'Married', 'Divorced', 'Widowed'], true, 'marital_status'],
    ['Personal details', 'Blood Group', 'select', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], false, 'blood_group'],
    ['Personal details', "Father's Name", 'text', undefined, true, 'father_name'],
    ['Personal details', "Mother's Name", 'text', undefined, false, 'mother_name'],
    ['Personal details', 'Spouse Name (if married)', 'text', undefined, false, 'spouse_name'],
    ['Personal details', 'Highest Qualification', 'text', undefined, true, 'qualification'],
    ['Contact', 'LinkedIn Profile URL', 'text', undefined, false, 'linkedin'],
    ['Contact', 'Current Address', 'textarea', undefined, true, 'current_address'],
    ['Contact', 'Current City', 'text', undefined, true, 'current_city'],
    ['Contact', 'Current State', 'text', undefined, true, 'current_state'],
    ['Contact', 'Current Pincode', 'text', undefined, true, 'current_pincode'],
    ['Contact', 'Permanent Address', 'textarea', undefined, true, 'permanent_address'],
    ['Emergency contact', 'Emergency Contact Name', 'text', undefined, true, 'emergency_name'],
    ['Emergency contact', 'Relationship', 'text', undefined, true, 'emergency_relationship'],
    ['Emergency contact', 'Emergency Contact Number', 'tel', undefined, true, 'emergency_phone'],
    ['Preferences', 'T-shirt size (welcome kit)', 'select', ['XS', 'S', 'M', 'L', 'XL', 'XXL'], false, undefined],
    ['Preferences', 'Dietary preference (for office events)', 'radio', ['Vegetarian', 'Non-vegetarian', 'Vegan', 'No preference'], false, undefined],
    ['Preferences', 'Anything we should know to make your first day easier?', 'textarea', undefined, false, undefined],
  ];
  let pos = 1;
  for (const [s, l, t, o, r, m] of Q) await q('INSERT INTO form_questions(section,label,qtype,options,required,maps_to,position) VALUES($1,$2,$3,$4,$5,$6,$7)', [s, l, t, JSON.stringify(o ?? []), !!r, m ?? null, pos++]);

  // HR master – fictional employees
  const emps = [
    ['Rahul Desai', 'Merchandising', 'Meera Iyer', 'Senior Merchandiser'], ['Neha Kulkarni', 'Design', 'Meera Iyer', 'Visual Designer'], ['Sameer Joshi', 'Technology', 'Arjun Kapoor', 'Backend Engineer'],
    ['Tara Menon', 'Marketing', 'Arjun Kapoor', 'Content Strategist'], ['Vikram Bose', 'Operations', 'Arjun Kapoor', 'Operations Associate'], ['Sana Khan', 'People & Culture', 'Meera Iyer', 'HR Generalist'],
    ['Aditi Sharma', 'Finance', 'Arjun Kapoor', 'Accounts Executive'], ['Manav Gill', 'Sales', 'Meera Iyer', 'Account Manager'], ['Pooja Reddy', 'Design', 'Meera Iyer', 'Brand Designer'], ['Imran Qureshi', 'Supply Chain', 'Arjun Kapoor', 'Logistics Lead'],
  ];
  const cities = [['Bengaluru', 'Karnataka', '560038'], ['Mumbai', 'Maharashtra', '400053'], ['Pune', 'Maharashtra', '411045'], ['Hyderabad', 'Telangana', '500081']];
  let n = 1;
  for (const [name, dept, mgr, des] of emps) {
    const code = 'VAR' + String(n).padStart(4, '0');
    const c = cities[n % cities.length];
    const first = name.split(' ')[0].toLowerCase();
    await q(`INSERT INTO employees(emp_type,employee_id,employee_name,designation,date_of_joining,official_email,personal_email,phone,linkedin,department,sub_department,reporting_manager,manager_email,date_of_birth,gender,aadhar_no,pan_number,
      emergency_contact_name,relationship,emergency_contact_number,marital_status,spouse_name,father_name,father_dob,mother_name,permanent_address,current_address,current_pincode,current_city,current_state,peoplehum,blood_group,status,day1_submitted_at)
      VALUES('Full-time',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'Demo Contact','Parent',$17,$18,$19,'Demo Father',$20,'Demo Mother','12, Demo Street, Sample Nagar','14, Demo Residency',$21,$22,$23,$24,$25,'Active',now())`,
      [code, name, des, d(-120 - n * 40), `${first}@vaaree.example`, `${first}.demo${n}@mail.example`, `98${String(10000000 + n * 1111111).slice(0, 8)}`, `https://linkedin.example/in/${first}`, dept, dept === 'Design' ? 'Brand' : null, mgr,
        mgr === 'Meera Iyer' ? 'meera.iyer@vaaree.example' : 'arjun.kapoor@vaaree.example', `199${n % 10}-0${(n % 9) + 1}-1${n % 9}`, n % 2 ? 'Male' : 'Female', enc(String(400000000000 + n * 7777)), enc(`ABCDE${1000 + n}F`),
        `97${String(20000000 + n * 1234567).slice(0, 8)}`, n % 3 ? 'Single' : 'Married', n % 3 ? null : 'Demo Spouse', `196${n % 10}-04-12`, c[2], c[0], c[1], `PH${1000 + n}`, ['A+', 'B+', 'O+', 'AB+'][n % 4]]);
    n++;
  }
  await saveAutomation({ employee_id_next: n });
  await q("UPDATE users SET employee_ref=(SELECT id FROM employees WHERE employee_name='Sana Khan') WHERE email='sana.khan@vaaree.example'");

  // ---- Candidates in different stages ----
  const base = { sub_department: '', employment_type: 'Full-time', phone: '9800000001', laptop_req: 'MacBook Pro 14", 32GB', additional_assets: 'Monitor, keyboard' };
  const mk = async (name: string, des: string, dept: string, mgr: string, doj: number, relH: number) => {
    const rel = new Date(Date.now() - relH * 3600_000);
    const id = await ob.createCandidate({ ...base, name, personal_email: name.split(' ')[0].toLowerCase() + '.demo@mail.example', designation: des, department: dept, reporting_manager: mgr, date_of_joining: d(doj),
      offer_released_at: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' }).format(rel).replace(' ', 'T') }, null, 'seed');
    return id;
  };
  const accept = async (id: number, hoursAgo: number) => {
    await q('UPDATE candidates SET offer_deadline = now() + interval \'1 hour\' WHERE id=$1', [id]);
    await ob.acceptOffer(id);
    await q("UPDATE candidates SET accepted_at = now() - ($2 || ' hours')::interval WHERE id=$1", [id, String(hoursAgo)]);
    await ob.scheduleCandidate(id);
  };
  const a1 = await mk('Anaya Rao', 'Senior Visual Designer', 'Design', 'Meera Iyer', 10, 120); await accept(a1, 72);
  const a2 = await mk('Dev Malhotra', 'Backend Engineer', 'Technology', 'Arjun Kapoor', 25, 30);   // overdue
  const a3 = await mk('Ishita Verma', 'Merchandiser', 'Merchandising', 'Meera Iyer', 30, 2);      // pending
  const a4 = await mk('Kabir Shah', 'Account Executive', 'Finance', 'Arjun Kapoor', 20, 40); await ob.declineOffer(a4, 'Accepted another opportunity');
  const a5 = await mk('Lavanya Pillai', 'Content Writer', 'Marketing', 'Arjun Kapoor', 4, 200); await accept(a5, 150);   // short runway: IT prep due
  const a6 = await mk('Rohit Sethi', 'Operations Executive', 'Operations', 'Arjun Kapoor', 0, 300); await accept(a6, 250);   // joins today -> Day 1
  await ob.setFirstTime(a5, true, 'seed');
  // Pre-fill a candidate's forms & a document to demo auto-population
  await ob.savePfForm(a1, { email: 'anaya.demo@mail.example', name: 'Anaya Rao', doj: d(10), prev_employment: 'Yes', uan: '100200300400', prev_pf_no: 'KN/BLR/0012345/000/0001234', dob: '1995-06-14', gender: 'Female', marital_status: 'Single', father_name: 'Demo Father', mobile: '9800000001', qualification: 'B.Des', first_pf_doj: '2018-07-02', intl_worker: 'No', personal_email: 'anaya.demo@mail.example', bank_acct: '123456789012', bank_name: 'Anaya Rao', ifsc: 'HDFC0001234', pan: 'ABCDE1234F', pan_name: 'ANAYA RAO', aadhaar: '123412341234', aadhaar_name: 'Anaya Rao', declaration: 'on' }, true, 'seed');
  await q("UPDATE candidates SET first_time_status=first_time_status WHERE id=$1", [a1]);
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');
  const file = new File([pdf], 'pan-front.pdf', { type: 'application/pdf' });
  await ob.uploadDocument(a1, 'pan_front', file, 'seed');
  await ob.uploadDocument(a1, 'cancelled_cheque', new File([pdf], 'cheque.pdf'), 'seed');
  await ob.reviewDocument(a1, 'cancelled_cheque', 'Rejected', 'Image is cropped – the MICR line is not visible', 'seed');
  await ob.setFirstTime(a5, true, 'seed');

  // ---- Offboarding at every stage ----
  const hr: any = { id: 1, email: 'priya.nair@vaaree.example', name: 'Priya Nair', role: 'hr_admin' };
  const pay: any = { id: 2, email: 'rohan.mehta@vaaree.example', name: 'Rohan Mehta', role: 'payroll' };
  const pick = async (name: string) => (await one<any>('SELECT * FROM employees WHERE employee_name=$1', [name]))!;
  const mkOff = async (name: string, resAgo: number, source = 'Manual') => {
    const e = await pick(name);
    return (await off.createOffboarding({ emp_code: e.employee_id, employee_name: name, resignation_date: d(-resAgo), reason: 'Career growth', notice_period_days: 60 }, source, 'seed')).id;
  };
  const o1 = await mkOff('Rahul Desai', 2);                                  // manager approval pending
  const o2 = await mkOff('Neha Kulkarni', 20, 'CSV import');
  await off.managerAction(hr, o2, { action: 'revise', lwd: d(20), remarks: 'Release early – project handed over', kt: 'Brand guidelines, Figma ownership', handover_to: 'Pooja Reddy' }); // HR acceptance pending
  const o3 = await mkOff('Sameer Joshi', 30);
  await off.managerAction(hr, o3, { action: 'confirm', remarks: 'OK', kt: 'API docs', handover_to: 'Dev Malhotra' });
  await off.updateLwd(hr, o3, d(5)); await off.hrApprove(hr, o3, { recovery_amount: 0, remarks: 'Approved' });   // pre-exit
  const o4 = await mkOff('Tara Menon', 62);
  await off.managerAction(hr, o4, { action: 'confirm', remarks: 'OK', kt: 'Editorial calendar', handover_to: 'Pooja Reddy' });
  await off.updateLwd(hr, o4, d(0)); await off.hrApprove(hr, o4, { recovery_amount: 0, remarks: 'Approved' });
  await off.runLwd(o4);
  await q("UPDATE tasks SET status='Completed',completed_by='seed',completed_at=now() WHERE ref_type='offboarding' AND ref_id=$1 AND stage='clearance' AND team='Manager'", [o4]);
  const o5 = await mkOff('Vikram Bose', 100);
  await off.managerAction(hr, o5, { action: 'confirm', remarks: 'OK', kt: 'SOPs', handover_to: 'Imran Qureshi' });
  await off.updateLwd(hr, o5, d(-35)); await off.hrApprove(hr, o5, { recovery_amount: 15000, remarks: 'Shortfall recovery applies' });
  await off.runLwd(o5);
  await q("UPDATE tasks SET status='Completed',completed_by='seed',completed_at=now() WHERE ref_type='offboarding' AND ref_id=$1 AND stage IN ('clearance','pre_exit')", [o5]);
  await off.checkClearance(o5);
  await q("UPDATE tasks SET status='Completed',completed_by='seed',completed_at=now() WHERE ref_type='offboarding' AND ref_id=$1 AND stage='deactivation'", [o5]);
  await off.afterOffboardingTask(o5);
  await off.saveFnf(pay, o5, { pending_salary: 52000, leave_encashment: 18000, pending_reimbursements: 3200, notice_recovery: 15000, asset_recovery: 0, other_deductions: 0, salary_release_date: d(-3) });

  await tick();
  await setSetting('seeded_at', new Date().toISOString());
  console.log('Seed complete. Demo logins (password: ' + (process.env.SEED_DEMO_PASSWORD || 'Vaaree@2026') + '):');
  for (const [e, , r] of users) console.log('  ' + r.padEnd(9), e);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
