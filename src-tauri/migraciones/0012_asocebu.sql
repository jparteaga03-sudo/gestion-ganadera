-- Versión 12 de la base: ASOCEBÚ (25/10/2026). Las comunicaciones de servicio y de nacimiento que arma la app (con su
-- número, lo que se comunicó y cuándo), el estado de registro de cada animal por etapa (RGN, RGD, L.A.) con sus
-- revisiones, la producción de embriones de cada sesión FIV y las plantillas oficiales que carga el dueño (no van en la
-- app). Ninguna se anula al importar; las de animales se vuelven a enlazar con el animal nuevo.

CREATE TABLE asocebu_documentos (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  tipo TEXT NOT NULL,          -- CDS o CDN
  metodo TEXT NOT NULL,        -- IA, MN, FIV (y TE en CDN)
  raza TEXT NOT NULL,          -- Nelore, Gyr, Girolando
  numero INTEGER,              -- N.º del documento (el primero lo escribe el dueño; después la app propone el siguiente)
  fecha TEXT,                  -- fecha de envío (aaaa-mm-dd)
  titulo TEXT,                 -- «IA · Nelore · Tsunami · 03/2026»
  datos TEXT,                  -- JSON: encabezado y filas tal como se llenaron
  claves TEXT,                 -- JSON: claves de lo comunicado (servicios o terneros), para no repetirlos
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX asocebu_documentos_serie ON asocebu_documentos(tipo, metodo, raza, numero);

CREATE TABLE asocebu_estados (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  animal_id TEXT NOT NULL REFERENCES animales(id),
  etapa TEXT NOT NULL,         -- RGN, RGD o LA
  estado TEXT,                 -- Pendiente, Aceptado, Descartado (vacío: solo ADN u observación)
  motivo TEXT,                 -- por qué sigue pendiente o se descartó («hernia umbilical: hasta que se opere»)
  fecha TEXT,
  adn TEXT,                    -- toma de muestra de ADN: Sí, No, Pendiente
  observacion TEXT,
  origen TEXT,                 -- «Excel · TRABAJOS_DONANTES · ASOCEBÚ fila 12» o «Revisión en la app»
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX asocebu_estados_animal ON asocebu_estados(animal_id, etapa);

CREATE TABLE embriones_fiv (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  fecha_opu TEXT,              -- aspiración de ovocitos
  fecha_fiv TEXT,              -- fecundación
  donante_id TEXT,             -- animal donante (vacío si no está en la base)
  donante_txt TEXT,            -- registro de la donante como se escribió
  toro TEXT,
  toro_rgd TEXT,
  dosis INTEGER,
  viables INTEGER,
  transferidos INTEGER,
  congelados INTEGER,
  stock INTEGER,
  receptoras TEXT,             -- JSON: [{ animalId, fecha }]
  empresa TEXT,
  nota TEXT,
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE asocebu_plantillas (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  clave TEXT NOT NULL,         -- CDS-IA, CDS-MN, CDS-FIV, CDN, CDN-Girolando
  nombre_archivo TEXT,
  contenido TEXT NOT NULL,     -- el .xlsx en base64
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
