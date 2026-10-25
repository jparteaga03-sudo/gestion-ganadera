// Trabajo de ASOCEBÚ en la manga: al pasar cada animal se ve el estado de su RGN, RGD y libro abierto y lo que le falta
// (inspección pendiente, muestra de ADN, marca de fuego, arete ASOCEBÚ en Girolando), con un formulario de listas
// desplegables para anotar la decisión del técnico (con motivo y nota), la muestra de ADN, la marca y el arete. Todo queda en los estados de ASOCEBÚ (una fila nueva por cada
// cambio, con la jornada como origen). También la vista del módulo ASOCEBÚ que muestra cómo se ve, con tus animales.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EstadoRegistro, EtapaRegistro } from '../../../packages/reglas/src/asocebu.ts';
import { BOTONES_REGISTRO, ETAPAS, ETAPA_ARETE, ETAPA_MARCA, situacionAsocebu } from '../../../packages/reglas/src/asocebu.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import * as api from '../../datos/api.ts';
import type { Equipo, EstadoAso } from '../../datos/asocebu.ts';
import { filaEstado, guardar, leerAsocebu } from '../../datos/asocebu.ts';
import { cambiosParaGuardar } from '../../datos/convertir.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import type { Ctx } from './comun.tsx';

const NOMBRE: Record<string, string> = { RGN: 'RGN', RGD: 'RGD', LA: 'L.A.' };
const MOTIVOS_ASO = ['Hernia umbilical', 'Despigmentación', 'Prognatismo', 'Falta de tipo racial', 'Defecto de aplomos', 'Testículos', 'Bajo peso para la edad', 'Sin muestra de ADN'];
const claseEstado = (e: string) => (e === 'Aceptado' ? 'bien' : e === 'Descartado' ? 'mal' : e === 'Pendiente' ? 'falta' : '');

/** Etapa que le toca revisar: la pendiente; si no, la que sigue (RGD para la adulta con RGN). */
function etapaQueToca(a: Animal, est: EstadoRegistro[]): EtapaRegistro {
  const s = situacionAsocebu(a, est);
  const p = s.etapas.find((e) => e.estado === 'Pendiente');
  if (p) return p.etapa;
  if (s.pendientes.some((x) => x.k === 'INSPECCION')) return 'RGD';
  if (a.la && !a.rgd) return 'LA';
  return a.rgn || a.rgd ? 'RGD' : 'RGN';
}

/**
 * El panel de la manga para un animal: el estado de cada etapa y un formulario compacto con listas desplegables
 * (etapa, decisión con su motivo y una nota de por qué se descartó o queda pendiente, muestra de ADN, marca de fuego y,
 * en Girolando, el arete ASOCEBÚ que se le asignó). «Guardar» anota todo lo que cambió. `estados` = los suyos.
 */
