-- Versión 8 de la base: JORNADA DE TRABAJO (la manga). Cada jornada (Día 0, pesaje, asistencia…) con su fecha, lo que
-- se hace y quiénes están en la lista; cada pasada de un animal por la manga con lo que se cargó. Lo que queda en la
-- hoja de vida (peso, condición corporal, calificación, asistencia) va a eventos_trabajo con pasada_id y origen «Manga …».
-- Una importación nueva NO anula lo de la manga: lo vuelve a enlazar con el animal nuevo (mismo chip, lomo, ternero o
-- registro) y anula solo lo que queda sin animal.

CREATE TABLE jornadas (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  nombre TEXT NOT NULL,                     -- «Día 0 L.A. VACIAS · 20/10/2026»
  tipo TEXT NOT NULL,                       -- Día 0, Pesaje, Asistencia
  fecha TEXT NOT NULL,                      -- aaaa-mm-dd
  actividades TEXT NOT NULL,                -- JSON {"calif":true,"peso":true,"cc":true}
  alcance TEXT NOT NULL,                    -- JSON {"lotes":["L.A. VACIAS"],"animales":[]} (vacío = todos los activos)
  nota TEXT,
  estado TEXT NOT NULL DEFAULT 'abierta',   -- abierta, cerrada
  cerrada_en TEXT,
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX jornadas_fecha ON jornadas(fecha);

CREATE TABLE pasadas (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  jornada_id TEXT NOT NULL REFERENCES jornadas(id),
  animal_id TEXT NOT NULL REFERENCES animales(id),
  hora TEXT NOT NULL,                       -- hh:mm:ss
  orden INTEGER NOT NULL,                   -- número de pasada dentro de la jornada
  datos TEXT NOT NULL,                      -- JSON {leido, por, peso, cc, calif, nota, noTrab, fueraDeLista}
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX pasadas_jornada ON pasadas(jornada_id, orden);
CREATE INDEX pasadas_animal ON pasadas(animal_id);

ALTER TABLE eventos_trabajo ADD COLUMN pasada_id TEXT REFERENCES pasadas(id);
CREATE INDEX eventos_trabajo_pasada ON eventos_trabajo(pasada_id);
