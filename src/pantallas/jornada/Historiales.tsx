// La ficha corta de la manga: los cuatro botones (reproducción, sanidad, pesos, leche) abren su historial encima de la
// manga, sin perder la pasada; la línea de asistencias al último protocolo; la familia (ternero al pie, madre, padre,
// donante y receptora, hijos) y el estado de registro en ASOCEBÚ.
import type { Familia } from '../../../packages/reglas/src/familia.ts';
import { contarHijos, metodoConcepcion, terneroAlPie, ultimoParto } from '../../../packages/reglas/src/familia.ts';
import { partosDeVaca } from '../../../packages/reglas/src/nacimientos.ts';
import { gestacion } from '../../../packages/reglas/src/campanas.ts';
import { SE_PASO, SIN_APLICAR, REFUGADA, etiquetaDia, esServicio, noAsistio, ordenarEventos, textoResultado } from '../../../packages/reglas/src/historial.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { partesChip, registroDe } from '../../datos/identidad.ts';
import type { IndiceToros } from '../../datos/toros.ts';
import type { Animal, EventoRepro, EventoTrabajo, RegistroAsocebuBD } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import { HojaDeVida } from '../Ficha.tsx';
import { LecheDeVaca } from '../leche/comun.tsx';
import { HojaPesos, PesosDeAnimal } from '../pesajes/comun.tsx';
import { HojaSanitaria } from '../sanidad/comun.tsx';

export type TabHistorial = 'repro' | 'sanidad' | 'pesos' | 'leche';
export const TABS_HISTORIAL: { k: TabHistorial; t: string }[] = [
  { k: 'repro', t: 'Reproducción' }, { k: 'sanidad', t: 'Sanidad' }, { k: 'pesos', t: 'Pesos' }, { k: 'leche', t: 'Leche' },
];

/** El historial elegido, encima de la manga. */
export function PanelHistorial({ animal, tab, setTab, cerrar, datos, eventos, trabajos, familia, porId, toros }: {
  animal: Animal; tab: TabHistorial; setTab: (t: TabHistorial) => void; cerrar: () => void; datos: Datos;
  eventos: EventoRepro[]; trabajos: EventoTrabajo[]; familia: Familia; porId: Map<string, Animal>; toros: IndiceToros;
}) {
  const partos = (familia.hijosParidos.get(animal.id) ?? []).map((id) => porId.get(id)).filter((h): h is Animal => !!h && !!h.nacimiento)
    .sort((x, y) => (y.nacimiento ?? '').localeCompare(x.nacimiento ?? ''));
  const califs = trabajos.filter((e) => e.tipo === 'calificacion' || e.tipo === 'toro').sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? ''));
  return (
    <div className="cajon-fondo" onClick={cerrar}>
      <div className="cajon historial" onClick={(e) => e.stopPropagation()}>
        <div className="tabs">
          {TABS_HISTORIAL.map((t) => <button key={t.k} className={tab === t.k ? 'on' : ''} onClick={() => setTab(t.k)}>{t.t}</button>)}
          <button className="cerrar" onClick={cerrar} aria-label="Cerrar">×</button>
        </div>
        <div className="suave" style={{ padding: '0 2px' }}>{partesChip(animal).join('')}{registroDe(animal) ? ' · ' + registroDe(animal) : ''} · {animal.raza} · {animal.categoria}</div>
        <div className="lista" style={{ padding: 2 }}>
          {tab === 'repro' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {partos.length > 0 && (
                <div>
                  <span className="etiqueta-seccion">Partos ({num(partos.length)})</span>
                  <ul className="lista-simple">
                    {partos.map((h) => <li key={h.id}><b>{fmt(h.nacimiento)}</b> · {h.sexo === 'Macho' ? 'macho' : h.sexo === 'Hembra' ? 'hembra' : 'cría'} {partesChip(h).join('')} · {h.estado === 'Activo' ? h.categoria.toLowerCase() : h.estado.toLowerCase()}</li>)}
                  </ul>
                </div>
              )}
              {califs.length > 0 && (
                <div>
                  <span className="etiqueta-seccion">Calificaciones y toros asignados en la manga</span>
                  <ul className="lista-simple">
                    {califs.map((e) => <li key={e.id}><b>{fmt(e.fecha)}</b> · {e.tipo === 'toro' ? `toro asignado: ${e.texto}` : `${e.texto}${e.nota ? ` (${e.nota})` : ''}`} · <span className="suave">{e.trabajo}</span></li>)}
                  </ul>
                </div>
              )}
              <div><span className="etiqueta-seccion">Hoja de vida reproductiva</span><HojaDeVida eventos={eventos} toros={toros} /></div>
            </div>
          )}
          {tab === 'sanidad' && <HojaSanitaria eventos={datos.sanidad.filter((e) => e.animalId === animal.id)} nombre={(id, r = '') => datos.productos.find((p) => p.id === id)?.nombre ?? (r || id)} />}
          {tab === 'pesos' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <PesosDeAnimal eventos={trabajos} alto={130} />
              <HojaPesos eventos={trabajos.filter((e) => e.tipo === 'peso' || e.tipo === 'cc')} />
            </div>
          )}
          {tab === 'leche' && <LecheDeVaca eventos={trabajos} />}
        </div>
      </div>
    </div>
  );
}

