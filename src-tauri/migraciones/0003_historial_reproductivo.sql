-- Versión 3 de la base: hoja de vida reproductiva y registro de ASOCEBÚ en RGN y RGD.

-- Cada evento reproductivo de un animal (servicio, diagnóstico, control, punto de partida…).
-- Los del Excel se crean al pasar el historial; los de las jornadas de trabajo llegarán en la versión 0.4.
CREATE TABLE eventos_repro (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  animal_id TEXT NOT NULL REFERENCES animales(id),
  importacion_id TEXT REFERENCES importaciones(id),
  fecha TEXT,                               -- aaaa-mm-dd
  fecha_aprox INTEGER NOT NULL DEFAULT 0,   -- 1 = calculada (el Excel no la tenía)
  tipo TEXT NOT NULL,                       -- preservicio, protocolo, inseminacion, transferencia, diagnostico, control, punto_partida
  titulo TEXT NOT NULL,
  resultado TEXT,
  toro TEXT,
  donante TEXT,
  donante_id TEXT,
  sexo_feto TEXT,
  raza_esperada TEXT,
  empresa TEXT,
  programa TEXT,
  detalle TEXT,
  viene_de TEXT,                            -- evento del que sale (el servicio de un diagnóstico)
  origen TEXT,                              -- de dónde salió: «Excel · IATFNo.4(2026) · Inseminacion19/03/26 (columna AU)»
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX eventos_repro_animal ON eventos_repro(animal_id, fecha);
CREATE INDEX eventos_repro_importacion ON eventos_repro(importacion_id);

-- El registro de ASOCEBÚ va tanto en RGN como en RGD (decisión del 14/10/2026).
-- Se completa el RGD vacío de los animales que tienen registro en ASOCEBÚ; cada cambio queda en la auditoría.
INSERT INTO auditoria (fecha, accion, tabla, registro_id, detalle)
SELECT strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime'), 'editar', 'animales', a.id,
       json_object(
         'motivo', 'El registro de ASOCEBÚ va tanto en RGN como en RGD (actualización a la versión 0.3)',
         'antes', json_object('rgd', a.rgd),
         'despues', json_object('rgd', (SELECT r.registro FROM registros_asocebu r
                                         WHERE r.animal_id = a.id AND r.anulado = 0 AND COALESCE(r.registro, '') <> ''
                                         ORDER BY r.fila LIMIT 1)))
FROM animales a
WHERE a.anulado = 0 AND COALESCE(a.rgd, '') = ''
  AND EXISTS (SELECT 1 FROM registros_asocebu r WHERE r.animal_id = a.id AND r.anulado = 0 AND COALESCE(r.registro, '') <> '');

UPDATE animales
SET rgd = (SELECT r.registro FROM registros_asocebu r
           WHERE r.animal_id = animales.id AND r.anulado = 0 AND COALESCE(r.registro, '') <> ''
           ORDER BY r.fila LIMIT 1),
    modificado_en = strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime')
WHERE anulado = 0 AND COALESCE(rgd, '') = ''
  AND EXISTS (SELECT 1 FROM registros_asocebu r WHERE r.animal_id = animales.id AND r.anulado = 0 AND COALESCE(r.registro, '') <> '');
