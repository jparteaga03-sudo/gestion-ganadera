-- Recordatorios del CALENDARIO DE TRABAJO: una fecha y qué recordar («llega el semen», «visita del técnico»). Se marcan
-- como hechos o se quitan (anulado); una importación nueva no los toca.
CREATE TABLE recordatorios (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  fecha TEXT NOT NULL,                      -- aaaa-mm-dd
  texto TEXT NOT NULL,
  hecho INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX recordatorios_fecha ON recordatorios(fecha);
