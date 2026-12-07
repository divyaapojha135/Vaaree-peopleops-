-- Aadhaar and PAN are no longer collected: clear anything already stored, keep the (now blank) master columns.
UPDATE employees SET aadhar_no = NULL, pan_number = NULL;
UPDATE pf_details SET data = data - 'pan' - 'pan_name' - 'aadhaar' - 'aadhaar_name';
DELETE FROM candidate_documents WHERE doc_type IN ('pan_front','pan_back','aadhaar_front','aadhaar_back');
DELETE FROM files WHERE kind IN ('pan_front','pan_back','aadhaar_front','aadhaar_back');
