-- Versión 7 de la base: la baja de cada animal con fecha y causa (de MUERTES-VENTAS al importar; desde la 0.5 también
-- al dar de baja en la app). Los animales que solo figuran en MUERTES-VENTAS entran a la app con fila_excel negativa
-- (−3 = fila 3 de esa hoja) y sin celdas de origen.
ALTER TABLE animales ADD COLUMN baja_fecha TEXT;                           -- aaaa-mm-dd
ALTER TABLE animales ADD COLUMN baja_fecha_aprox INTEGER NOT NULL DEFAULT 0; -- 1 = solo decía el mes
ALTER TABLE animales ADD COLUMN baja_causa TEXT;
