-- Versión 10 de la base: a dónde va el animal dado de baja (descartes y ventas) y los datos de la venta. Del Excel, el
-- destino sale del texto de la causa («…DESTINADO PARA CONSUMO INTERNO»); desde la 0.6 también al dar de baja en la app.
ALTER TABLE animales ADD COLUMN baja_destino TEXT;     -- Matadero, Consumo interno, Venta en pie (vacío = sin especificar)
ALTER TABLE animales ADD COLUMN baja_comprador TEXT;
ALTER TABLE animales ADD COLUMN baja_peso REAL;        -- kg
ALTER TABLE animales ADD COLUMN baja_precio REAL;      -- Bs