/** Estado en ASOCEBÚ por etapa (RGN, RGD y L.A. son etapas distintas): lo revisado en el módulo ASOCEBÚ manda; si
 *  todavía no hay revisión, lo que dice el registro de terneros o la planilla. */
export function estadoAsocebu(a: Animal, registros: RegistroAsocebuBD[], revisado?: Partial<Record<string, { estado: string }>>): { rgn: string; rgd: string; la?: string } {
  if (revisado && (revisado.RGN || revisado.RGD || revisado.LA)) {
    return { rgn: revisado.RGN?.estado ?? '', rgd: revisado.RGD?.estado ?? '', la: revisado.LA?.estado ?? '' };
  }
  const r = registros.find((x) => x.animalId === a.id);
  const e = r?.estadoRegistro ?? '';
  const rgn = e === 'Aprobado' || e === 'Aceptado' ? 'Registrado' : e === 'Descarte' || e === 'Rechazado' ? 'Descartado' : e ? 'Pendiente' : a.rgn ? 'Registrado' : '';
  const rgd = a.rgd ? 'Registrado' : a.la ? 'Libro abierto' : rgn === 'Registrado' ? 'Pendiente' : '';
  return { rgn, rgd };
}

/** Línea de asistencias al último protocolo: un punto por día (verde trabajada, gris vino sin aplicar, rojo refugo,
 *  hueco no asistió, ámbar se pasó); al pasar el mouse, la fecha, la etapa y la nota de ese día. */
export function LineaProtocolo({ eventos }: { eventos: EventoRepro[] }) {
  const porPrograma = new Map<string, EventoRepro[]>();
  for (const e of eventos) if (e.programa && e.fecha && e.tipo !== 'recomendacion' && e.tipo !== 'punto_partida') porPrograma.set(e.programa, [...(porPrograma.get(e.programa) ?? []), e]);
  const progs = [...porPrograma.entries()].sort((x, y) => (Math.max(...y[1].map((e) => Date.parse(e.fecha!))) - Math.max(...x[1].map((e) => Date.parse(e.fecha!)))));
  if (!progs.length) return null;
  const [nombre, evs] = progs[0];
  const dias = ordenarEventos(evs);
  const clase = (e: EventoRepro) => {
    if (e.tipo === 'diagnostico' || e.tipo === 'control') return e.resultado.startsWith('Preñada') ? 'p-prenada' : e.resultado === 'Vacía' ? 'p-vacia' : 'p-gris';
    if (esServicio(e)) return 'p-ok';
    if (noAsistio(e.resultado)) return 'p-falto';
    if (e.resultado === SE_PASO) return 'p-paso';
    if (e.resultado === REFUGADA || e.resultado === 'Descarte') return 'p-refugo';
    if (e.resultado === SIN_APLICAR) return 'p-gris';
    return 'p-ok';
  };
  return (
    <div className="linea-protocolo" aria-label={`Asistencias a ${nombre}`}>
      <span className="nombre" title={nombre}>{nombre}</span>
      <span className="puntos">
        {dias.map((e) => {
          const nota = [e.detalle, e.toro && esServicio(e) ? `toro ${e.toro}` : ''].filter(Boolean).join(' · ');
          return (
            <span key={e.id} className={'punto ' + clase(e) + (nota ? ' con-nota' : '')}
              title={`${fmt(e.fecha)} · ${e.tipo === 'diagnostico' ? 'Diagnóstico' : etiquetaDia(e)} · ${e.tipo === 'diagnostico' || esServicio(e) ? e.resultado || 'hecho' : textoResultado(e.resultado) || 'trabajada'}${nota ? '\nNota: ' + nota : ''}`} />
          );
        })}
      </span>
    </div>
  );
}

