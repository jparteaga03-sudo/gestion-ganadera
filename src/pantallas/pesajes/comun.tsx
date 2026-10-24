// Piezas comunes de PESAJES: índice de animales y datos de trabajos, la hoja de pesos de un animal (también va en la
// ficha) y los textos de cada tipo de dato.
import type { EventoTrabajoResumen } from '../../../packages/reglas/src/pesajes.ts';
import { gananciaDiaria, pesosDe, ultimoPeso } from '../../../packages/reglas/src/pesajes.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal, EventoTrabajo } from '../../datos/tipos.ts';
import { num } from '../../util.ts';

export interface IndicePesos {
  porId: Map<string, Animal>;
  /** Datos con lo mínimo para los resúmenes. */
  resumen: (EventoTrabajoResumen & { e: EventoTrabajo })[];
  porAnimal: Map<string, EventoTrabajo[]>;
  /** Sigue en el hato: existe y no tiene baja. */
  esActual: (animalId: string) => boolean;
}

export function indicePesos(datos: Datos): IndicePesos {
  const porId = new Map(datos.animales.map((a) => [a.id, a]));
  const porAnimal = new Map<string, EventoTrabajo[]>();
  for (const e of datos.trabajos) porAnimal.set(e.animalId, [...(porAnimal.get(e.animalId) ?? []), e]);
  return {
    porId, porAnimal,
    resumen: datos.trabajos.map((e) => ({ id: e.id, animal: e.animalId, fecha: e.fecha, fechaAprox: e.fechaAprox, tipo: e.tipo, trabajo: e.trabajo, valor: e.valor, texto: e.texto, resultado: e.resultado, e })),
    esActual: (id) => { const a = porId.get(id); return !!a && !conBaja(a); },
  };
}

export const TIPO_DATO: Record<string, string> = { peso: 'Peso', cc: 'Condición corporal', calificacion: 'Calificación', asistencia: 'Asistencia' };

export const fechaTxt = (f: string | null, aprox: boolean) => (f ? fmt(f) + (aprox ? ' aprox.' : '') : 'sin fecha');

/** «412 kg» · «3,2» · «Buena» · «Vino sin pesarse». */
export function valorTxt(e: Pick<EventoTrabajo, 'tipo' | 'valor' | 'texto' | 'resultado'>): string {
  if (e.tipo === 'peso') return e.valor === null ? '' : `${num(e.valor, 1).replace(',0', '')} kg`;
  if (e.tipo === 'cc') return e.valor === null ? '' : num(e.valor, 1).replace(',0', '');
  if (e.tipo === 'calificacion') return e.texto + (e.resultado === 'Refugada' ? ' · refugada' : e.resultado === 'Descarte' ? ' · candidata a descarte' : '');
  return e.resultado || 'Vino';
}

/** Ganancia diaria como texto: «+0,36 kg/día». */
export const gananciaTxt = (g: number | null) => (g === null ? '' : `${g >= 0 ? '+' : ''}${num(g, 2)} kg/día`);

const claseDato = (e: EventoTrabajo) =>
  e.tipo === 'calificacion' ? (e.resultado === 'Refugada' || e.resultado === 'Descarte' ? 'ev-sinaplicar' : 'ev-preservicio')
    : e.tipo === 'asistencia' ? (e.resultado === 'Se pasó' ? 'ev-falto' : 'ev-sinaplicar') : e.tipo === 'cc' ? 'ev-san-aplicacion' : 'ev-san-negativo';

/** Último peso de un animal, con la ganancia diaria desde el anterior. */
export function textoUltimoPeso(evs: EventoTrabajo[]): string {
  const u = ultimoPeso(evs.map((e) => ({ ...e, animal: e.animalId })));
  if (!u) return '';
  return `${valorTxt({ tipo: 'peso', valor: u.ultimo.valor, texto: '', resultado: '' })} · ${fechaTxt(u.ultimo.fecha, u.ultimo.aprox)}` +
    (u.anterior ? ` · ${gananciaTxt(u.ganancia)} desde el ${fmt(u.anterior.fecha)} (${num(u.anterior.valor)} kg)` : '');
}

/** Hoja de pesos de un animal: lo más nuevo arriba, cada peso con su ganancia diaria desde el anterior. */
export function HojaPesos({ eventos }: { eventos: EventoTrabajo[] }) {
  const lista = [...eventos].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? '') || a.tipo.localeCompare(b.tipo));
  if (!lista.length) return <p className="muted" style={{ margin: 0 }}>Sin pesos, condición corporal ni calificaciones anotadas.</p>;
  const pesos = pesosDe(eventos.map((e) => ({ ...e, animal: e.animalId })));
  const ganancia = (e: EventoTrabajo): string => {
    if (e.tipo !== 'peso' || !e.fecha || e.valor === null) return '';
    const k = pesos.findIndex((p) => p.fecha === e.fecha && p.valor === e.valor);
    if (k <= 0) return '';
    return gananciaTxt(gananciaDiaria(pesos[k - 1], pesos[k]));
  };
  return (
    <ol className="linea-tiempo">
      {lista.map((e) => (
        <li key={e.id} className={claseDato(e)}>
          <span className="lt-fecha">
            {e.fecha ? fmt(e.fecha) : 'sin fecha'}
            {e.fechaAprox && <small title="El Excel no tenía la fecha exacta: se calculó"> aprox.</small>}
          </span>
          <span className="lt-punto" aria-hidden="true" />
          <div className="lt-texto">
            <div>
              <span className="lt-tipo">{TIPO_DATO[e.tipo] ?? e.tipo}</span> <strong>{valorTxt(e)}</strong>
              {ganancia(e) && <> · <span className="suave">{ganancia(e)}</span></>}
              {e.nota && <> · {e.nota}</>}
            </div>
            {e.trabajo && <div className="suave">{e.trabajo}</div>}
            <div className="lt-origen">{e.origen}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}
