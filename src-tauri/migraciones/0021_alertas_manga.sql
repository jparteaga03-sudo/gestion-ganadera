-- Alertas para la próxima pasada: al pasar un animal por la manga se deja un aviso en texto libre («revisar la pata
-- trasera», «volver a pesar») que se muestra la próxima vez que ese animal pase, sea cuando sea, hasta marcarlo como
-- visto. Una importación nueva no las anula: siguen al animal (se vuelven a enlazar).
CREATE TABLE alertas_manga (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  animal_id TEXT NOT NULL REFERENCES animales(id),
  texto TEXT NOT NULL,
  fecha TEXT NOT NULL,                      -- aaaa-mm-dd en que se dejó
  jornada TEXT,                             -- nombre de la jornada en que se dejó
  pasada_id TEXT,                           -- pasada en que se dejó (ahí no se muestra como pendiente)
  vista INTEGER NOT NULL DEFAULT 0,         -- 1 = ya se vio en una pasada siguiente
  vista_en TEXT,
  vista_jornada TEXT,
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX alertas_manga_animal ON alertas_manga(animal_id);