/** Ternero al pie, último parto y último servicio (vaca), o la madre (ternero lactante). */
export function BloqueCria({ a, familia, porId, eventos, pasaronHoy, lotesDestino, hoy, partos = [] }: {
  a: Animal; familia: Familia; porId: Map<string, Animal>; eventos: EventoRepro[];
  /** Partos registrados en NACIMIENTOS (para contar los partos de la vaca). */
  partos?: { madreId: string; fecha: string; tipo: string }[];
  /** Hora de la pasada de hoy de cada animal de esta jornada. */
  pasaronHoy: Map<string, string>;
  /** Campaña: tropa de destino de cada animal (para no separar a la madre de su ternero). */
  lotesDestino?: Map<string, string>;
  hoy: string;
}) {
  const L: { k: string; v: string; n?: 'ok' | 'ambar' | 'rojo' }[] = [];
  const destinoPropio = lotesDestino?.get(a.id) ?? '';
  const madreId = familia.madreId.get(a.id);
  if (a.categoria === 'Lactante' && madreId) {
    const m = porId.get(madreId);
    if (m) {
      const h = pasaronHoy.get(m.id);
      const dm = lotesDestino?.get(m.id) ?? '';
      L.push({ k: 'Su madre', v: `…${partesChip(m)[1]}${registroDe(m) ? ' · ' + registroDe(m) : ''} · ${dm ? `va a ${dm}` : `tropa ${m.lote}`}${h ? ` · pasó hoy ${h}` : ' · todavía no pasó hoy'}`, n: h ? 'ok' : 'ambar' });
      if (dm && destinoPropio && dm !== destinoPropio) L.push({ k: '¡Cuidado!', v: `Su madre va a ${dm} y este ternero a ${destinoPropio}: quedarían separados`, n: 'rojo' });
    }
  }
  if (a.sexo === 'Hembra' && a.categoria !== 'Lactante' && a.categoria !== 'Destete') {
    const t = terneroAlPie(a, familia, porId);
    const up = ultimoParto(a, familia, porId);
    const np = partosDeVaca(a, familia, porId, partos);
    L.push({ k: 'Partos', v: np ? `${num(np)} ${np === 1 ? 'parto' : 'partos'}${up ? ` · último el ${fmt(up)}` : ''}` : (a.categoria === 'Primípara' || a.categoria === 'Multípara' ? `${a.categoria.toLowerCase()} · sin partos registrados en la app` : 'nunca parió') });
    if (/preñ/i.test(a.estadoRepro)) {
      const g = gestacion(a.fechaServicio, a.partoProbable, hoy);
      L.push({ k: 'Gestación', v: g ? `${g.texto} (${g.dias} días) · parto esperado el ${fmt(g.parto)}` : 'preñada · sin fecha de servicio', n: 'ok' });
    }
    if (t) {
      const h = pasaronHoy.get(t.id);
      const dt = lotesDestino?.get(t.id) ?? '';
      L.push({ k: 'Ternero al pie', v: `…${partesChip(t)[1]} · ${t.sexo === 'Macho' ? 'macho' : 'hembra'} · nació el ${fmt(t.nacimiento)}${dt ? ` · va a ${dt}` : ''}${h ? ` · pasó hoy ${h}` : ' · todavía no pasó hoy'}`, n: h ? 'ok' : 'ambar' });
      if (dt && destinoPropio && dt !== destinoPropio) L.push({ k: '¡Cuidado!', v: `Su ternero va a ${dt} y ella a ${destinoPropio}: quedarían separados`, n: 'rojo' });
    } else {
      L.push({ k: 'Ternero al pie', v: 'no tiene' });
      const serv = ordenarEventos(eventos.filter((e) => esServicio(e) && e.tipo !== 'aspiracion' && e.fecha)).pop();
      if (serv) {
        const diag = eventos.find((e) => e.vieneDe === serv.id && (e.tipo === 'diagnostico' || e.tipo === 'control'));
        L.push({ k: 'Último servicio', v: `${fmt(serv.fecha)} · ${serv.tipo === 'transferencia' ? 'transferencia' : 'inseminación'}${serv.toro ? ` con ${serv.toro}` : ''} · ${diag ? diag.resultado.toLowerCase() : 'sin diagnóstico'}`, n: diag?.resultado.startsWith('Preñada') ? 'ok' : diag?.resultado === 'Vacía' ? 'rojo' : undefined });
      }
    }
  }
  if (!L.length) return null;
  return <div className="bloque-cria">{L.map((x) => <div key={x.k} className="linea"><span className="k">{x.k}</span><span className={'v ' + (x.n ?? '')}>{x.v}</span></div>)}</div>;
}

