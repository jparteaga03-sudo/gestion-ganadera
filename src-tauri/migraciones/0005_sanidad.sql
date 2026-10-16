-- Versión 5 de la base: SANIDAD (vacunas, desparasitaciones, vitaminas o minerales, tratamientos y pruebas).
-- Los productos no dependen de una importación (una importación nueva no los anula): su dosis y su retiro de leche y
-- de carne se anotan en la app. Los eventos sanitarios del Excel se pasan desde SANIDAD con lo elegido para cada columna;
-- desde la jornada de trabajo se agregarán los de la manga y los trabajos aislados.

CREATE TABLE productos_sanitarios (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  clave TEXT NOT NULL,                      -- VAC-RABIA, DESP-IVERMECTINA… (una sola vez cada una)
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL,                       -- Vacuna, Desparasitación, Vitamina o mineral, Tratamiento, Prueba
  laboratorio TEXT,
  dosis TEXT,
  retiro_leche INTEGER,                     -- días; NULL = falta anotarlo; 0 = no tiene
  retiro_carne INTEGER,
  nota TEXT,
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX productos_sanitarios_clave ON productos_sanitarios(clave);

-- Cada aplicación, tratamiento o prueba de un animal.
CREATE TABLE eventos_sanidad (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  animal_id TEXT NOT NULL REFERENCES animales(id),
  importacion_id TEXT REFERENCES importaciones(id),
  producto_id TEXT REFERENCES productos_sanitarios(id),
  fecha TEXT,                               -- aaaa-mm-dd
  fecha_aprox INTEGER NOT NULL DEFAULT 0,   -- 1 = calculada (el Excel solo decía el mes, o faltaba la fecha de trabajo)
  tipo TEXT NOT NULL,                       -- aplicacion, tratamiento, prueba
  producto TEXT NOT NULL,                   -- nombre del producto o de la prueba ese día
  trabajo TEXT,                             -- «Jornada sanitaria · junio 2026», «Muestreo de brucelosis · junio 2026»…
  resultado TEXT,                           -- prueba: Negativo, Positivo, Sospechoso o Sin resultado
  motivo TEXT,                              -- tratamiento: leptospirosis, piroplasmosis…
  dosis TEXT,
  repetir_dias INTEGER,                     -- cuándo volver a aplicar (días); -1 = una sola vez; NULL = sin recordatorio
  detalle TEXT,
  origen TEXT,                              -- de dónde salió: «Excel · INVENTARIO GENERAL · IVERMECTINA (columna CQ)»
  datos TEXT,                               -- JSON
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX eventos_sanidad_animal ON eventos_sanidad(animal_id, fecha);
CREATE INDEX eventos_sanidad_trabajo ON eventos_sanidad(trabajo, producto_id);
CREATE INDEX eventos_sanidad_importacion ON eventos_sanidad(importacion_id);
