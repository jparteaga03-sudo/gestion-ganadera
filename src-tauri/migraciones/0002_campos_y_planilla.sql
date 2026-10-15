-- Versión 2: campos propios para cada registro y para la madre tal como está escrita,
-- y datos de la importación para revisar de qué columna salió cada dato.

ALTER TABLE animales ADD COLUMN rgn TEXT;
ALTER TABLE animales ADD COLUMN rgd TEXT;
ALTER TABLE animales ADD COLUMN registro_la TEXT;
ALTER TABLE animales ADD COLUMN madre_eid TEXT;
ALTER TABLE animales ADD COLUMN madre_lid TEXT;

ALTER TABLE importaciones ADD COLUMN version_app TEXT;
ALTER TABLE importaciones ADD COLUMN columnas TEXT;  -- JSON: campo → columna del Excel

CREATE INDEX auditoria_registro ON auditoria(tabla, registro_id);
