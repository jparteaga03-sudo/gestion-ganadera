-- Tipo de semen del toro asignado a cada animal de una campaña (pedido del dueño del 06/11/2026): Convencional o
-- Sexado; vacío = no se anotó.
ALTER TABLE campana_animales ADD COLUMN semen TEXT NOT NULL DEFAULT '';
