import pfHeaders from '../../templates/pf_headers.json';

export const ROLES = ['hr_admin', 'payroll', 'it', 'manager', 'employee'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<string, string> = {
  hr_admin: 'HR Admin', payroll: 'Payroll Team', it: 'IT Team', manager: 'Reporting Manager', employee: 'Employee', candidate: 'Candidate',
};

// ---- Navigation & access (RBAC) ----
export const NAV: { href: string; label: string; icon: string; roles: Role[] }[] = [
  { href: '/dashboard', label: 'Dashboard', icon: '▦', roles: ['hr_admin', 'payroll', 'it', 'manager', 'employee'] },
  { href: '/onboarding', label: 'Onboarding', icon: '↳', roles: ['hr_admin', 'payroll', 'it', 'manager'] },
  { href: '/offboarding', label: 'Offboarding', icon: '↱', roles: ['hr_admin', 'payroll', 'it', 'manager'] },
  { href: '/employees', label: 'Employee Master Records', icon: '☰', roles: ['hr_admin', 'payroll', 'employee'] },
  { href: '/documents', label: 'Document Repository', icon: '❏', roles: ['hr_admin', 'payroll'] },
  { href: '/tasks', label: 'Task Management', icon: '✓', roles: ['hr_admin', 'payroll', 'it', 'manager'] },
  { href: '/templates', label: 'Email Templates', icon: '✉', roles: ['hr_admin'] },
  { href: '/reports', label: 'Reports & Analytics', icon: '◔', roles: ['hr_admin', 'payroll'] },
  { href: '/integrations', label: 'Integrations', icon: '⇄', roles: ['hr_admin'] },
  { href: '/settings', label: 'Settings', icon: '⚙', roles: ['hr_admin'] },
];
export const teamOfRole = (r: string) => ({ hr_admin: 'HR', payroll: 'Payroll', it: 'IT', manager: 'Manager', employee: '' } as any)[r] ?? '';

// ---- Documents ----
export const DOC_TYPES = [
  { key: 'pan_front', label: 'PAN Card – Front' },
  { key: 'pan_back', label: 'PAN Card – Back' },
  { key: 'aadhaar_front', label: 'Aadhaar Card – Front' },
  { key: 'aadhaar_back', label: 'Aadhaar Card – Back' },
  { key: 'cancelled_cheque', label: 'Cancelled Cheque' },
  { key: 'pf_service_history', label: 'PF Service History', pf: true },
  { key: 'pf_passbook', label: 'PF Passbook', pf: true },
];
export const docLabel = (k: string) => DOC_TYPES.find((d) => d.key === k)?.label ?? k;

// ---- PF details form: all 27 original columns, original sequence & original header text ----
const PF_KEYS: { key: string; type: string; sensitive?: boolean; profile?: string; opts?: string[]; req?: boolean }[] = [
  { key: 'email', type: 'email', profile: 'personal_email', req: true },
  { key: 'name', type: 'text', profile: 'name', req: true },
  { key: 'doj', type: 'date', profile: 'doj', req: true },
  { key: 'prev_employment', type: 'select', opts: ['Yes', 'No'], req: true },
  { key: 'uan', type: 'text' },
  { key: 'prev_pf_no', type: 'text' },
  { key: 'dob', type: 'date', profile: 'dob', req: true },
  { key: 'gender', type: 'select', opts: ['Male', 'Female', 'Other'], profile: 'gender', req: true },
  { key: 'marital_status', type: 'select', opts: ['Single', 'Married', 'Divorced', 'Widowed'], profile: 'marital_status', req: true },
  { key: 'father_name', type: 'text', profile: 'father_name', req: true },
  { key: 'spouse_name', type: 'text', profile: 'spouse_name' },
  { key: 'mobile', type: 'tel', profile: 'mobile', req: true },
  { key: 'qualification', type: 'text', profile: 'qualification', req: true },
  { key: 'first_pf_doj', type: 'date' },
  { key: 'intl_worker', type: 'select', opts: ['Yes', 'No'], req: true },
  { key: 'personal_email', type: 'email', profile: 'personal_email', req: true },
  { key: 'bank_acct', type: 'text', sensitive: true, req: true },
  { key: 'bank_name', type: 'text', req: true },
  { key: 'ifsc', type: 'text', req: true },
  { key: 'pan', type: 'text', sensitive: true, profile: 'pan', req: true },
  { key: 'pan_name', type: 'text', req: true },
  { key: 'aadhaar', type: 'text', sensitive: true, profile: 'aadhaar', req: true },
  { key: 'aadhaar_name', type: 'text', req: true },
  { key: 'passport_no', type: 'text', sensitive: true },
  { key: 'passport_name', type: 'text' },
  { key: 'passport_expiry', type: 'date' },
  { key: 'declaration', type: 'declaration', req: true },
];
export const PF_FIELDS = PF_KEYS.map((f, i) => ({ ...f, label: (pfHeaders as string[])[i].replace(/\s*\n\s*/g, ' ').trim(), header: (pfHeaders as string[])[i] }));

// ---- HR Master: EXACT export headers & order (duplicates + original typos preserved) ----
export const HR_MASTER_COLUMNS: { header: string; field: string; type?: 'date' | 'sens' | 'age' | 'serial' }[] = [
  { header: 'Sl.o', field: 'sl_no', type: 'serial' },
  { header: 'Emp Type', field: 'emp_type' },
  { header: 'Employee ID', field: 'employee_id' },
  { header: 'Employee Name', field: 'employee_name' },
  { header: 'Date Of Joining', field: 'date_of_joining', type: 'date' },
  { header: 'Official Email Address', field: 'official_email' },
  { header: 'Personal Email Address', field: 'personal_email' },
  { header: 'Phone No.', field: 'phone' },
  { header: 'LinkedIn Profile', field: 'linkedin' },
  { header: 'Department', field: 'department' },
  { header: 'Sub Department', field: 'sub_department' },
  { header: 'Reporting Manager', field: 'reporting_manager' },
  { header: 'Date Of Birth', field: 'date_of_birth', type: 'date' },
  { header: 'Gender', field: 'gender' },
  { header: 'Age', field: 'age', type: 'age' },
  { header: 'Aadhar No.', field: 'aadhar_no', type: 'sens' },
  { header: 'Pan Number', field: 'pan_number', type: 'sens' },
  { header: 'Emergency Contact Name', field: 'emergency_contact_name' },
  { header: 'Relationship', field: 'relationship' },
  { header: 'Emergency Contact Number', field: 'emergency_contact_number' },
  { header: 'Martial Status', field: 'marital_status' },
  { header: 'Spouse Name', field: 'spouse_name' },
  { header: "Spouse's Date of Birth", field: 'spouse_dob', type: 'date' },
  { header: "Father's Name", field: 'father_name' },
  { header: "Father's Date Of Birth", field: 'father_dob', type: 'date' },
  { header: "Mother's Name", field: 'mother_name' },
  { header: "Mother's Date Of Birth", field: 'mother_dob', type: 'date' },
  { header: 'Permanent Address', field: 'permanent_address' },
  { header: 'Current Address', field: 'current_address' },
  { header: 'Current Pincode', field: 'current_pincode' },
  { header: 'Current City', field: 'current_city' },
  { header: 'Current State', field: 'current_state' },
  { header: 'PeopleHum', field: 'peoplehum' },
  { header: 'Blood group', field: 'blood_group' },
  { header: 'Kid name', field: 'kid1_name' },
  { header: 'Kid DOB', field: 'kid1_dob', type: 'date' },
  { header: 'Kid name', field: 'kid2_name' },
  { header: 'Kid DOB', field: 'kid2_dob', type: 'date' },
];

// Day-1 form fields shown to the employee (a subset of the master columns they supply). `profile` = auto-populate key.
export const DAY1_FIELDS: { field: string; label: string; type: string; profile?: string; opts?: string[]; req?: boolean; sens?: boolean; locked?: boolean }[] = [
  { field: 'employee_name', label: 'Employee Name', type: 'text', profile: 'name', req: true },
  { field: 'personal_email', label: 'Personal Email Address', type: 'email', profile: 'personal_email', req: true },
  { field: 'phone', label: 'Phone No.', type: 'tel', profile: 'mobile', req: true },
  { field: 'linkedin', label: 'LinkedIn Profile', type: 'text', profile: 'linkedin' },
  { field: 'date_of_birth', label: 'Date Of Birth', type: 'date', profile: 'dob', req: true },
  { field: 'gender', label: 'Gender', type: 'select', opts: ['Male', 'Female', 'Other'], profile: 'gender', req: true },
  { field: 'aadhar_no', label: 'Aadhar No.', type: 'text', profile: 'aadhaar', req: true, sens: true },
  { field: 'pan_number', label: 'Pan Number', type: 'text', profile: 'pan', req: true, sens: true },
  { field: 'emergency_contact_name', label: 'Emergency Contact Name', type: 'text', profile: 'emergency_name', req: true },
  { field: 'relationship', label: 'Relationship', type: 'text', profile: 'emergency_relationship', req: true },
  { field: 'emergency_contact_number', label: 'Emergency Contact Number', type: 'tel', profile: 'emergency_phone', req: true },
  { field: 'marital_status', label: 'Marital Status', type: 'select', opts: ['Single', 'Married', 'Divorced', 'Widowed'], profile: 'marital_status', req: true },
  { field: 'spouse_name', label: 'Spouse Name', type: 'text', profile: 'spouse_name' },
  { field: 'spouse_dob', label: "Spouse's Date of Birth", type: 'date' },
  { field: 'father_name', label: "Father's Name", type: 'text', profile: 'father_name', req: true },
  { field: 'father_dob', label: "Father's Date Of Birth", type: 'date' },
  { field: 'mother_name', label: "Mother's Name", type: 'text', profile: 'mother_name' },
  { field: 'mother_dob', label: "Mother's Date Of Birth", type: 'date' },
  { field: 'permanent_address', label: 'Permanent Address', type: 'textarea', profile: 'permanent_address', req: true },
  { field: 'current_address', label: 'Current Address', type: 'textarea', profile: 'current_address', req: true },
  { field: 'current_pincode', label: 'Current Pincode', type: 'text', profile: 'current_pincode', req: true },
  { field: 'current_city', label: 'Current City', type: 'text', profile: 'current_city', req: true },
  { field: 'current_state', label: 'Current State', type: 'text', profile: 'current_state', req: true },
  { field: 'blood_group', label: 'Blood group', type: 'select', opts: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], profile: 'blood_group' },
  { field: 'kid1_name', label: 'Kid name (1)', type: 'text' },
  { field: 'kid1_dob', label: 'Kid DOB (1)', type: 'date' },
  { field: 'kid2_name', label: 'Kid name (2)', type: 'text' },
  { field: 'kid2_dob', label: 'Kid DOB (2)', type: 'date' },
];

