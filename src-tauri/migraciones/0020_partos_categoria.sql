-- Versión de la base: categoría de la madre antes y después de cada parto registrado en la app (Nulípara → Primípara
-- → Multípara, de ahora en adelante). Al anular el parto, la madre vuelve a la categoría que tenía.
ALTER TABLE partos ADD COLUMN categoria_antes TEXT;
ALTER TABLE partos ADD COLUMN categoria_despues TEXT;
