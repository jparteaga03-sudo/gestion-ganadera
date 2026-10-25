-- Versión 15 de la base: TIPO DE TRABAJO (v0.9). Alta de animales desde la manga con su procedencia, la marca que lleva
-- y la fecha de ingreso; el plan de cada campaña (qué trabajos lleva, qué se hace cada fecha, qué datos se registran y
-- qué datos extra se ven en la manga) y lo sanitario que se aplica en la manga, enlazado con su pasada (si la pasada se
-- corrige o se anula, también lo sanitario). Las jornadas guardan lo mismo en su columna `actividades` (JSON).
ALTER TABLE animales ADD COLUMN procedencia TEXT;      -- de dónde vino (compra, otra cabaña, remate…)
ALTER TABLE animales ADD COLUMN marca TEXT;            -- marca a fuego o señal que lleva
ALTER TABLE animales ADD COLUMN fecha_ingreso TEXT;    -- aaaa-mm-dd: cuándo entró al hato
ALTER TABLE campanas ADD COLUMN plan TEXT;             -- JSON: {trabajos, dias: [{fecha, detalle, trabajos}], ver}
ALTER TABLE eventos_sanidad ADD COLUMN pasada_id TEXT; -- aplicación hecha en la manga (pasadas.id)
CREATE INDEX eventos_sanidad_pasada ON eventos_sanidad(pasada_id);
