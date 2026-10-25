-- Versión 13 de la base: NACIMIENTOS. El peso al nacer de cada animal (de la columna PESO AL NACIMIENTO o al registrar
-- el parto), si la cría se separó de la madre al nacer (la madre va a lechería: no tiene ternero al pie) y cada parto
-- registrado en la app (madre, fecha, tipo, crías, al pie o separado, padre y método). Una importación nueva no anula
-- los partos: se vuelven a enlazar con la madre nueva.
ALTER TABLE animales ADD COLUMN peso_nacimiento REAL;                       -- kg
ALTER TABLE animales ADD COLUMN separado_madre INTEGER NOT NULL DEFAULT 0;  -- 1 = se separó de la madre al nacer
CREATE TABLE partos (
  id TEXT PRIMARY KEY,
  cabana_id TEXT NOT NULL,
  madre_id TEXT NOT NULL REFERENCES animales(id),
  fecha TEXT NOT NULL,                      -- aaaa-mm-dd
  tipo TEXT NOT NULL,                       -- Normal, Asistido (distócico), Cesárea, Aborto, Mortinato, Mellizos
  crias TEXT NOT NULL,                      -- JSON: [{animalId, ternero, eid, sexo, peso, viva, raza}]
  al_pie INTEGER NOT NULL DEFAULT 1,        -- 1 = las crías quedan al pie de la madre
  separado INTEGER NOT NULL DEFAULT 0,      -- 1 = se separaron (la madre va a lechería)
  padre TEXT,
  metodo TEXT,                              -- IA, MN, TE, FIV o vacío
  donante TEXT,
  nota TEXT,
  creado_en TEXT NOT NULL,
  creado_por TEXT,
  dispositivo_id TEXT,
  modificado_en TEXT,
  anulado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX partos_madre ON partos(madre_id);
CREATE INDEX partos_fecha ON partos(fecha);
