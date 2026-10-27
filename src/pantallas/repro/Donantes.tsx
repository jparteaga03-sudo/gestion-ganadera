// Donantes y aspiraciones: pasar la planilla de donantes (TRABAJOS_DONANTES) a la hoja de vida de cada donante y ver,
// por donante, cuántas veces se aspiró, los ovocitos aspirados y viables y los toros recomendados.
import { quienHizo } from './Programas.tsx';
import { useMemo, useState } from 'react';
import type { DonanteEnlazada, PlanillaDonantes } from '../../../packages/reglas/src/donantes.ts';
import { enlazarDonantes, eventosDeDonantes, leerPlanillaDonantes } from '../../../packages/reglas/src/donantes.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { datosAspiraciones } from '../../datos/convertir.ts';
import { indiceToros } from '../../datos/toros.ts';
import type { IndiceToros } from '../../datos/toros.ts';
import type { Animal, EventoRepro, Importacion } from '../../datos/tipos.ts';
import { leerLibro } from '../../importar/leerExcel.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, coincideAnimal, textoAnimal } from '../Identidad.tsx';
import { Buscador, pct } from './comun.tsx';

interface Props {
  datos: Datos;
  imp: Importacion;
  porId: Map<string, Animal>;
  recargar: () => Promise<void>;
  avisar: (a: { ok: boolean; texto: string; ruta?: string }) => void;
}

export function PestanaDonantes({ datos, imp, porId, recargar, avisar }: Props) {
  const [pasar, setPasar] = useState(false);
  const asp = useMemo(() => datos.eventos.filter((e) => e.tipo === 'aspiracion'), [datos.eventos]);
  if (!asp.length || pasar) {
    return (
      <PasarDonantes
        datos={datos} imp={imp} hayAspiraciones={asp.length > 0} volver={asp.length ? () => setPasar(false) : undefined}
        listo={async (r) => {
          await recargar();
          setPasar(false);
          avisar({
            ok: true, texto: `Aspiraciones guardadas: ${num(r.insertados)} eventos.` + (r.anulados ? ` Las ${num(r.anulados)} anteriores de la planilla quedaron anuladas.` : ''),
            ruta: r.respaldo ?? undefined,
          });
        }}
        fallo={(t) => avisar({ ok: false, texto: 'No se guardó nada (la base quedó como estaba): ' + t })}
      />
    );
  }
  return <ResumenDonantes eventos={datos.eventos} porId={porId} toros={indiceToros(datos.toros)} volverAPasar={() => setPasar(true)} />;
}

interface FilaDonante {
  id: string;
  animal: Animal | undefined;
  opus: number;
  aspirados: number;
  viables: number;
  ultima: string | null;
  empresas: string;
  recomendados: string;
  nota: string;
}