// ---- Checklists ----
export const IT_TASKS = [
  ['laptop_allocation', 'Laptop allocation'], ['laptop_config', 'Laptop configuration'], ['official_email_prep', 'Official email ID preparation'],
  ['software_install', 'Required software installation'], ['access_card_prep', 'Access card preparation'], ['other_assets_prep', 'Other asset preparation'],
];
export const DAY1_TASKS: [string, string, string][] = [
  ['d1_form', 'HR details form completed', 'HR'], ['d1_empid', 'Employee ID generated', 'HR'],
  ['d1_email', 'Official email ID created and activated', 'IT'], ['d1_card', 'Access card issued', 'HR'],
  ['d1_laptop', 'Laptop handed over', 'IT'], ['d1_asset_ack', 'Asset acknowledgement received', 'HR'],
  ['d1_peoplehum', 'PeopleHum account created', 'HR'], ['d1_induction', 'HR induction completed', 'HR'],
  ['d1_buddy', 'Buddy assigned and introduced', 'HR'], ['d1_buddy_checkin', 'Buddy welcome check-in completed', 'Manager'],
];
export const PRE_EXIT_TASKS: [string, string, string][] = [
  ['pe_kt', 'Knowledge transfer', 'Manager'], ['pe_handover', 'Pending work handover', 'Manager'],
  ['pe_drive', 'Google Drive and document ownership transfer', 'Manager'], ['pe_assets', 'Company asset return', 'IT'],
  ['pe_reimb', 'Pending reimbursements', 'Payroll'], ['pe_exit_interview', 'Exit interview', 'HR'],
  ['pe_dept_clear', 'Department clearance', 'Manager'], ['pe_payroll_clear', 'Payroll clearance', 'Payroll'],
];
export const CLEARANCE_TASKS: [string, string, string][] = [
  ['cl_kt', 'Knowledge transfer completed', 'Manager'], ['cl_handover', 'Work handover completed', 'Manager'],
  ['cl_drive', 'Google Drive and file ownership transferred', 'Manager'], ['cl_reassign', 'Pending responsibilities reassigned', 'Manager'],
  ['cl_whatsapp', 'Employee exited all official WhatsApp groups', 'HR'], ['cl_exit_int', 'Exit interview completed', 'HR'],
  ['cl_card', 'Access card returned', 'HR'], ['cl_hr_clear', 'Exit clearance confirmed', 'HR'],
  ['cl_laptop', 'Laptop returned', 'IT'], ['cl_charger', 'Charger returned', 'IT'],
  ['cl_other_assets', 'Other company assets returned', 'IT'], ['cl_condition', 'Asset condition verified', 'IT'],
];
export const DEACT_TASKS: [string, string][] = [
  ['dx_email', 'Official email deactivation'], ['dx_google', 'Google Workspace access revocation'],
  ['dx_slack', 'Slack or other internal platform access revocation'], ['dx_software', 'Software and application access revocation'],
  ['dx_other', 'Other company system access removal'],
];
export const FNF_TASKS: [string, string, string][] = [
  ['fnf_hold', 'Salary on hold', 'Payroll'], ['fnf_pending_salary', 'Pending salary amount', 'Payroll'], ['fnf_release', 'Salary release date', 'Payroll'],
  ['fnf_leave', 'Leave encashment', 'Payroll'], ['fnf_notice_rec', 'Notice period recovery', 'Payroll'], ['fnf_reimb', 'Pending reimbursements', 'Payroll'],
  ['fnf_asset_rec', 'Asset recovery, if applicable', 'Payroll'], ['fnf_other_ded', 'Other deductions', 'Payroll'], ['fnf_calc', 'FNF calculation', 'Payroll'],
  ['fnf_statement', 'FNF statement generation', 'Payroll'], ['fnf_approval', 'FNF approval', 'Payroll'], ['fnf_payment', 'FNF payment', 'Payroll'],
  ['fnf_shared', 'FNF statement shared with employee', 'HR'], ['fnf_relieving', 'Relieving letter', 'HR'], ['fnf_experience', 'Experience letter', 'HR'],
];

