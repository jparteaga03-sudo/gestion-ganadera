// Trabajo de ASOCEBÚ en la manga: al pasar cada animal se ve el estado de su RGN, RGD y libro abierto y lo que le falta
// (inspección pendiente, muestra de ADN, marca de fuego, arete ASOCEBÚ en Girolando), con botones grandes para anotar la
// decisión del técnico, la muestra de ADN y la marca. Todo queda en los estados de ASOCEBÚ (una fila nueva por cada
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

/** El panel de la manga para un animal. `estados` = los suyos; `alGuardar` recarga. */
export function PanelAsocebu({ animal: a, estados, equipo, hoy, origen, alGuardar }: { animal: Animal; estados: EstadoRegistro[]; equipo: Equipo; hoy: string; origen: string; alGuardar: () => Promise<void> }) {
  const s = useMemo(() => situacionAsocebu(a, estados), [a, estados]);
  const [etapa, setEtapa] = useState<EtapaRegistro>(() => etapaQueToca(a, estados));
  const [motivo, setMotivo] = useState<{ estado: string; t: string } | null>(null);
  const [arete, setArete] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => { setEtapa(etapaQueToca(a, estados)); setMotivo(null); setArete(''); setMsg(null); }, [a.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const actual = s.etapas.find((e) => e.etapa === etapa);
  const anotar = async (fila: Omit<EstadoRegistro, 'animalId' | 'creadoEn' | 'origen' | 'fecha'>, que: string) => {
    try {
      await guardar('asocebu_manga', { insertar: { asocebu_estados: [filaEstado({ animalId: a.id, fecha: hoy, origen, ...fila }, equipo)] } });
      await alGuardar();
      setMsg({ ok: true, t: `Guardado: ${que}.` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    }
  };
  const decidir = (estado: string) => {
    if (estado === 'Aceptado') { setMotivo(null); void anotar({ etapa, estado, motivo: '', adn: '', observacion: '' }, `${NOMBRE[etapa]} aceptado`); return; }
    setMotivo({ estado, t: '' });
  };
  const confirmarMotivo = () => {
    if (!motivo) return;
    if (!motivo.t.trim()) { setMsg({ ok: false, t: 'Escribe el motivo o toca uno.' }); return; }
    void anotar({ etapa, estado: motivo.estado, motivo: motivo.t.trim(), adn: '', observacion: '' }, `${NOMBRE[etapa]} ${motivo.estado.toLowerCase()} (${motivo.t.trim()})`);
    setMotivo(null);
  };
  return (
    <div className="manga-aso">
      <div className="aso-etapas">
        {ETAPAS.map((k) => {
          const e = s.etapas.find((x) => x.etapa === k);
          const num_ = k === 'RGN' ? a.rgn : k === 'RGD' ? a.rgd : a.la;
          return (
            <div key={k} className={'aso-etapa ' + claseEstado(e?.estado ?? '')}>
              <span className="k">{NOMBRE[k]}</span>
              <span className="v">{e?.estado || (num_ ? 'Sí' : '—')}</span>
              <span className="d">{num_ || (e?.fecha ? fmt(e.fecha) : '')}{e?.motivo ? ` · ${e.motivo}` : ''}</span>
            </div>
          );
        })}
        <div className={'aso-etapa ' + (s.adn === 'Sí' ? 'bien' : s.adn ? 'falta' : '')}><span className="k">ADN</span><span className="v">{s.adn === 'Sí' ? 'Tomada' : s.adn === 'No' ? 'Sin muestra' : s.adn || '—'}</span><span className="d">muestra</span></div>
        <div className={'aso-etapa ' + (s.marca ? 'bien' : '')}><span className="k">Marca</span><span className="v">{s.marca ? 'Hecha' : '—'}</span><span className="d">de fuego</span></div>
        {/girolando/i.test(a.raza) && <div className={'aso-etapa ' + (s.arete ? 'bien' : 'falta')}><span className="k">Arete</span><span className="v">{s.arete || 'Falta'}</span><span className="d">ASOCEBÚ</span></div>}
      </div>
      {s.pendientes.length > 0
        ? <ul className="aso-pendientes">{s.pendientes.map((p) => <li key={p.k + p.texto}>{p.texto}</li>)}</ul>
        : <span className="aso-nada">{s.ajeno ? 'Sin registro ni revisiones de ASOCEBÚ: nada que hacerle.' : 'No le falta nada de ASOCEBÚ.'}</span>}
      <div className="aso-bloque">
        <span className="etiqueta-seccion">Decisión del técnico</span>
        <div className="lotes-elegir">{ETAPAS.map((k) => <button key={k} className={etapa === k ? 'on' : ''} onClick={() => { setEtapa(k); setMotivo(null); }}>{NOMBRE[k]}</button>)}</div>
        <div className="aso-botones">
          {BOTONES_REGISTRO.map((x) => (
            <button key={x} className={'aso-grande ' + claseEstado(x) + (actual?.estado === x ? ' on' : '')} aria-pressed={actual?.estado === x} onClick={() => decidir(x)}>
              {x === 'Aceptado' ? '✓ Aceptado' : x === 'Descartado' ? '✕ Descartado' : '… Pendiente'}
            </button>
          ))}
        </div>
        {motivo && (
          <div className="form-notrab">
            <span className="titulo">{motivo.estado === 'Descartado' ? 'Motivo del descarte' : 'Por qué queda pendiente'} ({NOMBRE[etapa]})</span>
            <div className="chips-motivo">{MOTIVOS_ASO.map((m) => <button key={m} className={motivo.t === m ? 'on' : ''} onClick={() => setMotivo({ ...motivo, t: m })}>{m}</button>)}</div>
            <input type="text" autoFocus value={motivo.t} aria-label="Motivo ASOCEBÚ" placeholder="Escribe el motivo o toca uno de arriba" onChange={(e) => setMotivo({ ...motivo, t: e.currentTarget.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmarMotivo(); } }} />
            <div className="acciones">
              <button className="principal" onClick={confirmarMotivo}>{motivo.estado === 'Descartado' ? 'Descartar' : 'Dejar pendiente'}</button>
              <button className="boton" onClick={() => setMotivo(null)}>Cancelar</button>
            </div>
          </div>
        )}
      </div>
      <div className="aso-dos">
        <div className="aso-bloque">
          <span className="etiqueta-seccion">Muestra de ADN</span>
          <div className="aso-botones">
            {[['Sí', 'Tomada'], ['No', 'No'], ['Pendiente', 'Pendiente']].map(([v, t]) => (
              <button key={v} className={'aso-grande chico ' + (v === 'Sí' ? 'bien' : 'falta') + (s.adn === v ? ' on' : '')} aria-pressed={s.adn === v} onClick={() => void anotar({ etapa, estado: '', motivo: '', adn: v, observacion: '' }, `ADN ${v === 'No' ? 'no tomada' : t.toLowerCase()}`)}>{t}</button>
            ))}
          </div>
        </div>
        <div className="aso-bloque">
          <span className="etiqueta-seccion">Marca de fuego</span>
          <div className="aso-botones">
            <button className={'aso-grande chico bien' + (s.marca ? ' on' : '')} aria-pressed={s.marca} disabled={s.marca} onClick={() => void anotar({ etapa: ETAPA_MARCA, estado: 'Hecha', motivo: '', adn: '', observacion: '' }, 'marca de fuego hecha')}>{s.marca ? 'Marca hecha ✓' : 'Marcar hecha'}</button>
          </div>
        </div>
        {/girolando/i.test(a.raza) && !a.areteA && (
          <div className="aso-bloque">
            <span className="etiqueta-seccion">Arete ASOCEBÚ</span>
            <div className="campos-manga" style={{ gridTemplateColumns: '1fr auto' }}>
              <label>Número<input value={arete} aria-label="Arete ASOCEBÚ" placeholder={s.arete || '1234-A'} onChange={(e) => setArete(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && arete.trim()) { e.preventDefault(); void anotar({ etapa: ETAPA_ARETE, estado: '', motivo: '', adn: '', observacion: arete.trim() }, `arete ${arete.trim()}`); } }} /></label>
              <button className="aso-grande chico bien" disabled={!arete.trim()} onClick={() => void anotar({ etapa: ETAPA_ARETE, estado: '', motivo: '', adn: '', observacion: arete.trim() }, `arete ${arete.trim()}`)}>Guardar</button>
            </div>
          </div>
        )}
      </div>
      {msg && <div className={'campo-aviso' + (msg.ok ? ' ok' : '')} role={msg.ok ? 'status' : 'alert'}><span>{msg.t}</span></div>}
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
