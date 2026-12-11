-- Office map link shown to candidates; also updates it if Settings was already saved with the old value.
UPDATE settings SET value = jsonb_set(value, '{office_map_url}', to_jsonb('https://maps.app.goo.gl/4xQkJQb7RehmayHt9?g_st=iwb'::text)) WHERE key = 'automation';
