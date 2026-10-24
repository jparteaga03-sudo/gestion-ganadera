// El lápiz de cada lista: abre la edición del animal (datos y alertas). Lo da App; si no hay, no se muestra el lápiz.
import { createContext } from 'react';

export const EditorAnimal = createContext<((animalId: string) => void) | null>(null);
