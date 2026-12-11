CREATE TABLE IF NOT EXISTS employee_reviews (
  id SERIAL PRIMARY KEY,
  employee_id INT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  reviewed_on DATE NOT NULL DEFAULT CURRENT_DATE,
  reviewer TEXT,
  performance INT NOT NULL, quality INT NOT NULL, teamwork INT NOT NULL,
  ownership INT NOT NULL, learning INT NOT NULL, attendance INT NOT NULL,
  strengths TEXT, improvements TEXT, recognition TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS employee_reviews_emp ON employee_reviews(employee_id, reviewed_on);
