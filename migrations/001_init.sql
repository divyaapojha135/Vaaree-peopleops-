-- Vaaree PeopleOps schema (PostgreSQL / Supabase). Timestamps are timestamptz (UTC); UI renders Asia/Kolkata.
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('hr_admin','payroll','it','manager','employee')),
  password_hash TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  employee_ref INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS candidates (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  personal_email TEXT NOT NULL,
  phone TEXT,
  designation TEXT NOT NULL,
  department TEXT NOT NULL,
  sub_department TEXT,
  reporting_manager TEXT,
  manager_email TEXT,
  employment_type TEXT NOT NULL DEFAULT 'Full-time',
  date_of_joining DATE NOT NULL,
  offer_released_at TIMESTAMPTZ NOT NULL,
  offer_deadline TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'Offer Released',
  stage TEXT NOT NULL DEFAULT 'Offer',           -- Offer | Pre-Joining | Awaiting Joining | Day 1 | Completed | Closed
  token_version INT NOT NULL DEFAULT 1,
  accepted_at TIMESTAMPTZ,
  declined_at TIMESTAMPTZ,
  withdrawn_at TIMESTAMPTZ,
  overdue_notified_at TIMESTAMPTZ,
  laptop_req TEXT,
  additional_assets TEXT,
  office_location TEXT,
  reporting_time TEXT,
  joining_instructions TEXT,
  first_time_employment BOOLEAN NOT NULL DEFAULT FALSE,
  first_time_status TEXT,                         -- NULL | Pending Review | Approved | Rejected (Payroll exception review)
  drive_folder_id TEXT,
  consent_at TIMESTAMPTZ,
  employee_ref INT,
  completed_at TIMESTAMPTZ,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS files (
  id SERIAL PRIMARY KEY,
  owner_type TEXT NOT NULL,      -- candidate | template | settings
  owner_id INT,
  kind TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime TEXT,
  size INT,
  storage_key TEXT NOT NULL,     -- encrypted blob on private storage
  drive_file_id TEXT,
  uploaded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS candidate_documents (
  id SERIAL PRIMARY KEY,
  candidate_id INT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',   -- Pending | Uploaded | Approved | Rejected
  file_id INT REFERENCES files(id),
  review_note TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (candidate_id, doc_type)
);

CREATE TABLE IF NOT EXISTS form_questions (
  id SERIAL PRIMARY KEY,
  form_key TEXT NOT NULL DEFAULT 'onboarding',
  section TEXT NOT NULL DEFAULT 'General',
  label TEXT NOT NULL,
  qtype TEXT NOT NULL DEFAULT 'text',        -- text | textarea | date | select | radio | checkbox | number | email | tel
  options JSONB NOT NULL DEFAULT '[]',
  required BOOLEAN NOT NULL DEFAULT FALSE,
  help TEXT,
  maps_to TEXT,                              -- canonical profile key used for auto-populating later forms
  position INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS form_responses (
  candidate_id INT PRIMARY KEY REFERENCES candidates(id) ON DELETE CASCADE,
  answers JSONB NOT NULL DEFAULT '{}',        -- {question_id: value}; sensitive values encrypted
  submitted_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pf_details (
  candidate_id INT PRIMARY KEY REFERENCES candidates(id) ON DELETE CASCADE,
  data JSONB NOT NULL DEFAULT '{}',           -- sensitive fields AES-256-GCM encrypted
  submitted_at TIMESTAMPTZ,
  payroll_status TEXT NOT NULL DEFAULT 'Pending',  -- Pending | Approved | Rejected
  payroll_note TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- HR Master. Internal columns are unique even though the Excel export repeats "Kid name"/"Kid DOB".
CREATE TABLE IF NOT EXISTS employees (
  id SERIAL PRIMARY KEY,
  candidate_id INT,
  emp_type TEXT,
  employee_id TEXT UNIQUE,
  employee_name TEXT NOT NULL,
  designation TEXT,
  date_of_joining DATE,
  official_email TEXT,
  personal_email TEXT,
  phone TEXT,
  linkedin TEXT,
  department TEXT,
  sub_department TEXT,
  reporting_manager TEXT,
  manager_email TEXT,
  date_of_birth DATE,
  gender TEXT,
  aadhar_no TEXT,                 -- encrypted
  pan_number TEXT,                -- encrypted
  emergency_contact_name TEXT,
  relationship TEXT,
  emergency_contact_number TEXT,
  marital_status TEXT,
  spouse_name TEXT,
  spouse_dob DATE,
  father_name TEXT,
  father_dob DATE,
  mother_name TEXT,
  mother_dob DATE,
  permanent_address TEXT,
  current_address TEXT,
  current_pincode TEXT,
  current_city TEXT,
  current_state TEXT,
  peoplehum TEXT,
  blood_group TEXT,
  kid1_name TEXT, kid1_dob DATE,
  kid2_name TEXT, kid2_dob DATE,
  status TEXT NOT NULL DEFAULT 'Joining',  -- Joining | Active | Notice Period | Exited
  day1_submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS offboarding (
  id SERIAL PRIMARY KEY,
  employee_ref INT,
  emp_code TEXT,
  employee_name TEXT NOT NULL,
  designation TEXT,
  department TEXT,
  reporting_manager TEXT,
  manager_email TEXT,
  official_email TEXT,
  personal_email TEXT,
  resignation_date DATE NOT NULL,
  proposed_lwd DATE,
  confirmed_lwd DATE,
  notice_period_days INT NOT NULL DEFAULT 60,
  reason TEXT,
  source TEXT NOT NULL DEFAULT 'Manual',
  stage TEXT NOT NULL DEFAULT 'Manager Approval',  -- Manager Approval | HR Acceptance | Pre-Exit | Clearance | Deactivation | FNF | Completed | Withdrawn
  manager_deadline TIMESTAMPTZ,
  manager_confirmed_at TIMESTAMPTZ,
  manager_remarks TEXT,
  kt_requirements TEXT,
  handover_to TEXT,
  revised_lwd DATE,
  hr_deadline TIMESTAMPTZ,
  hr_approved_at TIMESTAMPTZ,
  hr_approved_by TEXT,
  hr_remarks TEXT,
  shortfall_days INT NOT NULL DEFAULT 0,
  recovery_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  lwd_notified_at TIMESTAMPTZ,
  clearance_completed_at TIMESTAMPTZ,
  deactivation_sent_at TIMESTAMPTZ,
  deactivation_forced BOOLEAN NOT NULL DEFAULT FALSE,
  deactivation_confirmed_at TIMESTAMPTZ,
  fnf_due_date DATE,
  fnf_escalated_at TIMESTAMPTZ,
  withdrawn_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS fnf (
  offboarding_id INT PRIMARY KEY REFERENCES offboarding(id) ON DELETE CASCADE,
  salary_on_hold BOOLEAN NOT NULL DEFAULT FALSE,
  pending_salary NUMERIC(14,2) NOT NULL DEFAULT 0,
  salary_release_date DATE,
  leave_encashment NUMERIC(14,2) NOT NULL DEFAULT 0,
  notice_recovery NUMERIC(14,2) NOT NULL DEFAULT 0,
  pending_reimbursements NUMERIC(14,2) NOT NULL DEFAULT 0,
  asset_recovery NUMERIC(14,2) NOT NULL DEFAULT 0,
  other_deductions NUMERIC(14,2) NOT NULL DEFAULT 0,
  fnf_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  payment_ref TEXT,
  paid_at TIMESTAMPTZ,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  ref_type TEXT NOT NULL,          -- candidate | offboarding
  ref_id INT NOT NULL,
  task_key TEXT NOT NULL,
  stage TEXT NOT NULL,             -- it_prep | day1 | pre_exit | clearance | deactivation | fnf | hr_approval
  title TEXT NOT NULL,
  team TEXT NOT NULL,              -- HR | IT | Payroll | Manager
  assignee_email TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',  -- Pending | In Progress | Completed | Not Applicable
  mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  due_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  completed_by TEXT,
  remarks TEXT,
  overdue_notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (ref_type, ref_id, task_key)
);

CREATE TABLE IF NOT EXISTS email_templates (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  trigger_desc TEXT,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  to_addr TEXT NOT NULL DEFAULT '',
  cc TEXT NOT NULL DEFAULT '',
  attachments JSONB NOT NULL DEFAULT '[]',   -- [{file_id,name}]
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_log (
  id SERIAL PRIMARY KEY,
  template_key TEXT,
  to_addr TEXT NOT NULL,
  cc TEXT,
  subject TEXT NOT NULL,
  body_preview TEXT,              -- redacted: secure links & tokens masked
  body_enc TEXT,                  -- encrypted full body (for retries / sandbox inspection)
  attachments JSONB NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'Queued',   -- Queued | Sent | Sandbox | Failed | Retrying
  attempts INT NOT NULL DEFAULT 0,
  dedupe_key TEXT UNIQUE,
  ref_type TEXT,
  ref_id INT,
  error TEXT,
  next_retry_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS jobs (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL,
  dedupe_key TEXT UNIQUE NOT NULL,
  run_at TIMESTAMPTZ NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | running | done | failed | cancelled
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  ref_type TEXT,
  ref_id INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  done_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS jobs_due ON jobs (status, run_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  detail JSONB NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  to_role TEXT,
  to_email TEXT,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  severity TEXT NOT NULL DEFAULT 'info',   -- info | warn | critical
  read BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS consents (
  id SERIAL PRIMARY KEY,
  subject_type TEXT NOT NULL,
  subject_id INT NOT NULL,
  notice_version TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS backups (
  id SERIAL PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  file_name TEXT NOT NULL,
  size INT,
  created_by TEXT
);
