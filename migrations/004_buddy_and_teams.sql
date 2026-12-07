-- Access card and PeopleHum account are HR's job; add the buddy programme to the Day 1 checklist.
UPDATE tasks SET team='HR', assignee_email=(SELECT value->>'hr_email' FROM settings WHERE key='automation' LIMIT 1)
  WHERE ref_type='candidate' AND task_key IN ('d1_card','d1_peoplehum','access_card_prep') AND status IN ('Pending','In Progress');
UPDATE tasks SET title='PeopleHum account created' WHERE task_key='d1_peoplehum';
INSERT INTO tasks(ref_type,ref_id,task_key,stage,title,team,assignee_email,mandatory,due_at)
  SELECT DISTINCT ON (t.ref_id) 'candidate', t.ref_id, 'd1_buddy', 'day1', 'Buddy assigned and introduced', 'HR', NULL, TRUE, t.due_at FROM tasks t WHERE t.ref_type='candidate' AND t.stage='day1'
  ON CONFLICT (ref_type,ref_id,task_key) DO NOTHING;
INSERT INTO tasks(ref_type,ref_id,task_key,stage,title,team,assignee_email,mandatory,due_at)
  SELECT DISTINCT ON (t.ref_id) 'candidate', t.ref_id, 'd1_buddy_checkin', 'day1', 'Buddy welcome check-in completed', 'Manager', NULL, TRUE, t.due_at FROM tasks t WHERE t.ref_type='candidate' AND t.stage='day1'
  ON CONFLICT (ref_type,ref_id,task_key) DO NOTHING;
