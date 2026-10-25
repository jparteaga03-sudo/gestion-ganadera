// El lápiz de cada lista: abre la edición del animal (datos y alertas). Lo da App; si no hay, no se muestra el lápiz.
import { createContext } from 'react';

/** `modo` «baja» abre directo el formulario para dar de baja (muerte, venta o descarte). */
export const EditorAnimal = createContext<((animalId: string, modo?: 'baja') => void) | null>(null);
