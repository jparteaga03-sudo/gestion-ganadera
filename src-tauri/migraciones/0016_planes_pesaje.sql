-- PLANES DE PESAJE (v0.9): un grupo de animales que se pesa (y se le toma la condición corporal) cada tantos días, p.
-- ej. «mis destetes cada 15 días». El calendario y el inicio avisan cuando toca. Los pesos y la CC se guardan como
-- siempre (eventos_trabajo, tipo peso y cc): el plan solo dice quiénes, cada cuánto y desde cuándo. Una importación
-- nueva no los anula: sus animales se vuelven a enlazar con el animal nuevo, como los de una campaña.
CREATE TABLE planes_pesaje (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  nombre TEXT NOT NULL,
  frecuencia INTEGER NOT NULL,              -- cada cuántos días
  desde TEXT NOT NULL,                      -- inicio de la etapa, aaaa-mm-dd
  hasta TEXT,                               -- fin de la etapa (opcional)
  peso INTEGER NOT NULL DEFAULT 1,          -- se registra el peso
  cc INTEGER NOT NULL DEFAULT 0,            -- se registra la condición corporal
  nota TEXT,
  seleccion TEXT,                           -- cómo se eligieron los animales (texto para la historia)
  estado TEXT NOT NULL DEFAULT 'activo',    -- activo, terminado
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE plan_animales (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  plan_id TEXT NOT NULL REFERENCES planes_pesaje(id),
  animal_id TEXT NOT NULL REFERENCES animales(id),
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX plan_animales_plan ON plan_animales(plan_id);
