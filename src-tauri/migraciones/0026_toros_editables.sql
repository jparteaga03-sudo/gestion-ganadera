-- Catálogo de toros editable (pedido del dueño del 08/11/2026): de dónde salió cada toro, una nota, y «quitado» para
-- sacarlo del catálogo sin borrarlo (se puede volver a poner). Una importación nueva conserva lo que se cambió en la app.
ALTER TABLE toros ADD COLUMN origen TEXT;
ALTER TABLE toros ADD COLUMN nota TEXT;
ALTER TABLE toros ADD COLUMN quitado INTEGER NOT NULL DEFAULT 0;
