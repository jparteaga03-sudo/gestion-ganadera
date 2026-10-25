-- Versión 11 de la base: CAMPAÑAS (trabajos de varios días: protocolos, vacunaciones, destete, apartes…). Cada campaña
-- tiene sus animales (elegidos por trabajos y por datos), y para cada uno la tropa de destino y el toro asignado si hacen
-- falta. Las jornadas de la manga pueden ser de una campaña (jornadas.campana_id). Una importación nueva no las anula:
-- sus animales se vuelven a enlazar con el animal nuevo, como lo de la manga.
CREATE TABLE campanas (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL,                       -- Protocolo IATF, Vacunación, Destete, Aparte… (texto libre)
  desde TEXT,                               -- aaaa-mm-dd
  hasta TEXT,
  nota TEXT,
  seleccion TEXT,                           -- cómo se eligieron los animales (texto para la historia)
  tropas TEXT,                              -- JSON: tropas de destino que usa (existentes o nuevas)
  estado TEXT NOT NULL DEFAULT 'abierta',   -- abierta, cerrada
  cerrada_en TEXT,
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE campana_animales (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  campana_id TEXT NOT NULL REFERENCES campanas(id),
  animal_id TEXT NOT NULL REFERENCES animales(id),
  tropa_destino TEXT,
  toro TEXT,                                -- toro o semen asignado antes de empezar (nombre y RGD)
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX campana_animales_campana ON campana_animales(campana_id);
ALTER TABLE jornadas ADD COLUMN campana_id TEXT;
