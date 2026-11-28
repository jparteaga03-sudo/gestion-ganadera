import type { ReactNode } from 'react';
import { useContext, useMemo } from 'react';
import { DatosPartosCtx, eventosDeParto } from './partosHoja.ts';
import type { Celda } from '../../packages/reglas/src/texto.ts';
import { ESTADO_PENDIENTE, detallePendiente } from '../../packages/reglas/src/reproManga.ts';
import { diasEntre, hoyLocal } from '../../packages/reglas/src/texto.ts';
import { esFechaCelda, fmt } from '../../packages/reglas/src/texto.ts';
import { noAsistio, ordenarEventos, textoResultado } from '../../packages/reglas/src/historial.ts';
import type { IndiceToros } from '../datos/toros.ts';
import type { Animal, EventoRepro, EventoSanidad, EventoTrabajo, Importacion, ProductoSanitario, RegistroAsocebuBD } from '../datos/tipos.ts';
import { HojaPesos, PesosDeAnimal } from './pesajes/comun.tsx';
import { LecheDeVaca } from './leche/comun.tsx';
import { HojaSanitaria } from './sanidad/comun.tsx';
import { ChipAnimal } from './Identidad.tsx';

function Campo({ k, v }: { k: string; v: string | null | undefined }) {
  if (!v) return null;
  return (
    <>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </>
  );
}

function textoCelda(v: Celda): string {
  if (v === null || v === undefined) return '';
  if (esFechaCelda(v)) return fmt(v.f);
  return String(v);
}

interface Props {
  animal: Animal;
  alertas: string[];
  asocebu: RegistroAsocebuBD[];
  importaciones: Importacion[];
  madre: string;
  pendiente: boolean;
  cerrar: () => void;
  /** Eventos reproductivos de este animal. */
  eventos?: EventoRepro[];
  /** Para mostrar cada toro con su RGD. */
  toros?: IndiceToros;
  /** Vacunas, tratamientos y pruebas de este animal (SANIDAD). */
  sanidad?: EventoSanidad[];
  productos?: ProductoSanitario[];
  /** Pesos, condición corporal y calificaciones de este animal (PESAJES). */
  trabajos?: EventoTrabajo[];
}

const NOMBRE_TIPO: Record<string, string> = {
  preservicio: 'Pre-servicio', protocolo: 'Protocolo', inseminacion: 'Servicio', transferencia: 'Transferencia',
  diagnostico: 'Diagnóstico', control: 'Control', punto_partida: 'Inventario', aspiracion: 'Aspiración', recomendacion: 'Donante', monta: 'Monta',
  parto: 'Parto',
};

export function claseEvento(e: Pick<EventoRepro, 'tipo' | 'resultado'>): string {
  if (e.tipo === 'diagnostico' || e.tipo === 'control') {
    if (e.resultado === 'Registro imposible') return 'ev-falto';
    if (e.resultado.startsWith('Preñada')) return 'ev-prenada';
    if (e.resultado === 'Vacía') return 'ev-vacia';
  }
  if (noAsistio(e.resultado) || e.resultado === 'Se pasó') return 'ev-falto';
  if (e.resultado === 'Vino sin aplicar' || e.resultado === 'Refugada' || e.resultado === 'Descarte') return 'ev-sinaplicar';
  return 'ev-' + e.tipo;
}

/** Toro con su RGD: del catálogo o, en una inseminación anotada a mano, el RGD que se escribió. */
function toroConRgd(e: EventoRepro, toros?: IndiceToros): string {
  const delEvento = typeof e.datos?.rgdToro === 'string' ? e.datos.rgdToro : '';
  const r = (toros?.rgd(e.toro) ?? '') || delEvento;
  return e.toro.includes(' / ') && toros ? toros.texto(e.toro) : `${e.toro} (${r ? 'RGD ' + r : 'sin RGD'})`;
}

