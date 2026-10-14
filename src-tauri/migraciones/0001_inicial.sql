-- Versión 1 de la base de la cabaña.
-- Reglas de confiabilidad: nada se borra (los registros se anulan con anulado = 1),
-- cada registro guarda quién, cuándo y en qué equipo se creó, y todo cambio queda en auditoria.

CREATE TABLE config (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);

CREATE TABLE importaciones (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  fecha TEXT NOT NULL,              -- día de la importación (aaaa-mm-dd)
  archivo_inventario TEXT,
  archivo_asocebu TEXT,
  resumen TEXT NOT NULL,            -- JSON
  avisos TEXT NOT NULL,             -- JSON
  encabezados TEXT NOT NULL,        -- JSON: títulos de las columnas del Excel original
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE animales (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  importacion_id TEXT REFERENCES importaciones(id),
  fila_excel INTEGER,
  identificacion TEXT NOT NULL,
  eid TEXT,                         -- chip de 15 dígitos
  eid4 TEXT,                        -- arete con los últimos 4 números de un chip perdido
  lomo TEXT,
  ternero TEXT,
  raza TEXT,
  mocho INTEGER NOT NULL DEFAULT 0,
  grado TEXT,
  sexo TEXT,
  categoria TEXT,
  lote TEXT,
  estado TEXT NOT NULL,
  tipo_registro TEXT,
  num_registro TEXT,
  resultado_asocebu TEXT,
  arete_a TEXT,
  madre TEXT,
  donante TEXT,
  padre TEXT,
  estado_repro TEXT,
  fecha_servicio TEXT,
  parto_probable TEXT,
  ultimo_trabajo TEXT,
  nacimiento TEXT,
  nota TEXT,
  baja TEXT,
  alertas_importacion TEXT NOT NULL DEFAULT '[]',  -- JSON
  origen TEXT,                      -- JSON: celdas originales de la fila
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX animales_eid ON animales(eid);
CREATE INDEX animales_lomo ON animales(lomo);
CREATE INDEX animales_ternero ON animales(ternero);
CREATE INDEX animales_anulado ON animales(anulado);

CREATE TABLE funciones (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  animal_id TEXT NOT NULL REFERENCES animales(id),
  funcion TEXT NOT NULL,
  desde TEXT,
  hasta TEXT,
  origen TEXT,
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX funciones_animal ON funciones(animal_id);

CREATE TABLE registros_asocebu (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  importacion_id TEXT REFERENCES importaciones(id),
  animal_id TEXT REFERENCES animales(id),
  hoja TEXT NOT NULL,
  fila INTEGER,
  ternero TEXT,
  registro TEXT,
  arete TEXT,
  estado_registro TEXT,
  ubicacion TEXT,
  sexo TEXT,
  nacimiento TEXT,
  padre TEXT,
  receptora TEXT,
  madre TEXT,
  fiv TEXT,
  proporcion TEXT,
  adn TEXT,
  tatuaje TEXT,
  evaluacion TEXT,
  estado TEXT,
  resultado TEXT,
  muerto INTEGER NOT NULL DEFAULT 0,
  fecha_registro TEXT,
  por TEXT,
  cambios TEXT NOT NULL DEFAULT '[]',  -- JSON
  nota TEXT,
  datos TEXT,                          -- JSON: textos originales
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX asocebu_animal ON registros_asocebu(animal_id);

CREATE TABLE toros (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  importacion_id TEXT REFERENCES importaciones(id),
  clave TEXT NOT NULL,
  nombre TEXT NOT NULL,
  escrito_como TEXT NOT NULL DEFAULT '[]',  -- JSON
  veces INTEGER NOT NULL DEFAULT 0,
  raza TEXT,
  rgd TEXT,
  tipo TEXT,                                -- semen o toro del hato
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  usuario TEXT,
  dispositivo_id TEXT,
  accion TEXT NOT NULL,
  tabla TEXT,
  registro_id TEXT,
  detalle TEXT
);
