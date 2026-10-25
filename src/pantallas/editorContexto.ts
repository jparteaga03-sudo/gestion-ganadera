// El lápiz de cada lista: abre la edición del animal (datos y alertas). Lo da App; si no hay, no se muestra el lápiz.
import { createContext } from 'react';

/** `modo` abre directo el formulario para dar de baja: «baja» (descarte), «venta» o «muerte». */
export type ModoEditor = 'baja' | 'venta' | 'muerte';
export const EditorAnimal = createContext<((animalId: string, modo?: ModoEditor) => void) | null>(null);
