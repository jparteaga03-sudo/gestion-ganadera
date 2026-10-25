-- Carimbo: año de nacimiento del animal (el que lleva marcado). Se llena con el año de la fecha de nacimiento al
-- importar (o de la columna CARIMBO si el Excel la trae) y se puede escribir a mano en las adultas sin fecha.
ALTER TABLE animales ADD COLUMN carimbo INTEGER;
UPDATE animales SET carimbo = CAST(substr(nacimiento, 1, 4) AS INTEGER) WHERE carimbo IS NULL AND nacimiento GLOB '[12][0-9][0-9][0-9]-*';
