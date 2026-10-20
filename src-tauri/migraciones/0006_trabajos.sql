-- Versión 6 de la base: datos de los trabajos de manga que no son reproductivos ni sanitarios: pesos, condición
-- corporal, calificación para el servicio (Buena, Regular, Refugo, Preñada) y asistencias. Los del Excel se pasan desde
-- PESAJES (columna por columna); con JORNADA DE TRABAJO (0.5) se agregarán los de cada pasada por la manga.
-- Una importación nueva los anula (son de los animales de esa importación) y se vuelven a pasar; eso cambia con la 0.5.

CREATE TABLE eventos_trabajo (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  animal_id TEXT NOT NULL REFERENCES animales(id),
  importacion_id TEXT REFERENCES importaciones(id),
  fecha TEXT,                               -- aaaa-mm-dd
  fecha_aprox INTEGER NOT NULL DEFAULT 0,   -- 1 = calculada (la condición del archivo de destetes toma la fecha del último pesaje)
  tipo TEXT NOT NULL,                       -- peso, cc, calificacion, asistencia
  trabajo TEXT,                             -- «Pesaje · 20/08/2026», «Día 0 L.A. · 19/10/2026», «Pesaje de destetes · 23/08/2026»…
  valor REAL,                               -- peso en kg o condición corporal (1 a 5)
  texto TEXT,                               -- calificación: Buena, Regular, Refugo, Preñada
  nota TEXT,                                -- lo que decía además el Excel («INSEMINAR SOLO EN EL DERECHO»)
  resultado TEXT,                           -- asistencia: Vino, Vino sin pesarse, Se pasó; calificación: Entra al servicio, Refugada
  origen TEXT,                              -- de dónde salió: «Excel · INVENTARIO GENERAL · PESAJE 20/08/26 (columna AC)»
  datos TEXT,                               -- JSON
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX eventos_trabajo_animal ON eventos_trabajo(animal_id, fecha);
CREATE INDEX eventos_trabajo_trabajo ON eventos_trabajo(trabajo, tipo);
CREATE INDEX eventos_trabajo_importacion ON eventos_trabajo(importacion_id);