/** `accion`: algo para mostrar debajo de un evento (v0.9.22: «Anular este registro…» en los registros imposibles). */
export function HojaDeVida({ eventos: eventos0, toros, accion, animalId }: { eventos: EventoRepro[]; toros?: IndiceToros; accion?: (e: EventoRepro) => ReactNode; animalId?: string }) {
  // 27/11/2026: también cada parto con su fecha (crías del inventario y partos registrados en NACIMIENTOS)
  const dp = useContext(DatosPartosCtx);
  const id = animalId ?? eventos0[0]?.animalId;
  const eventos = useMemo(() => (dp && id ? [...eventos0, ...eventosDeParto(id, dp)] : eventos0), [eventos0, dp, id]);
  const porId = new Map(eventos.map((e) => [e.id, e]));
  const lista = ordenarEventos(eventos);
  if (!lista.length) return <p className="muted" style={{ margin: 0 }}>Sin eventos reproductivos.</p>;
  return (
    <ol className="linea-tiempo">
      {lista.map((e) => {
        const de = e.vieneDe ? porId.get(e.vieneDe) : undefined;
        return (
          <li key={e.id} className={claseEvento(e)}>
            <span className="lt-fecha">
              {e.fecha ? fmt(e.fecha) : 'sin fecha'}
              {e.fechaAprox && <small title="El Excel no tenía la fecha: se calculó"> aprox.</small>}
            </span>
            <span className="lt-punto" aria-hidden="true" />
            <div className="lt-texto">
              <div>
                <span className="lt-tipo">{NOMBRE_TIPO[e.tipo] ?? e.tipo}</span> <strong>{e.titulo}</strong>
                {e.resultado && !e.titulo.toLowerCase().includes(textoResultado(e.resultado).toLowerCase()) && <> · {textoResultado(e.resultado)}</>}
              </div>
              {e.toro && (e.tipo === 'inseminacion' || e.tipo === 'transferencia') && <div className="lt-toro">Toro: {toroConRgd(e, toros)}</div>}
              {e.detalle && <div className="muted">{e.detalle}</div>}
              {e.programa && <div className="suave">{e.programa}</div>}
              {de && <div className="lt-viene">↳ viene de: {de.titulo}{de.fecha ? ` (${fmt(de.fecha)})` : ''}</div>}
              <div className="lt-origen">{e.origen}</div>
              {accion?.(e)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function Ficha({ animal: a, alertas, asocebu, importaciones, madre, pendiente, cerrar, eventos = [], toros, sanidad = [], productos = [], trabajos = [] }: Props) {
  const regs = asocebu.filter((r) => r.animalId === a.id);
  const imp = importaciones.find((i) => i.id === a.importacionId);
  const titulos = imp?.encabezados.titulos ?? [];
  const origen = a.origen
    .map((v, i) => [(titulos[i] || `Columna ${i + 1}`).replace(/\s+/g, ' '), textoCelda(v)] as const)
    .filter(([, v]) => v !== '');
  return (
    <aside className="ficha" aria-label="Ficha del animal">
      <div className="encabezado">
        <div className="arriba">
          <div>
            <h2><ChipAnimal a={a} grande /></h2>
            <span className="muted">
              {[a.raza + (a.grado ? ` ${a.grado}` : ''), a.sexo, a.categoria].filter((x) => x).join(' · ')}
            </span>
          </div>
          <button className="cerrar" onClick={cerrar} aria-label="Cerrar ficha">×</button>
        </div>
        <div>
          <span className={'etiqueta-estado ' + (a.estado === 'Activo' ? 'activo' : 'baja')}>{a.estado}</span>{' '}
          {a.funciones.map((f) => <span key={f} className="pill">{f}</span>)}
          {pendiente && <span className="pill" style={{ background: '#fff6d6', color: '#6b4705' }}>Cambios sin guardar</span>}
        </div>
      </div>
      <div className="cuerpo">
        {alertas.length > 0 && (
          <section>
            <h3>Alertas</h3>
            <div className="alertas-ficha">{alertas.map((t) => <div key={t}>{t}</div>)}</div>
          </section>
        )}
        <section>
          <h3>Identificación</h3>
          <dl className="campos">
            <Campo k="Chip (EID)" v={a.eid} />
            <Campo k="Arete chip perdido" v={a.eid4 ? `…${a.eid4}` : ''} />
            <Campo k="Lomo (LID)" v={a.lomo} />
            <Campo k="N.º de ternero" v={a.ternero} />
          </dl>
        </section>
        <section>
          <h3>Registros</h3>
          <dl className="campos">
            <Campo k="RGN" v={a.rgn || '—'} />
            <Campo k="RGD" v={a.rgd || '—'} />
            <Campo k="Registro L.A." v={a.la || '—'} />
            <Campo k="Arete ASOCEBÚ" v={a.areteA || (a.raza === 'Girolando' ? '—' : '')} />
            <Campo k="Resultado ASOCEBÚ" v={a.resultadoAsocebu} />
          </dl>
        </section>
        <section>
          <h3>Datos</h3>
          <dl className="campos">
            <Campo k="Raza" v={a.raza + (a.mocho ? ' (mocho)' : '')} />
            <Campo k="Grado de sangre" v={a.grado} />
            <Campo k="Sexo" v={a.sexo} />
            <Campo k="Categoría" v={a.categoria} />
            <Campo k="Lote" v={a.lote} />
            <Campo k="Nacimiento" v={fmt(a.nacimiento)} />
            <Campo k="Peso al nacer" v={a.pesoNacimiento !== null && a.pesoNacimiento !== undefined ? `${String(a.pesoNacimiento).replace('.', ',')} kg` : ''} />
            <Campo k="Ternero al pie" v={a.separadoMadre ? 'Se separó de la madre al nacer' : ''} />
            <Campo k="Último trabajo" v={fmt(a.ultimoTrabajo)} />
            <Campo k="Nota" v={a.nota} />
            <Campo k="Baja" v={a.estado !== 'Activo' ? [a.bajaFecha ? fmt(a.bajaFecha) + (a.bajaFechaAprox ? ' aprox.' : '') : 'fecha sin dato', a.bajaCausa || 'causa sin dato'].join(' · ') + (a.baja ? ` (${a.baja})` : '') : a.baja} />
          </dl>
        </section>
        <section>
          <h3>Genealogía</h3>
          <dl className="campos">
            <Campo k="Madre (escrita)" v={[a.madreEid && `chip ${a.madreEid}`, a.madreLid && `lomo ${a.madreLid}`].filter(Boolean).join(' · ')} />
            <Campo k="Madre enlazada" v={madre || 'Sin madre enlazada'} />
            <Campo k="Madre donante" v={a.donante} />
            <Campo k="Padre" v={a.padre} />
          </dl>
        </section>
        {(a.estadoRepro || a.fechaServicio || a.partoProbable) && (
          <section>
            <h3>Reproducción</h3>
            <dl className="campos">
              <Campo k="Estado" v={a.estadoRepro === ESTADO_PENDIENTE ? 'PENDIENTE DE CONFIRMACIÓN' : a.estadoRepro} />
              <Campo k="Servicio" v={fmt(a.fechaServicio) + (detallePendiente(a, hoyLocal()) ? ` (hace ${diasEntre(a.fechaServicio!, hoyLocal())} días, sin diagnóstico)` : '')} />
              <Campo k="Parto probable" v={fmt(a.partoProbable)} />
            </dl>
          </section>
        )}
        <section>
          <h3>Hoja de vida reproductiva</h3>
          <HojaDeVida eventos={eventos} toros={toros} animalId={a.id} />
        </section>
        <section>
          <h3>Hoja de vida sanitaria</h3>
          <HojaSanitaria eventos={sanidad} nombre={(id, r = '') => productos.find((p) => p.id === id)?.nombre ?? (r || id)} />
        </section>
        <section>
          <h3>Pesos y condición corporal</h3>
          <PesosDeAnimal eventos={trabajos} />
          <div style={{ height: 8 }} />
          <HojaPesos eventos={trabajos.filter((e) => e.tipo !== 'leche' && e.tipo !== 'toro')} />
        </section>
        {trabajos.some((e) => e.tipo === 'leche') && (
          <section>
            <h3>Producción lechera</h3>
            <LecheDeVaca eventos={trabajos} />
          </section>
        )}
        {regs.map((r) => (
          <section key={r.id}>
            <h3>Registro ASOCEBÚ · {r.hoja}, fila {r.fila}</h3>
            <dl className="campos">
              <Campo k="Registro" v={r.registro} />
              <Campo k="Arete" v={r.arete} />
              <Campo k="Evaluación" v={r.evaluacion || r.estado} />
              <Campo k="Proporción" v={r.proporcion} />
              <Campo k="Estado del registro" v={r.estadoRegistro} />
              <Campo k="Fecha de registro" v={fmt(r.fechaRegistro)} />
              <Campo k="Padre" v={r.padre} />
              <Campo k="Madre" v={r.madre} />
              <Campo k="Receptora" v={r.receptora} />
              <Campo k="FIV" v={r.fiv} />
              <Campo k="Cambios al importar" v={r.cambios.join(' · ')} />
            </dl>
          </section>
        ))}
        {origen.length > 0 && (
          <section className="origen">
            <details>
              <summary className="muted" style={{ cursor: 'pointer' }}>Datos originales de tu Excel ({a.fila < 0 ? `MUERTES-VENTAS, fila ${-a.fila}` : `fila ${a.fila}`})</summary>
              <table>
                <tbody>
                  {origen.map(([k, v], i) => (
                    <tr key={i}><td>{k}</td><td>{v}</td></tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>
        )}
      </div>
    </aside>
  );
}
