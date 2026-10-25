// «‹ Volver» de la cabecera con submódulos (v0.9.4): un submódulo abierto (CabeceraSub) se registra aquí mientras se
// ve; Volver lo cierra y deja al usuario en la cuadrícula de submódulos de su módulo, en vez de ir a la pantalla
// anterior (INICIO). Sin submódulo abierto, Volver hace lo de siempre.
import { createContext, useContext, useEffect, useRef } from 'react';

export type RegistrarVolver = (f: () => void) => () => void;
export const VolverLocal = createContext<RegistrarVolver | null>(null);

/** Mientras el componente está a la vista, «‹ Volver» llama a `volver` (el último registrado gana). */
export function useVolverLocal(volver: (() => void) | undefined) {
  const registrar = useContext(VolverLocal);
  const ref = useRef(volver);
  ref.current = volver;
  useEffect(() => {
    if (!registrar || !ref.current) return;
    return registrar(() => ref.current?.());
  }, [registrar]);
}

/** Aviso de «guardado» para toda la app: el api lo dispara después de cada guardado que salió bien. */
export const EVENTO_GUARDADO = 'app-guardado';