function ResumenDonantes({ eventos, porId, toros, volverAPasar }: { eventos: EventoRepro[]; porId: Map<string, Animal>; toros: IndiceToros; volverAPasar: () => void }) {
  const [q, setQ] = useState('');
  const [orden, setOrden] = useState<'viables' | 'promedio' | 'opus' | 'ultima'>('viables');
  const filas = useMemo((): FilaDonante[] => {
    const m = new Map<string, FilaDonante>();
    for (const e of eventos) {
      if (e.tipo !== 'aspiracion' && e.tipo !== 'recomendacion') continue;
      const f = m.get(e.animalId) ?? { id: e.animalId, animal: porId.get(e.animalId), opus: 0, aspirados: 0, viables: 0, ultima: null, empresas: '', recomendados: '', nota: '' };
      if (e.tipo === 'aspiracion') {
        f.opus++;
        f.aspirados += Number(e.datos.aspirados ?? 0);
        f.viables += Number(e.datos.viables ?? 0);
        if (e.fecha && (!f.ultima || e.fecha > f.ultima)) f.ultima = e.fecha;
        // quién aspiró (v0.9.17): el técnico anotado en la manga y la empresa
        for (const q of quienHizo(e).split(' · ').filter(Boolean)) if (!f.empresas.split(', ').includes(q)) f.empresas = [f.empresas, q].filter(Boolean).join(', ');
      } else {
        f.recomendados = e.resultado;
        f.nota = (/Nota en la planilla: (.*)$/.exec(e.detalle)?.[1]) ?? '';
      }
      m.set(e.animalId, f);
    }
    return [...m.values()];
  }, [eventos, porId]);
  const vis = filas
    .filter((f) => !q.trim() || (!!f.animal && coincideAnimal(f.animal, q)))
    .sort((a, b) =>
      orden === 'viables' ? b.viables - a.viables
        : orden === 'promedio' ? (b.opus ? b.viables / b.opus : 0) - (a.opus ? a.viables / a.opus : 0)
          : orden === 'opus' ? b.opus - a.opus
            : String(b.ultima ?? '').localeCompare(String(a.ultima ?? '')));
  const tot = filas.reduce((t, f) => ({ opus: t.opus + f.opus, aspirados: t.aspirados + f.aspirados, viables: t.viables + f.viables }), { opus: 0, aspirados: 0, viables: 0 });
  const conAsp = filas.filter((f) => f.opus > 0).length;
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2>Donantes y aspiraciones</h2>
          <span className="muted">Cada sesión de aspiración también está en «Trabajos», con su resumen y su Excel.</span>
        </div>
        <button className="boton chico" onClick={volverAPasar}>Volver a pasar la planilla de donantes…</button>
      </div>
      <div className="resumen-trabajo">
        <div className="tarjeta-servicio">
          <span className="etiqueta">Aspiraciones</span>
          <span className="valor-grande">{num(tot.opus)}</span>
          <div className="detalle-servicio">
            <div>De {num(conAsp)} donantes</div>
            <div><strong>{num(tot.aspirados)}</strong> ovocitos aspirados · <strong>{num(tot.viables)}</strong> viables ({pct(tot.viables, tot.aspirados)})</div>
            <div>Promedio por aspiración: {num(tot.opus ? tot.aspirados / tot.opus : 0, 1)} aspirados · {num(tot.opus ? tot.viables / tot.opus : 0, 1)} viables</div>
          </div>
        </div>
      </div>
      <div className="fila" style={{ alignItems: 'center' }}>
        <div style={{ flex: '1 1 300px', maxWidth: 460 }}><Buscador q={q} setQ={setQ} /></div>
        <label className="campo-selector fila-corta">
          <span>Ordenar por</span>
          <select value={orden} onChange={(e) => setOrden(e.currentTarget.value as typeof orden)}>
            <option value="viables">Más ovocitos viables en total</option>
            <option value="promedio">Más viables por aspiración</option>
            <option value="opus">Más aspiraciones</option>
            <option value="ultima">Aspirada más recientemente</option>
          </select>
        </label>
      </div>
      <TablaDatos<(typeof vis)[number]>
        filas={vis} clave={(f) => f.id} vacio="Ninguna donante coincide." animal={(f) => f.animal}
        columnas={[
          { titulo: 'Donante', valor: (f) => (f.animal ? textoAnimal(f.animal) : ''), celda: (f) => (f.animal ? <ChipAnimal a={f.animal} /> : '—') },
          { titulo: 'Raza', valor: (f) => (f.animal ? f.animal.raza + (f.animal.grado ? ' ' + f.animal.grado : '') : '') },
          { titulo: 'Aspiraciones', num: true, valor: (f) => f.opus || null, celda: (f) => (f.opus ? num(f.opus) : '—') },
          { titulo: 'Aspirados', num: true, valor: (f) => (f.opus ? f.aspirados : null), celda: (f) => (f.opus ? num(f.aspirados) : '—') },
          { titulo: 'Viables', num: true, valor: (f) => (f.opus ? f.viables : null), celda: (f) => <strong>{f.opus ? num(f.viables) : '—'}</strong> },
          { titulo: '% viables', num: true, valor: (f) => (f.aspirados ? Math.round((1000 * f.viables) / f.aspirados) / 10 : null), celda: (f) => (f.aspirados ? pct(f.viables, f.aspirados) : '—') },
          { titulo: 'Viables por aspiración', num: true, valor: (f) => (f.opus ? Math.round((10 * f.viables) / f.opus) / 10 : null), celda: (f) => (f.opus ? num(f.viables / f.opus, 1) : '—') },
          { titulo: 'Última', valor: (f) => f.ultima ?? '', celda: (f) => <>{f.ultima ? fmt(f.ultima) : '—'}{f.empresas && <div className="suave">Aspiró: {f.empresas}</div>}</> },
          {
            titulo: 'Toros recomendados', valor: (f) => (f.recomendados ? f.recomendados.split(' · ').map((t) => (/^Recomendaci/.test(t) ? t : toros.texto(t))).join(' · ') : ''),
            celda: (f) => <>{f.recomendados ? f.recomendados.split(' · ').map((t) => (/^Recomendaci/.test(t) ? t : toros.texto(t))).join(' · ') : '—'}{f.nota && <div className="suave">{f.nota}</div>}</>,
          },
        ]}
      />
    </div>
  );
}

