-- Versión 9 de la base: alertas que el dueño desactivó porque no corresponden (lápiz de cada lista). Se guarda el tipo
-- de alerta («Parto atrasado», «Paradero por confirmar»…) por animal, con el motivo. Volver a activarla la anula (no se
-- borra). Una importación nueva no las anula: siguen al animal como lo de la manga (reenlaces).
CREATE TABLE alertas_silenciadas (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  animal_id TEXT NOT NULL REFERENCES animales(id),
  tipo TEXT NOT NULL,
  texto TEXT,                               -- la alerta como se veía al desactivarla
  motivo TEXT,
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX alertas_silenciadas_animal ON alertas_silenciadas(animal_id);