export function PanelAsocebu({ animal: a, estados, equipo, hoy, origen, alGuardar }: { animal: Animal; estados: EstadoRegistro[]; equipo: Equipo; hoy: string; origen: string; alGuardar: () => Promise<void> }) {
  const s = useMemo(() => situacionAsocebu(a, estados), [a, estados]);
  const giro = /girolando/i.test(a.raza);
  const vacio = () => ({ etapa: etapaQueToca(a, estados), decision: '', motivo: '', nota: '', adn: '', marca: false, arete: '' });
  const [f, setF] = useState(vacio);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { setF(vacio()); setMsg(null); }, [a.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (c: Partial<ReturnType<typeof vacio>>) => setF({ ...f, ...c });
  const conMotivo = f.decision === 'Descartado' || f.decision === 'Pendiente';
  const notaDe = (k: string) => [...estados].filter((e) => e.etapa === k && e.observacion).sort((x, y) => (x.fecha ?? '').localeCompare(y.fecha ?? '') || x.creadoEn.localeCompare(y.creadoEn)).pop()?.observacion ?? '';
  const hay = !!f.decision || !!f.adn || f.marca || !!f.arete.trim();

  const guardarTodo = async () => {
    if (conMotivo && !f.motivo && !f.nota.trim()) { setMsg({ ok: false, t: `Elige el motivo o escribe en la nota por qué ${f.decision === 'Descartado' ? 'se descarta' : 'queda pendiente'}.` }); return; }
    const filas: Parameters<typeof filaEstado>[0][] = [];
    const base = { animalId: a.id, fecha: hoy, origen };
    const que: string[] = [];
    if (f.decision || f.adn) {
      filas.push({ ...base, etapa: f.etapa, estado: f.decision, motivo: conMotivo ? f.motivo : '', adn: f.adn, observacion: f.nota.trim() });
      if (f.decision) que.push(`${NOMBRE[f.etapa]} ${f.decision.toLowerCase()}${conMotivo && f.motivo ? ` (${f.motivo})` : ''}`);
      if (f.adn) que.push(`ADN ${f.adn === 'Sí' ? 'tomada' : f.adn === 'No' ? 'no tomada' : 'pendiente'}`);
    }
    if (f.marca) { filas.push({ ...base, etapa: ETAPA_MARCA, estado: 'Hecha', motivo: '', adn: '', observacion: '' }); que.push('marca de fuego hecha'); }
    const arete = f.arete.trim().toUpperCase();
    if (giro && arete) { filas.push({ ...base, etapa: ETAPA_ARETE, estado: '', motivo: '', adn: '', observacion: arete }); que.push(`arete ASOCEBÚ ${arete}`); }
    if (!filas.length) return;
    setGuardando(true);
    try {
      await guardar('asocebu_manga', { insertar: { asocebu_estados: filas.map((x) => filaEstado(x, equipo)) } });
      // el arete asignado también queda en la ficha del animal (así se lo encuentra por su arete)
      if (giro && arete && arete !== a.areteA) await api.guardarCambios(cambiosParaGuardar(new Map([[a.id, a]]), new Map([[a.id, { areteA: arete }]]), [], new Set(), hoy, equipo));
      await alGuardar();
      setMsg({ ok: true, t: `Guardado: ${que.join(' · ')}.` });
      setF({ ...vacio(), etapa: f.etapa });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="manga-aso">
      <div className="aso-etapas">
        {ETAPAS.map((k) => {
          const e = s.etapas.find((x) => x.etapa === k);
          const num_ = k === 'RGN' ? a.rgn : k === 'RGD' ? a.rgd : a.la;
          return (
            <div key={k} className={'aso-etapa ' + claseEstado(e?.estado ?? '')} title={notaDe(k) || e?.motivo || ''}>
              <span className="k">{NOMBRE[k]}</span>
              <span className="v">{e?.estado || (num_ ? 'Sí' : '—')}</span>
              <span className="d">{num_ || (e?.fecha ? fmt(e.fecha) : '')}{e?.motivo ? ` · ${e.motivo}` : ''}</span>
            </div>
          );
        })}
        <div className={'aso-etapa ' + (s.adn === 'Sí' ? 'bien' : s.adn ? 'falta' : '')}><span className="k">ADN</span><span className="v">{s.adn === 'Sí' ? 'Tomada' : s.adn === 'No' ? 'Sin muestra' : s.adn || '—'}</span><span className="d">muestra</span></div>
        <div className={'aso-etapa ' + (s.marca ? 'bien' : '')}><span className="k">Marca</span><span className="v">{s.marca ? 'Hecha' : '—'}</span><span className="d">de fuego</span></div>
        {giro && <div className={'aso-etapa ' + (s.arete || a.areteA ? 'bien' : 'falta')}><span className="k">Arete</span><span className="v">{s.arete || a.areteA || 'Falta'}</span><span className="d">ASOCEBÚ</span></div>}
      </div>
      {s.pendientes.length > 0
        ? <ul className="aso-pendientes">{s.pendientes.map((p) => <li key={p.k + p.texto}>{p.texto}</li>)}</ul>
        : <span className="aso-nada">{s.ajeno ? 'Sin registro ni revisiones de ASOCEBÚ: nada que hacerle.' : 'No le falta nada de ASOCEBÚ.'}</span>}
      {notaDe(f.etapa) && <span className="suave">Nota anterior ({NOMBRE[f.etapa]}): {notaDe(f.etapa)}</span>}

      <div className="aso-form">
        <label>Etapa
          <select value={f.etapa} aria-label="Etapa ASOCEBÚ" onChange={(e) => set({ etapa: e.currentTarget.value as EtapaRegistro })}>
            {ETAPAS.map((k) => <option key={k} value={k}>{NOMBRE[k]}</option>)}
          </select>
        </label>
        <label>Decisión del técnico
          <select value={f.decision} aria-label="Decisión del técnico" className={claseEstado(f.decision)} onChange={(e) => set({ decision: e.currentTarget.value, motivo: '' })}>
            <option value="">— sin cambio —</option>
            {BOTONES_REGISTRO.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label>Muestra de ADN
          <select value={f.adn} aria-label="Muestra de ADN" onChange={(e) => set({ adn: e.currentTarget.value })}>
            <option value="">— sin cambio —</option><option value="Sí">Tomada</option><option value="No">No se tomó</option><option value="Pendiente">Pendiente</option>
          </select>
        </label>
        <label>Marca de fuego
          <select value={s.marca ? 'hecha' : f.marca ? 'hecha' : ''} disabled={s.marca} aria-label="Marca de fuego" onChange={(e) => set({ marca: e.currentTarget.value === 'hecha' })}>
            <option value="">{s.marca ? 'Ya está hecha' : '— sin hacer —'}</option><option value="hecha">Hecha hoy</option>
          </select>
        </label>
        {conMotivo && (
          <label>{f.decision === 'Descartado' ? 'Motivo del descarte' : 'Motivo de pendiente'}
            <select value={f.motivo} aria-label="Motivo ASOCEBÚ" onChange={(e) => set({ motivo: e.currentTarget.value })}>
              <option value="">— elige o escribe la nota —</option>
              {MOTIVOS_ASO.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        )}
        {giro && (
          <label>Arete ASOCEBÚ asignado
            <input value={f.arete} aria-label="Arete ASOCEBÚ asignado" placeholder={s.arete || a.areteA || 'Ej.: 1234-A'} onChange={(e) => set({ arete: e.currentTarget.value })} />
          </label>
        )}
        <label className="ancho">{conMotivo ? `Nota: por qué ${f.decision === 'Descartado' ? 'se descartó' : 'queda pendiente'}` : 'Nota (opcional)'}
          <input value={f.nota} aria-label="Nota ASOCEBÚ" placeholder={conMotivo ? 'Ej.: hernia de 3 cm, volver a revisar en la próxima visita' : 'Lo que dijo el técnico'} onChange={(e) => set({ nota: e.currentTarget.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void guardarTodo(); } }} />
        </label>
      </div>
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <button className="boton primario chico" disabled={!hay || guardando} onClick={() => void guardarTodo()}>{guardando ? 'Guardando…' : 'Guardar ASOCEBÚ'}</button>
        {msg && <span className={'campo-aviso' + (msg.ok ? ' ok' : '')} role={msg.ok ? 'status' : 'alert'}>{msg.t}</span>}
      </div>
    </div>
  );
}

/** Para la manga: carga los estados de ASOCEBÚ y muestra el panel del animal que pasa. */
export default function MangaAsocebu({ animal, datos, origen, alRevisar }: { animal: Animal; datos: Datos; origen: string; /** Marca la pasada como trabajada en ASOCEBÚ. */ alRevisar?: () => void }) {
  const [estados, setEstados] = useState<EstadoAso[]>([]);
  const cargar = useCallback(async () => { try { setEstados((await leerAsocebu()).estados); } catch { /* sin base: el panel queda vacío */ } }, []);
  useEffect(() => { void cargar(); }, [cargar]);
  const suyos = useMemo(() => estados.filter((e) => e.animalId === animal.id), [estados, animal.id]);
  return (
    <div className="destino-manga">
      <span className="etiqueta-seccion">ASOCEBÚ</span>
      <PanelAsocebu animal={animal} estados={suyos} equipo={{ cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }} hoy={datos.hoy} origen={origen} alGuardar={async () => { alRevisar?.(); await cargar(); }} />
    </div>
  );
}

/** En el módulo ASOCEBÚ: cómo se ve el trabajo en la manga, con tus animales que tienen algo pendiente. */
export function VistaMangaAsocebu({ ctx, irJornada }: { ctx: Ctx; irJornada: () => void }) {
  const porAnimal = useMemo(() => {
    const m = new Map<string, EstadoRegistro[]>();
    for (const e of ctx.aso.estados) m.set(e.animalId, [...(m.get(e.animalId) ?? []), e]);
    return m;
  }, [ctx.aso.estados]);
  const filas = useMemo(() => ctx.datos.animales
    .filter((a) => a.estado === 'Activo')
    .map((a) => ({ a, s: situacionAsocebu(a, porAnimal.get(a.id) ?? []) }))
    .filter((x) => x.s.pendientes.length > 0), [ctx.datos.animales, porAnimal]);
  const [elegido, setElegido] = useState<string | null>(null);
  const a = (elegido ? ctx.porId.get(elegido) : undefined) ?? filas[0]?.a;
  const cuenta = (...ks: string[]) => filas.filter((x) => x.s.pendientes.some((p) => ks.includes(p.k))).length;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="aviso info">
        <strong>Así se ve un trabajo de ASOCEBÚ en la manga</strong>
        <span>En JORNADA DE TRABAJO elige el tipo «ASOCEBÚ» (la inspección del técnico): al leer el chip de cada animal aparece este panel con su RGN, RGD y L.A., lo que le falta y botones grandes para anotar la decisión, la muestra de ADN y la marca de fuego. Lo que anotes aquí también se guarda.</span>
        <div><button className="boton primario chico" onClick={irJornada}>Ir a JORNADA DE TRABAJO</button></div>
      </div>
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Con algo pendiente</span><span className="valor">{num(filas.length)}</span><span className="detalle">animales activos</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Inspección</span><span className="valor">{num(cuenta('RGN', 'RGD', 'LA', 'INSPECCION'))}</span><span className="detalle">pendientes o que les toca RGD</span></div>
        <div className="tarjeta dato"><span className="etiqueta">ADN</span><span className="valor">{num(cuenta('ADN'))}</span><span className="detalle">sin muestra</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Marca y arete</span><span className="valor">{num(cuenta('MARCA', 'ARETE'))}</span><span className="detalle">{num(cuenta('MARCA'))} sin marca de fuego · {num(cuenta('ARETE'))} Girolando sin arete</span></div>
      </div>
      <div className="manga-aso-vista">
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
          <h2>Animales con algo pendiente</h2>
          <TablaDatos alto="520px" filas={filas} clave={(x) => x.a.id} alFila={(x) => setElegido(x.a.id)} filaClase={(x) => (x.a.id === a?.id ? 'fila-elegida' : '')} vacio="Ningún animal tiene nada pendiente de ASOCEBÚ." columnas={[
            { titulo: 'Animal', valor: (x) => textoAnimal(x.a), celda: (x) => <ChipAnimal a={x.a} sinLapiz /> },
            { titulo: 'Raza', valor: (x) => x.a.raza },
            { titulo: 'Categoría', valor: (x) => x.a.categoria },
            { titulo: 'Lote', valor: (x) => x.a.lote },
            { titulo: 'Le falta', valor: (x) => x.s.pendientes.map((p) => p.texto).join(' · '), celda: (x) => <span>{x.s.pendientes.map((p) => <span key={p.k} className={'pill ' + (p.k === 'ADN' || p.k === 'INSPECCION' || p.k === 'RGN' || p.k === 'RGD' || p.k === 'LA' ? 'ambar' : 'por')}>{p.texto}</span>)}</span> },
          ]} />
        </div>
        {a && (
          <div className="manga-aso-marco">
            <div className="marco-cabeza">
              <span className="etiqueta-seccion">Manga · pasa ahora</span>
              <ChipAnimal a={a} grande />
              <span className="muted">{[a.raza, a.categoria, a.lote].filter(Boolean).join(' · ')}</span>
            </div>
            <PanelAsocebu animal={a} estados={porAnimal.get(a.id) ?? []} equipo={ctx.equipo} hoy={ctx.datos.hoy} origen="ASOCEBÚ › Trabajo en la manga" alGuardar={ctx.recargarAso} />
          </div>
        )}
      </div>
    </div>
  );
}
