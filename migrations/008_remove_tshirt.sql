-- No welcome kit and no food preference needed, so these questions are no longer asked.
-- Kept (inactive) so any past answers stay linked.
UPDATE form_questions SET active = false WHERE label LIKE 'T-shirt size%' OR label LIKE 'Dietary preference%';
