// Filtro de PRODUCCIÓN LECHERA (vale para todos los submódulos): rango de fechas (atajos o desde/hasta) y trabajos
// específicos (cada control del Excel y cada jornada «Control lechero» de la manga). Se pueden combinar.
import type { FiltroLeche } from '../../../packages/reglas/src/leche.ts';
import type { Fecha } from '../../../packages/reglas/src/texto.ts';
import { fmt, sumarDias } from '../../../packages/reglas/src/texto.ts';
import { num } from '../../util.ts';

export const SIN_FILTRO: FiltroLeche = { desde: null, hasta: null, trabajos: [] };

const ATAJOS: [string, string][] = [['todo', 'Todas las fechas'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días'], ['180', 'Últimos 6 meses'], ['365', 'Último año'], ['anio', 'Este año'], ['otro', 'Elegir fechas…']];

function atajoDe(f: FiltroLeche, hoy: Fecha): string {
  if (!f.desde && !f.hasta) return 'todo';
  if (f.hasta === null && f.desde === `${hoy.slice(0, 4)}-01-01`) return 'anio';
  for (const n of ['30', '90', '180', '365']) if (f.hasta === null && f.desde === sumarDias(hoy, -Number(n))) return n;
  return 'otro';
}

export function hayFiltro(f: FiltroLeche) {
  return !!(f.desde || f.hasta || f.trabajos.length);
}

export function textoFiltro(f: FiltroLeche): string {
  const r = f.desde && f.hasta ? `del ${fmt(f.desde)} al ${fmt(f.hasta)}` : f.desde ? `desde el ${fmt(f.desde)}` : f.hasta ? `hasta el ${fmt(f.hasta)}` : '';
  const t = f.trabajos.length ? `${num(f.trabajos.length)} ${f.trabajos.length === 1 ? 'trabajo' : 'trabajos'}` : '';
  return [r, t].filter(Boolean).join(' · ') || 'todos los controles';
}

export interface OpcionTrabajo {
  t: string;
  fecha: Fecha | null;
  n: number;
}

/** Barra de filtros: atajo de fechas, desde/hasta y trabajos (se agregan uno por uno y se quitan con ×). */
export function BarraFiltro({ f, setF, opciones, hoy, controles }: { f: FiltroLeche; setF: (f: FiltroLeche) => void; opciones: OpcionTrabajo[]; hoy: Fecha; controles: number }) {
  const atajo = atajoDe(f, hoy);
  const elegirAtajo = (k: string) => {
    if (k === 'todo') setF({ ...f, desde: null, hasta: null });
    else if (k === 'anio') setF({ ...f, desde: `${hoy.slice(0, 4)}-01-01`, hasta: null });
    else if (k === 'otro') setF({ ...f, desde: f.desde ?? sumarDias(hoy, -90), hasta: f.hasta ?? hoy });
    else setF({ ...f, desde: sumarDias(hoy, -Number(k)), hasta: null });
  };
  const libres = opciones.filter((o) => !f.trabajos.includes(o.t));
  return (
    <div className="caja-formulario filtro-leche">
      <div className="fila" style={{ gap: 12, alignItems: 'flex-end' }}>
        <label className="campo-selector fila-corta">Fechas
          <select aria-label="Rango de fechas" value={atajo} onChange={(e) => elegirAtajo(e.currentTarget.value)}>
            {ATAJOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </label>
        {atajo === 'otro' && (
          <>
            <label className="campo-selector fila-corta">Desde
              <input type="date" aria-label="Desde" value={f.desde ?? ''} onChange={(e) => setF({ ...f, desde: e.currentTarget.value || null })} style={{ height: 36 }} />
            </label>
            <label className="campo-selector fila-corta">Hasta
              <input type="date" aria-label="Hasta" value={f.hasta ?? ''} onChange={(e) => setF({ ...f, hasta: e.currentTarget.value || null })} style={{ height: 36 }} />
            </label>
          </>
        )}
        <label className="campo-selector fila-corta">Trabajos
          <select aria-label="Agregar trabajo" value="" onChange={(e) => { const t = e.currentTarget.value; if (t) setF({ ...f, trabajos: [...f.trabajos, t] }); }}>
            <option value="">{f.trabajos.length ? 'Agregar otro trabajo…' : 'Todos los trabajos'}</option>
            {libres.map((o) => <option key={o.t} value={o.t}>{o.t}{o.n ? ` (${num(o.n)} vacas)` : ' (sin datos todavía)'}</option>)}
          </select>
        </label>
        {hayFiltro(f) && <button className="boton chico" onClick={() => setF(SIN_FILTRO)}>Quitar filtros</button>}
        <span className="suave" style={{ alignSelf: 'center', marginLeft: 'auto' }}>{num(controles)} {controles === 1 ? 'control' : 'controles'} en el filtro · {textoFiltro(f)}</span>
      </div>
      {f.trabajos.length > 0 && (
        <div className="fila" style={{ gap: 6 }}>
          {f.trabajos.map((t) => (
            <button key={t} className="pildora azul" style={{ border: 0, cursor: 'pointer' }} onClick={() => setF({ ...f, trabajos: f.trabajos.filter((x) => x !== t) })} aria-label={`Quitar ${t}`}>
              <span className="t">{t} ×</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