function PasarDonantes({ datos, imp, hayAspiraciones, volver, listo, fallo }: {
  datos: Datos;
  imp: Importacion;
  hayAspiraciones: boolean;
  volver?: () => void;
  listo: (r: { insertados: number; anulados: number; respaldo?: string | null }) => Promise<void>;
  fallo: (t: string) => void;
}) {
  const [archivo, setArchivo] = useState('');
  const [leido, setLeido] = useState<{ p: PlanillaDonantes; e: DonanteEnlazada[] } | null>(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function elegir(f: File | undefined) {
    if (!f) return;
    setArchivo(f.name);
    setError('');
    setLeido(null);
    try {
      const p = leerPlanillaDonantes(leerLibro(await f.arrayBuffer()));
      if (!p) { setError('No encontré la hoja de aspiraciones: debe tener las columnas EID, DONANTE y «OPU dd/mm/aa» con sus ovocitos.'); return; }
      const animales = datos.animales.map((a) => ({
        clave: a.id, eid: a.eid, eid4: a.eid4, rgn: a.rgn, rgd: a.rgd, la: a.la, areteA: a.areteA, sexo: a.sexo, esDonante: a.funciones.includes('Donante'),
      }));
      setLeido({ p, e: enlazarDonantes(p, animales) });
    } catch (err) {
      setError('No se pudo leer el archivo: ' + api.textoError(err));
    }
  }

  const eventos = useMemo(() => (leido ? eventosDeDonantes(leido.p, leido.e, datos.hoy) : []), [leido, datos.hoy]);
  async function guardar() {
    if (!leido) return;
    setGuardando(true);
    try {
      const r = await api.guardarHistorial(datosAspiraciones(eventos, imp, {
        cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '',
      }));
      await listo(r);
    } catch (err) {
      fallo(api.textoError(err));
    } finally {
      setGuardando(false);
    }
  }

  const enl = leido ? leido.e.filter((x) => x.animal) : [];
  const sin = leido ? leido.e.filter((x) => !x.animal) : [];
  const avisos = leido ? leido.e.filter((x) => x.animal && x.aviso) : [];
  const porComo = (c: string) => enl.filter((x) => x.como === c).length;
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h2>{hayAspiraciones ? 'Volver a pasar la planilla de donantes' : 'Pasar las aspiraciones de tu planilla de donantes'}</h2>
        <p className="muted" style={{ margin: 0, maxWidth: 820 }}>
          Elige tu Excel de donantes (por ejemplo, TRABAJOS_DONANTES). La app lee la hoja de aspiraciones por los títulos de sus
          columnas, une cada donante con su animal por el chip y por el RGD o el Registro L.A., y guarda cada aspiración en su hoja de
          vida con los ovocitos aspirados y viables. Tu archivo no se modifica.
        </p>
      </div>
      <label className="archivo">
        <input type="file" accept=".xlsx,.xls" onChange={(e) => elegir(e.currentTarget.files?.[0])} />
        <span className="boton">Elegir el Excel de donantes…</span>
        <span className="nombre">{archivo || 'Ningún archivo elegido'}</span>
      </label>
      {error && <div className="aviso error"><span>{error}</span></div>}
      {leido && (
        <>
          <div className="rejilla">
            <div className="tarjeta dato"><span className="etiqueta">Aspiraciones (sesiones)</span><span className="valor">{num(leido.p.sesiones.length)}</span>
              <span className="detalle">Hoja «{leido.p.hoja}»</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Donantes enlazadas</span><span className="valor">{num(enl.length)} de {num(leido.e.length)}</span>
              <span className="detalle">{num(porComo('chip'))} por chip · {num(porComo('registro'))} por registro{porComo('últimos 4 del chip') ? ` · ${num(porComo('últimos 4 del chip'))} por los últimos 4` : ''}</span></div>
            <div className="tarjeta dato"><span className="etiqueta">Aspiraciones a guardar</span><span className="valor">{num(eventos.filter((x) => x.tipo === 'aspiracion').length)}</span>
              <span className="detalle">Más {num(eventos.filter((x) => x.tipo === 'recomendacion').length)} con toros recomendados</span></div>
          </div>
          <TablaDatos<{ k: number; fecha: string; empresa: string; n: number; a: number; v: number }>
            filas={leido.p.sesiones.map((se, k) => {
              const de = leido.e.filter((x) => x.animal && x.donante.aspiraciones.some((a) => a.sesion === k));
              const a = de.reduce((t, x) => t + (x.donante.aspiraciones.find((y) => y.sesion === k)?.aspirados ?? 0), 0);
              const v = de.reduce((t, x) => t + (x.donante.aspiraciones.find((y) => y.sesion === k)?.viables ?? 0), 0);
              return { k, fecha: se.fecha, empresa: se.empresa, n: de.length, a, v };
            })}
            clave={(f) => String(f.k)} sinCuenta alto="min(50vh, 480px)"
            columnas={[
              { titulo: 'Aspiración', valor: (f) => f.fecha, celda: (f) => fmt(f.fecha) },
              { titulo: 'Empresa', valor: (f) => f.empresa, celda: (f) => f.empresa || '—' },
              { titulo: 'Donantes', num: true, valor: (f) => f.n },
              { titulo: 'Ovocitos aspirados', num: true, valor: (f) => f.a },
              { titulo: 'Viables', num: true, valor: (f) => f.v, celda: (f) => <>{num(f.v)} <span className="suave">{pct(f.v, f.a)}</span></> },
            ]}
          />
          {sin.length > 0 && (
            <div className="aviso atencion">
              <strong>{num(sin.length)} {sin.length === 1 ? 'donante no se encontró' : 'donantes no se encontraron'} en tu base (sus aspiraciones no se guardan):</strong>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {sin.map((x) => <li key={x.donante.fila}>Fila {x.donante.fila}: {[x.donante.registro, x.donante.eid && 'chip ' + x.donante.eid, x.donante.nombre].filter(Boolean).join(' · ')} — {x.como} ({num(x.donante.aspiraciones.length)} aspiraciones)</li>)}
              </ul>
            </div>
          )}
          {avisos.length > 0 && (
            <details className="aviso info">
              <summary style={{ cursor: 'pointer' }}><strong>{num(avisos.length)} donantes con el chip distinto en la planilla y en tu base</strong> (se enlazaron por el registro)</summary>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {avisos.map((x) => <li key={x.donante.fila}>Fila {x.donante.fila}: {x.donante.registro} · Chip en la planilla {x.donante.eid} — {x.aviso}</li>)}
              </ul>
            </details>
          )}
          {leido.p.sinUsar.length > 0 && <div className="aviso atencion"><span>Columnas que no se entendieron (no se pasan): {leido.p.sinUsar.join(' · ')}</span></div>}
          <span className="suave">Antes de guardar se crea un respaldo.{hayAspiraciones ? ' Las aspiraciones que ya se pasaron de esta planilla se anulan (no se borran) y se reemplazan.' : ''}</span>
        </>
      )}
      <div className="fila" style={{ gap: 8 }}>
        <button className="boton primario" onClick={guardar} disabled={!leido || guardando || !eventos.length}>{guardando ? 'Guardando…' : 'Guardar las aspiraciones en la app'}</button>
        {volver && <button className="boton" onClick={volver} disabled={guardando}>Volver</button>}
      </div>
    </div>
  );
}
