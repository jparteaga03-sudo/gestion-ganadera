// Piezas comunes de REPRODUCCIÓN: buscador, porcentajes, fechas y cómo se muestra la asistencia.
import { NO_ASISTIO, REFUGADA, SE_PASO, SIN_APLICAR, TRABAJADA, noAsistio } from '../../../packages/reglas/src/historial.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';

export const pct = (n: number, d: number) => (d ? num((100 * n) / d) + ' %' : '—');
export const rango = (desde: string | null, hasta: string | null) =>
  !desde ? 'sin fecha' : desde === hasta || !hasta ? fmt(desde) : `${fmt(desde)} al ${fmt(hasta)}`;
export const descripcionAnimal = (a: Animal) =>
  [a.raza + (a.grado ? ` ${a.grado}` : ''), a.categoria, a.lote && `lote ${a.lote}`].filter(Boolean).join(' · ');

export const AYUDA_BUSCAR = 'Buscar: chip, últimos 4, registro (L.A., RGD o RGN), N.º de ternero o lomo';
export const AYUDA_SE_PASO = 'Era del trabajo y vino, pero se escapó de la manga sin trabajarse';

/** Texto corto de la asistencia de un animal en un día (FALTÓ y PENDIENTE se ven como «No asistió»). */
export function textoAsistencia(r: string): string {
  if (noAsistio(r)) return NO_ASISTIO;
  return ({ [TRABAJADA]: '✔', [SIN_APLICAR]: 'Asistencia', [REFUGADA]: 'Refugada', [SE_PASO]: 'Se pasó' } as Record<string, string>)[r] ?? r;
}
/** Era del trabajo y no se trabajó: no asistió o vino y se escapó de la manga («se pasó»). */
export const noSeTrabajo = (r: string) => noAsistio(r) || r === SE_PASO;
export const claseAsis = (r: string) => (r === TRABAJADA ? 'ok' : noSeTrabajo(r) ? 'falta' : r ? 'gris' : '');

export function Buscador({ q, setQ, placeholder = AYUDA_BUSCAR, autoFocus = false }: {
  q: string; setQ: (q: string) => void; placeholder?: string; autoFocus?: boolean;
}) {
  return (
    <div className="buscador">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => setQ(e.currentTarget.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }}
        placeholder={placeholder}
        aria-label="Buscar animal"
      />
    </div>
  );
}