export const OFFER_STATUSES = ['Offer Released', 'Acceptance Pending', 'Offer Accepted', 'Offer Declined', 'Acceptance Overdue', 'Offer Withdrawn'];
export const TASK_STATUSES = ['Pending', 'In Progress', 'Completed', 'Not Applicable'];
export const DEPARTMENTS = ['Design', 'Merchandising', 'Marketing', 'Technology', 'Operations', 'Finance', 'People & Culture', 'Sales', 'Supply Chain'];
export const EMP_TYPES = ['Full-time', 'Part-time', 'Contract', 'Intern', 'Consultant'];

// ---- Default settings ----
export const DEFAULT_AUTOMATION = {
  offer_accept_hours: 24,
  offer_reminder_before_hours: 4,
  docs_email_after_accept_hours: 48,
  docs_reminder_every_hours: 24,
  it_intimation_days_before: 7,
  welcome_hours_before: 24,
  day1_form_offset_hours: 0,
  manager_lwd_days: 7,
  manager_reminder_hours: 24,
  hr_accept_days: 2,
  clearance_reminder_days_before_lwd: 2,
  force_deactivation_after_days: 2,
  fnf_days: 30,
  fnf_reminder_every_hours: 24,
  it_task_overdue_hours: 24,
  default_notice_days: 60,
  reporting_time: '09:30',
  office_location: 'Vaaree HQ, 3rd Floor, Indiranagar, Bengaluru',
  office_map_url: 'https://maps.app.goo.gl/4xQkJQb7RehmayHt9?g_st=iwb',
  hr_contact: 'People Team · people@vaaree.example · +91 80 0000 0000',
  joining_instructions: 'Please carry your original ID proof and a printed copy of your offer letter. Reach the reception 10 minutes early.',
  hr_email: 'hr@vaaree.example',
  payroll_email: 'payroll@vaaree.example',
  it_email: 'it@vaaree.example',
  hr_admin_email: 'hradmin@vaaree.example',
  email_mode: 'sandbox',
  employee_id_prefix: 'VAR',
  employee_id_pad: 4,
  employee_id_next: 1,
  employee_id_include_year: false,
  retention_years: 7,
  candidate_data_retention_days: 180,
  link_validity_days: 30,
  notice_version: 'v1.0',
};
export type Automation = typeof DEFAULT_AUTOMATION;

export const PRIVACY_NOTICE = `Vaaree collects and processes your personal data (identity documents, bank, PF and family details) solely for employment onboarding, payroll and statutory compliance. Data is encrypted at rest, accessible only to authorised HR and Payroll personnel, retained as per Vaaree's retention policy and never shared publicly. By continuing you consent to this processing. You may request correction or deletion by writing to the People Team.`;
