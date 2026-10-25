-- Vacunas obligatorias de SANIDAD (v0.9): el calendario sanitario como reglas. A quiénes (sexo, categorías, raza, «sin
-- tal vacuna»), cómo se reconoce lo aplicado (palabras del nombre del producto, sin mayúsculas ni tildes, o su tipo) y
-- la serie de dosis (JSON: la 1.ª en una ventana de edad o antes del servicio, la 2.ª N–M días después, …) con el
-- refuerzo cada N días o antes de cada servicio. Se editan en SANIDAD › Vacunas obligatorias; una importación nueva no
-- las toca; se quitan con anulado = 1 (nunca se borran).
CREATE TABLE vacunas_obligatorias (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  vacuna TEXT NOT NULL,                     -- nombre completo
  corto TEXT,                               -- nombre corto para las alertas («rabia»)
  quienes TEXT,                             -- a quiénes, en palabras
  sexo TEXT,                                -- '' (los dos), 'Hembra' o 'Macho'
  categorias TEXT,                          -- JSON: ["Nulípara","Toro"]; [] = todas
  raza TEXT,                                -- vacío = todas
  sin_reglas TEXT,                          -- JSON: ids de reglas cuya vacuna excluye (RB51: sin B19)
  palabras TEXT,                            -- JSON: palabras del nombre del producto
  excluir TEXT,                             -- JSON: palabras que lo descartan
  tipo_producto TEXT,                       -- también cuenta todo producto de este tipo
  dosis TEXT NOT NULL,                      -- JSON: [{nombre, edadDesde, edadHasta, diasDesde, diasHasta, antesServicioDesde, antesServicioHasta}]
  cada_dias INTEGER,                        -- refuerzo después de la serie (NULL = no se repite)
  refuerzo_antes_servicio INTEGER NOT NULL DEFAULT 0,
  edad_servicio_meses REAL,                 -- edad habitual de servicio sin servicio programado
  solo_en_ventana INTEGER NOT NULL DEFAULT 0, -- pasada la edad ya no se aplica (B19)
  nota TEXT,
  por_confirmar INTEGER NOT NULL DEFAULT 0,
  activa INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);

-- Calendario confirmado por el veterinario (25/10/2026). Es el mismo REGLAS_BASE de packages/reglas/src/vacunasObligatorias.ts.
INSERT INTO vacunas_obligatorias (id, cabana_id, vacuna, corto, quienes, sexo, categorias, raza, sin_reglas, palabras, excluir, tipo_producto, dosis, cada_dias, refuerzo_antes_servicio, edad_servicio_meses, solo_en_ventana, nota, por_confirmar, activa, creado_en) VALUES
  ('regla-clostridiales', 'el-reino', 'Clostridiales (polivalente: carbunco sintomático, edema maligno, enterotoxemia)', 'clostridiales', '', '', '[]', '', '[]', '["clostrid","polivalente","carbunc","mancha","edema","enterotox"]', '[]', '', '[{"edadDesde":2,"edadHasta":3,"diasDesde":null,"diasHasta":null,"antesServicioDesde":null,"antesServicioHasta":null,"nombre":"1.ª dosis"},{"edadDesde":null,"edadHasta":null,"diasDesde":21,"diasHasta":30,"antesServicioDesde":null,"antesServicioHasta":null,"nombre":"Refuerzo"}]', NULL, 0, NULL, 0, 'Es clave en el oriente.', 0, 1, '2026-10-25T00:00:00'),
  ('regla-rabia', 'el-reino', 'Rabia paresiante', 'rabia', '', '', '[]', '', '[]', '["rabia"]', '[]', '', '[{"edadDesde":3,"edadHasta":4,"diasDesde":null,"diasHasta":null,"antesServicioDesde":null,"antesServicioHasta":null,"nombre":"1.ª dosis"},{"edadDesde":null,"edadHasta":null,"diasDesde":30,"diasHasta":45,"antesServicioDesde":null,"antesServicioHasta":null,"nombre":"Refuerzo"}]', 365, 0, NULL, 0, 'Endémica en Santa Cruz y Beni por el murciélago vampiro (Desmodus).', 0, 1, '2026-10-25T00:00:00'),
  ('regla-brucelosis-c19', 'el-reino', 'Brucelosis cepa 19 (B19)', 'brucelosis cepa 19', 'Solo hembras (no vacunar machos)', 'Hembra', '[]', '', '[]', '["b19","cepa 19","cepa19","brucel"]', '["rb51","rb 51","rb-51"]', '', '[{"edadDesde":3,"edadHasta":8,"diasDesde":null,"diasHasta":null,"antesServicioDesde":null,"antesServicioHasta":null,"nombre":"Dosis única"}]', NULL, 0, NULL, 1, 'No vacunar machos. Identificar a las vacunadas.', 0, 1, '2026-10-25T00:00:00'),
  ('regla-brucelosis-rb51', 'el-reino', 'Brucelosis RB51', 'brucelosis RB51', 'Hembras mayores de 8 meses sin B19 ni RB51', 'Hembra', '[]', '', '["regla-brucelosis-c19"]', '["rb51","rb 51","rb-51"]', '[]', '', '[{"edadDesde":9,"edadHasta":null,"diasDesde":null,"diasHasta":null,"antesServicioDesde":null,"antesServicioHasta":null,"nombre":"Dosis única"}]', NULL, 0, NULL, 0, '', 0, 1, '2026-10-25T00:00:00'),
  ('regla-reproductiva', 'el-reino', 'Vacuna reproductiva: IBR, DVB, leptospirosis', 'la reproductiva (IBR, DVB, leptospirosis)', 'Hembras de reemplazo (nulíparas) y reproductores (vacas y toros)', '', '["Nulípara","Primípara","Multípara","Toro"]', '', '[]', '["ibr","dvb","bvd","lepto","reproductiva"]', '[]', '', '[{"edadDesde":null,"edadHasta":null,"diasDesde":null,"diasHasta":null,"antesServicioDesde":60,"antesServicioHasta":30,"nombre":"1.ª dosis (60 días antes del servicio)"},{"edadDesde":null,"edadHasta":null,"diasDesde":21,"diasHasta":35,"antesServicioDesde":null,"antesServicioHasta":null,"nombre":"2.ª dosis (30 días antes del servicio)"}]', 365, 1, 18, 0, 'La primera vez, dos dosis: a los 60 y a los 30 días antes del primer servicio. Después, refuerzo anual antes de la monta.', 0, 1, '2026-10-25T00:00:00');