/** Donante: ovocitos totales y viables de su última aspiración (y el promedio de todas). */
export function LineaAspiracion({ eventos, manga = [] }: { eventos: EventoRepro[]; manga?: EventoTrabajo[] }) {
  const asp = [
    ...eventos.filter((e) => e.tipo === 'aspiracion' && e.fecha).map((e) => ({ fecha: e.fecha, datos: e.datos as Record<string, unknown> | null, empresa: e.empresa })),
    ...manga.filter((e) => e.tipo === 'aspiracion' && e.fecha).map((e) => ({ fecha: e.fecha, datos: (e.datos ?? null) as Record<string, unknown> | null, empresa: '' })),
  ].sort((x, y) => y.fecha!.localeCompare(x.fecha!));
  if (!asp.length) return null;
  const u = asp[0];
  const n = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0) || 0);
  const tot = asp.reduce((s, e) => s + n(e.datos?.viables), 0);
  return (
    <div className="bloque-cria aspiracion">
      <div className="linea"><span className="k">Última aspiración</span><span className="v ok">{fmt(u.fecha)} · {num(n(u.datos?.aspirados))} ovocitos totales · {num(n(u.datos?.viables))} viables{u.empresa ? ` · ${u.empresa}` : ''}</span></div>
      {asp.length > 1 && <div className="linea"><span className="k">Promedio</span><span className="v">{num(tot / asp.length, 1)} viables por aspiración ({num(asp.length)} aspiraciones)</span></div>}
    </div>
  );
}

/** Padre y madre con raza, método de concepción (FIV: donante y receptora) e hijos vivos y muertos. */
export function LineaGenealogia({ a, familia, porId, eventosMadre }: { a: Animal; familia: Familia; porId: Map<string, Animal>; eventosMadre: EventoRepro[] }) {
  const madre = familia.madreId.get(a.id) ? porId.get(familia.madreId.get(a.id)!) : undefined;
  const don = familia.donanteId.get(a.id) ? porId.get(familia.donanteId.get(a.id)!) : undefined;
  const met = metodoConcepcion(a, familia.donanteId.get(a.id), familia.madreId.get(a.id), eventosMadre.filter((e) => e.tipo === 'inseminacion' || e.tipo === 'transferencia'));
  const ident = (x: Animal) => `${registroDe(x) || '…' + partesChip(x)[1]} (${x.raza})`;
  const partes: string[] = [];
  if (a.padre) partes.push(`Padre ${a.padre}`);
  if (met === 'FIV' || (don && don.id !== madre?.id)) {
    partes.push(`Donante ${don ? ident(don) : a.donante}`);
    if (madre) partes.push(`Receptora ${ident(madre)}`);
  } else if (madre) partes.push(`Madre ${ident(madre)}`);
  else if (a.madre) partes.push(`Madre ${a.madre}`);
  if (met) partes.push(met === 'IA' ? 'por inseminación' : met === 'TE' ? 'por transferencia' : 'por FIV');
  const h = a.sexo === 'Hembra' ? contarHijos(a, familia, porId) : null;
  if (h && (h.vivos || h.muertos)) partes.push(`${num(h.vivos)} ${h.vivos === 1 ? 'hijo vivo' : 'hijos vivos'} · ${num(h.muertos)} ${h.muertos === 1 ? 'muerto' : 'muertos'}`);
  if (!partes.length) return null;
  return <div className="linea-genealogia" title="Genealogía">{partes.join(' · ')}</div>;
}
