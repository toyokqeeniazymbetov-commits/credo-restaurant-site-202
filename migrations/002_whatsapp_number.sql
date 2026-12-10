-- Номер WhatsApp ресторана (редактируется в админ-панели). Не перезаписывает уже заданное значение.
INSERT INTO site_settings (key, value) VALUES ('whatsapp_number', '"+8700-597-60-64"'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE site_settings.value = 'null'::jsonb;
