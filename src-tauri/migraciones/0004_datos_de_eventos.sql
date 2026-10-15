-- Versión 4 de la base: los números de cada evento reproductivo como JSON (por ejemplo, ovocitos aspirados y viables
-- de una aspiración). El RGD de los toros ya tenía su columna (toros.rgd) desde la versión 1; desde ahora se anota
-- en la app y una importación nueva lo conserva.
ALTER TABLE eventos_repro ADD COLUMN datos TEXT;
