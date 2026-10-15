// Estado de edición de una planilla con deshacer y rehacer (las operaciones están en operaciones.ts).
import { useCallback, useMemo, useState } from 'react';
import type { Edicion } from './operaciones.ts';
import { edicionVacia } from './operaciones.ts';

export * from './operaciones.ts';

/** Estado de edición con historial (hasta 60 pasos) para deshacer y rehacer. */
export function useEdicion<F extends { id: string }>() {
  const [hist, setHist] = useState<{ pila: Edicion<F>[]; pos: number }>({ pila: [edicionVacia<F>()], pos: 0 });
  const ed = hist.pila[hist.pos];
  const empujar = useCallback((f: (actual: Edicion<F>) => Edicion<F>) => {
    setHist((h) => {
      const nueva = f(h.pila[h.pos]);
      const pila = [...h.pila.slice(0, h.pos + 1), nueva].slice(-60);
      return { pila, pos: pila.length - 1 };
    });
  }, []);
  const api = useMemo(
    () => ({
      empujar,
      deshacer: () => setHist((h) => ({ ...h, pos: Math.max(0, h.pos - 1) })),
      rehacer: () => setHist((h) => ({ ...h, pos: Math.min(h.pila.length - 1, h.pos + 1) })),
      reiniciar: () => setHist({ pila: [edicionVacia<F>()], pos: 0 }),
    }),
    [empujar],
  );
  return { ed, puedeDeshacer: hist.pos > 0, puedeRehacer: hist.pos < hist.pila.length - 1, ...api };
}
