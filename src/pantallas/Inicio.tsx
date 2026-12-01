import { useMemo, useState } from 'react';
import { faltasRaza } from '../datos/razaTernero.ts';
import type { NombreDibujo } from '../componentes/Dibujos.tsx';
import { Dibujo } from '../componentes/Dibujos.tsx';
import { candidatasDe } from '../datos/candidatas.ts';
import type { CSSProperties } from 'react';
import { tipoAlerta } from '../../packages/reglas/src/alertas.ts';
import { refuerzos } from '../../packages/reglas/src/sanidad.ts';
import { resumirJornada } from '../../packages/reglas/src/jornada.ts';
import { fmt, mayusculaInicial, sumarDias } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { fechaLarga } from '../App.tsx';
import * as api from '../datos/api.ts';
import { ahoraLocal } from '../datos/convertir.ts';
import { fechaHora, num, ordenarConteo, tamano } from '../util.ts';
import { indiceSanidad } from './sanidad/comun.tsx';
import { AlertasVacunasInicio } from './sanidad/Obligatorias.tsx';
import { colorTropa } from '../colores.ts';
import { historialSinGrupos, historialViejo } from './Reproduccion.tsx';
import { LIMITE_ABIERTOS } from '../../packages/reglas/src/leche.ts';
import { alertasLeche } from './leche/estado.ts';
import { atrasadasDe } from '../datos/cumplimiento.ts';
import { TOLERANCIA_PARTO } from '../../packages/reglas/src/cumplimiento.ts';
import Preguntar from './Preguntar.tsx';
import { casosAbiertos } from '../datos/infoAnimal.ts';
import { useAlertasManga } from './jornada/AlertasManga.tsx';
import { BotonResumenHato } from './ResumenHato.tsx';
import { PREFIJO_TROPA } from '../datos/preguntar.ts';
import { estadosPlanes, pedirAbrirPlan } from './pesajes/planesComun.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

export default function Inicio({ datos, ir, recargar }: Props) {
  const { info, animales, alertas, hoy } = datos;
  const [respaldoMsg, setRespaldoMsg] = useState<{ ok: boolean; txt: string } | null>(null);
  const [respaldando, setRespaldando] = useState(false);

  const activos = useMemo(() => animales.filter((a) => a.estado === 'Activo'), [animales]);
  const porTipo = useMemo(() => {
    const c: Record<string, number> = {};
    for (const a of animales) for (const t of new Set((alertas.get(a.id) ?? []).map(tipoAlerta))) c[t] = (c[t] ?? 0) + 1;
    return ordenarConteo(c);
  }, [animales, alertas]);
  const conAlertas = useMemo(() => animales.filter((a) => (alertas.get(a.id) ?? []).length > 0).length, [animales, alertas]);
  // v0.9 PRODUCCIÓN LECHERA: vacas en su pico productivo y con más de 90 días abiertas
  const lecheAl = useMemo(() => alertasLeche(datos), [datos.trabajos, datos.animales, datos.partos, datos.eventos, hoy]);
  const faltaRaza = useMemo(() => faltasRaza(datos.eventos, hoy).reduce((a, f) => a + f.servicios, 0), [datos.eventos, hoy]);
  const atrasadas = useMemo(() => atrasadasDe(datos), [datos.trabajos, datos.animales, datos.partos, datos.eventos, hoy]);

  async function respaldar() {
    setRespaldando(true);
    try {
      const ruta = await api.crearRespaldo('manual-' + ahoraLocal().replaceAll(':', '').replace('T', '-'));
      setRespaldoMsg({ ok: true, txt: 'Respaldo creado: ' + ruta });
      await recargar();
    } catch (err) {
      setRespaldoMsg({ ok: false, txt: api.textoError(err) });
    } finally {
      setRespaldando(false);
    }
  }

  if (!animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h1>Bienvenido a la versión de prueba</h1>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>
            Para empezar, importa tu archivo de Excel con la hoja INVENTARIO GENERAL y, si lo tienes, el registro de terneros de ASOCEBÚ.
            Tus archivos no se modifican y los datos quedan solo en este equipo.
          </p>
          <button className="boton primario" onClick={() => ir('importar')}>
            Importar mi base de Excel
          </button>
        </div>
        <Respaldos datos={datos} respaldar={respaldar} respaldando={respaldando} msg={respaldoMsg} />
      </div>
    );
  }

  const ult = info?.ultimaImportacion;
  const impEnUso = datos.importaciones.find((i) => i.id === ult?.id);
  const hace30 = sumarDias(hoy, -30);
  const en30 = sumarDias(hoy, 30);
  const c = useMemo(() => {
    const hembras = activos.filter((a) => a.sexo === 'Hembra').length;
    const machos = activos.filter((a) => a.sexo === 'Macho').length;
    const prenadas = activos.filter((a) => /preñada/i.test(a.estadoRepro)).length;
    const lotes = ordenarConteo(activos.reduce((m, a) => { const k = a.lote || 'Sin lote'; m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>));
    // próximas a parir (30 días) por lote, con las atrasadas
    const parir = activos.filter((a) => a.partoProbable && a.partoProbable <= en30 && /preñada/i.test(a.estadoRepro));
    const parirPorLote = new Map<string, typeof parir>();
    for (const a of parir) parirPorLote.set(a.lote || 'Sin lote', [...(parirPorLote.get(a.lote || 'Sin lote') ?? []), a]);
    const parirGrupos = [...parirPorLote.entries()].sort((x, y) => y[1].length - x[1].length).map(([lote, l]) => {
      const atr = l.filter((a) => a.partoProbable! < hoy).length;
      const fs = l.map((a) => a.partoProbable!).sort();
      return { lote, n: l.length, atr, d: (atr ? `${num(atr)} ${atr === 1 ? 'atrasado' : 'atrasados'} · ` : '') + (fs.length === 1 ? 'El ' + fmt(fs[0]) : `Del ${fmt(fs[0])} al ${fmt(fs[fs.length - 1])}`) };
    });
    // registros por raza
    const razas = ordenarConteo(activos.reduce((m, a) => { m[a.raza || 'Pendiente'] = (m[a.raza || 'Pendiente'] ?? 0) + 1; return m; }, {} as Record<string, number>)).slice(0, 5);
    const reg = razas.map(([raza, n]) => {
      const grp = activos.filter((a) => (a.raza || 'Pendiente') === raza);
      const t = (k: string) => grp.filter((a) => a.tipoRegistro === k).length;
      return { raza, n, la: t('L.A.'), trad: t('Tradicional') + t('Holstein (ASOCRALE)'), sin: grp.filter((a) => !a.tipoRegistro || a.tipoRegistro === 'Sin registro').length, aceptados: grp.filter((a) => a.resultadoAsocebu === 'Aceptado').length, pendientes: grp.filter((a) => a.resultadoAsocebu === 'Pendiente').length, rechazados: grp.filter((a) => a.resultadoAsocebu === 'Rechazado').length };
    });
    const conRegistro = activos.filter((a) => a.tipoRegistro && a.tipoRegistro !== 'Sin registro').length;
    // sanidad y pesos en 30 días
    const san30 = datos.sanidad.filter((e) => e.fecha && e.fecha >= hace30).length;
    const pes30 = new Set(datos.trabajos.filter((e) => e.tipo === 'peso' && e.fecha && e.fecha >= hace30).map((e) => e.animalId)).size;
    const ix = indiceSanidad(datos);
    const ref = refuerzos(ix.resumen, ix.esActual).filter((g) => g.pendientes.length && g.toca && g.toca <= en30).sort((x, y) => (x.toca ?? '').localeCompare(y.toca ?? ''));
    const enOrdeno = activos.filter((a) => a.funciones.includes('Ordeño')).length;
    const pendDiag = activos.filter((a) => a.fechaServicio && !/preñada|vacía/i.test(a.estadoRepro)).length;
    const bajasAnio = animales.filter((a) => a.estado !== 'Activo' && a.bajaFecha?.startsWith(hoy.slice(0, 4))).length;
    const asoPend = datos.asocebu.filter((r) => r.estadoRegistro === 'Pendiente' || r.estadoRegistro === 'Sin evaluación').length;
    const asoRech = datos.asocebu.filter((r) => r.estadoRegistro === 'Descarte').length;
    const candDesc = (() => { const ids = new Set(activos.map((a) => a.id)); return candidatasDe(datos, (id) => ids.has(id)); })();
    const descartes = candDesc.filter((x) => x.estado === 'venta').length;
    const descartesEspera = candDesc.length - descartes;
    const descartesRevisar = candDesc.filter((x) => x.aviso).length;
    const abiertas = datos.jornadas.filter((j) => j.estado === 'abierta').sort((x, y) => y.fecha.localeCompare(x.fecha));
    const resJor = abiertas.map((j) => ({ j, r: resumirJornada(j, datos.pasadas, datos.animales) }));
    return { hembras, machos, prenadas, lotes, parir, parirGrupos, reg, conRegistro, san30, pes30, ref, enOrdeno, pendDiag, bajasAnio, asoPend, asoRech, abiertas, resJor, descartes, descartesEspera, descartesRevisar };
  }, [activos, animales, datos, hoy, hace30, en30]);
  const maxLote = Math.max(1, ...c.lotes.map((x) => x[1]));
  const COLR = { A: '#1E7A4C', P: '#C98A12', R: '#B42318', L: '#2F6FC0', S: '#bcc7d3' };
  const listo = { insignia: 'Listo', pronto: false };
  const modulos: { t: string; n: string; color: string; ir?: () => void; insignia: string; pronto: boolean; dibujo: NombreDibujo }[] = [
    { t: 'Animales', dibujo: 'vaca', n: `${num(activos.length)} activos · ${num(c.lotes.length)} tropas`, color: '#1c5d7a', ir: () => ir('animales'), ...listo },
    { t: 'Calendario de trabajo', dibujo: 'calendario', n: 'Campañas, protocolos, partos y plazos', color: '#1F4E9A', ir: () => ir('calendario'), ...listo },
    { t: 'Jornadas y campañas', dibujo: 'campana-trabajo', n: `${num(datos.jornadas.length)} jornadas · ${num(datos.campanas.length)} campañas`, color: '#1E7A4C', ir: () => ir('jornada', 'lista'), ...listo },
    { t: 'Para venta y descartes', dibujo: 'descarte', n: `${num(c.descartes)} descartes para venta${c.descartesEspera ? ` · ${num(c.descartesEspera)} en protocolo o preñadas` : ''}${c.descartesRevisar ? ` · ${num(c.descartesRevisar)} parieron hace poco: revisar` : ''}`, color: '#B42318', ir: () => ir('descartes'), ...listo },
    { t: 'Sanidad', dibujo: 'jeringa', n: `${num(c.san30)} aplicaciones en 30 días${c.ref.length ? ` · ${num(c.ref.length)} refuerzos tocan` : ''}`, color: '#1E7A4C', ir: () => ir('sanidad'), ...listo },
    { t: 'Reproducción', dibujo: 'pajuela', n: `${num(c.prenadas)} preñadas · ${num(c.pendDiag)} servidas sin diagnóstico`, color: '#2F6FC0', ir: () => ir('reproduccion'), ...listo },
    { t: 'Producción lechera', dibujo: 'leche', n: `${num(c.enOrdeno)} en ordeño`, color: '#15807A', ir: () => ir('leche'), ...listo },
    { t: 'Nacimientos', dibujo: 'parto', n: `${num(c.parir.length)} partos esperados en 30 días`, color: '#C2477E', ir: () => ir('nacimientos'), ...listo },
    { t: 'ASOCEBÚ', dibujo: 'asocebu', n: datos.asocebu.length ? `${num(c.asoPend)} pendientes · ${num(c.asoRech)} rechazados (en la ficha)` : 'Registro de terneros y decisiones', color: '#C98A12', ir: () => ir('asocebu'), ...listo },
    { t: 'Muertes, descartes y ventas', dibujo: 'baja', n: `${num(c.bajasAnio)} bajas en ${hoy.slice(0, 4)}`, color: '#4a5868', ir: () => ir('bajas'), ...listo },
    { t: 'Asistencias', dibujo: 'manga', n: 'Quién vino, quién falta y cambios de tropa', color: '#2A7F86', ir: () => ir('asistencias'), ...listo },
    { t: 'Pesajes', dibujo: 'balanza', n: `${num(c.pes30)} pesados en 30 días`, color: '#6B4FBB', ir: () => ir('pesajes'), ...listo },
    { t: 'Importar el Excel', dibujo: 'excel', n: ult ? `Última: ${fechaHora(ult.creadoEn)}` : 'Todavía no', color: '#4a5868', ir: () => ir('importar'), ...listo },
  ];
  // planes de pesaje: lo que toca en 30 días (y lo atrasado)
  const planes = estadosPlanes(datos).filter((x) => x.estado.nivel !== 'terminado' && x.estado.proxima && x.estado.proxima <= en30);
  const abrirPlan = (id: string) => { pedirAbrirPlan(id); ir('pesajes'); };
  const diaCorto = (f: string) => ({ dia: f.slice(8, 10), mes: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(f.slice(5, 7)) - 1] });
  const proximas: { fecha: string; t: string; d: string; ir: () => void; nivel: 'hoy' | 'atrasado' | 'normal' }[] = [
    ...c.abiertas.map((j) => ({ fecha: j.fecha, t: j.nombre, d: `Jornada abierta · ${j.actividades.calif ? 'Día 0' : j.tipo}`, ir: () => ir('jornada'), nivel: (j.fecha === hoy ? 'hoy' : j.fecha < hoy ? 'atrasado' : 'normal') as 'hoy' | 'atrasado' | 'normal' })),
    ...planes.map((x) => ({ fecha: x.estado.proxima!, t: `Pesar · ${x.plan.nombre}`, d: `Plan de pesaje · ${num(x.plan.animales.length)} animales · ${x.estado.texto}`, ir: () => abrirPlan(x.plan.id), nivel: (x.estado.nivel === 'hoy' ? 'hoy' : x.estado.nivel === 'atrasado' ? 'atrasado' : 'normal') as 'hoy' | 'atrasado' | 'normal' })),
    ...c.ref.slice(0, 6).map((g) => ({ fecha: g.toca!, t: `Volver a aplicar ${g.producto}`, d: `${num(g.pendientes.length)} animales · ${g.trabajo}`, ir: () => ir('sanidad'), nivel: (g.toca === hoy ? 'hoy' : g.toca! < hoy ? 'atrasado' : 'normal') as 'hoy' | 'atrasado' | 'normal' })),
  ].sort((x, y) => x.fecha.localeCompare(y.fecha)).slice(0, 8);
  const colorFecha = (n: 'hoy' | 'atrasado' | 'normal') => (n === 'atrasado' ? { background: '#FAD4D1', color: '#7A1A12', borderColor: '#B42318' } : n === 'hoy' ? { background: '#FCE7B2', color: '#5C3B00', borderColor: '#C98A12' } : { background: '#E2E8F5', color: '#1E3A5F', borderColor: '#7A97C9' });

  return (
    <div className="inicio-con-lateral">
    <aside className="inicio-lateral" aria-label="Módulos">
      <span className="etiqueta-seccion">Módulos</span>
      {modulos.map((m) => (
        <button key={m.t} className="mod-lateral" style={{ '--color': m.color } as CSSProperties} onClick={m.ir} disabled={m.pronto}>
          <span className="ico"><Dibujo nombre={m.dibujo} tam={24} /></span>
          <span className="txt"><span className="t">{m.t}</span><span className="n">{m.n}</span></span>
        </button>
      ))}
    </aside>
    <div className="pagina inicio-principal">
      {impEnUso && !impEnUso.versionApp && (
        <div className="aviso error">
          <strong>Vuelve a importar tu Excel.</strong>
          <span>
            Estos datos se importaron con la versión 0.1, que leía cada dato por su posición y se equivocó porque tu Excel tiene una
            columna nueva (ARETE ASOCEBÚ). La versión nueva busca cada columna por su título y te la muestra antes de guardar.
          </span>
          <div><button className="boton chico" onClick={() => ir('importar')}>Importar de nuevo</button></div>
        </div>
      )}
      {impEnUso && impEnUso.versionApp && datos.eventos.length === 0 && (
        <div className="aviso info">
          <strong>Nuevo: la hoja de vida reproductiva.</strong>
          <span>La app puede leer las columnas de IATF, FIV, controles y diagnósticos del Excel que ya importaste y armar la historia de cada vaca. No hace falta volver a importar.</span>
          <div><button className="boton chico primario" onClick={() => ir('reproduccion')}>Pasar el historial</button></div>
        </div>
      )}
      {impEnUso && impEnUso.versionApp && datos.eventos.length > 0 && datos.sanidad.length === 0 && (
        <div className="aviso info">
          <strong>Nuevo: SANIDAD.</strong>
          <span>La app puede leer las vacunas, desparasitaciones, vitaminas, tratamientos y la prueba de brucelosis del Excel que ya importaste. No hace falta volver a importar.</span>
          <div><button className="boton chico primario" onClick={() => ir('sanidad')}>Pasar lo sanitario</button></div>
        </div>
      )}
      {impEnUso && impEnUso.versionApp && datos.sanidad.length > 0 && datos.trabajos.length === 0 && (
        <div className="aviso info">
          <strong>Nuevo: PESAJES.</strong>
          <span>La app puede leer los pesajes, el peso de ingreso de las donantes y el Día 0 de las L.A. del Excel que ya importaste, y sumar el archivo de pesajes de destetes.</span>
          <div><button className="boton chico primario" onClick={() => ir('pesajes')}>Pasar los pesos</button></div>
        </div>
      )}
      {!historialViejo(datos.eventos) && historialSinGrupos(datos.eventos) && (
        <div className="aviso atencion">
          <strong>Vuelve a pasar el historial reproductivo del Excel.</strong>
          <span>Así la app lee la IATF N.º 8 en sus tres grupos y el toro asignado de cada vaca (en la manga aparece el día de la inseminación).</span>
          <div><button className="boton chico primario" onClick={() => ir('reproduccion')}>Ir a REPRODUCCIÓN</button></div>
        </div>
      )}
      {historialViejo(datos.eventos) && (
        <div className="aviso atencion">
          <strong>Vuelve a pasar el historial reproductivo.</strong>
          <span>La versión nueva lee bien las asistencias de cada día del protocolo (✔, ASISTENCIA, FALTÓ y PENDIENTE).</span>
          <div><button className="boton chico primario" onClick={() => ir('reproduccion')}>Ir a REPRODUCCIÓN</button></div>
        </div>
      )}


      <section className="inicio-titulo">
        <h1>Cabaña El Reino</h1>
        <span className="lugar">Santa Cruz, Bolivia · {mayusculaInicial(fechaLarga(hoy))} · {num(activos.length)} animales activos</span>
        <span style={{ marginLeft: 'auto' }}><BotonResumenHato datos={datos} /></span>
      </section>

      {/* la franja de jornada: acceso directo a la manga */}
      <section className="franja-jornada" role="button" tabIndex={0} title="Abrir la manga" onClick={() => ir('jornada', 'manga')} onKeyDown={(e) => { if (e.key === 'Enter') ir('jornada', 'manga'); }}>
        <span className="titulo">Jornada de trabajo <span className="sub">{c.abiertas.length ? `${num(c.abiertas.length)} ${c.abiertas.length === 1 ? 'abierta' : 'abiertas'}` : 'Ninguna abierta'}</span></span>
        {c.resJor.slice(0, 4).map(({ j, r }) => (
          <span key={j.id} className="chip"><span className="punto" />{j.nombre} · {num(r.vinieron)} de {num(r.enLista)}</span>
        ))}
        <button className="accion" onClick={(e) => { e.stopPropagation(); ir('jornada', 'manga'); }}>Manga</button>
        <button className="accion secundaria" onClick={(e) => { e.stopPropagation(); ir('jornada', 'nueva'); }}>+ Nueva jornada</button>
      </section>

      <div className="doce">
        <section className="panel c3">
          <span className="etiqueta-seccion">Animales activos</span>
          <span className="numero-grande">{num(activos.length)}</span>
          <div className="lista-lineas" style={{ paddingTop: 4 }}>
            <button onClick={() => ir('animales')}><span>Hembras</span><strong>{num(c.hembras)}</strong></button>
            <button onClick={() => ir('animales')}><span>Machos</span><strong>{num(c.machos)}</strong></button>
            <button onClick={() => ir('reproduccion')}><span>Preñadas</span><strong>{num(c.prenadas)}</strong></button>
            <button onClick={() => ir('animales')}><span>Tropas con animales</span><strong>{num(c.lotes.length)}</strong></button>
            <button onClick={() => ir('bajas')}><span>Con baja (muertes, descartes y ventas)</span><strong>{num(animales.length - activos.length)}</strong></button>
          </div>
        </section>
        <section className="panel c5">
          <div className="cabeza"><span className="etiqueta-seccion">Por tropa</span><span className="sub">Toca una tropa para verla en Animales</span></div>
          <div className="barras-tropa">
            {c.lotes.slice(0, 14).map(([l, n]) => (
              <button key={l} onClick={() => ir('animales', PREFIJO_TROPA + l)} title="Ver esta tropa en Animales">
                <span className="t">{l}</span>
                <span className="barra"><span style={{ width: `${Math.round((n * 100) / maxLote)}%`, background: colorTropa(l, animales.map((x) => x.lote)) }} /></span>
                <span className="n">{num(n)}</span>
              </button>
            ))}
            {c.lotes.length > 14 && <span className="suave">… y {num(c.lotes.length - 14)} tropas más</span>}
          </div>
        </section>
        <section className="panel c4">
          <div className="cabeza"><span className="etiqueta-seccion">Registros · Por raza</span><span style={{ fontSize: 13 }}><strong>{num(c.conRegistro)}</strong> con registro</span></div>
          <div className="leyenda">
            <span><i style={{ background: COLR.L }} />L.A.</span><span><i style={{ background: COLR.A }} />Tradicional · Aceptado</span><span><i style={{ background: COLR.P }} />Pendiente</span><span><i style={{ background: COLR.R }} />Rechazado</span><span><i style={{ background: COLR.S }} />Sin registro</span>
          </div>
          <div className="lista-lineas">
            {c.reg.map((r) => {
              const tradOtros = Math.max(0, r.trad - r.aceptados - r.pendientes - r.rechazados);
              const segs = [[r.la, COLR.L], [r.aceptados + tradOtros, COLR.A], [r.pendientes, COLR.P], [r.rechazados, COLR.R], [r.sin, COLR.S]] as [number, string][];
              return (
                <div key={r.raza} className="linea" style={{ display: 'grid', gridTemplateColumns: '78px minmax(0, 1fr) 90px', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{r.raza}</span>
                  <span className="segmentos">{segs.map(([n, col], k) => <span key={k} style={{ width: `${(100 * n) / Math.max(1, r.n)}%`, background: col }} />)}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, textAlign: 'right', whiteSpace: 'nowrap' }}>{num(r.n - r.sin)} de {num(r.n)}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="doce">
        <section className="panel raya c6" style={{ '--color': '#C2477E' } as CSSProperties}>
          <div className="cabeza"><span className="etiqueta-seccion">Próximas a parir</span><span className="sub">30 días</span></div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}><span className="numero-medio" style={{ color: '#6B1F4A' }}>{num(c.parir.length)}</span><span className="sub muted">{c.parir.filter((a) => a.partoProbable! < hoy).length ? `${num(c.parir.filter((a) => a.partoProbable! < hoy).length)} con la fecha pasada` : 'según el parto probable'}</span></div>
          <div className="lista-lineas">
            {c.parirGrupos.slice(0, 6).map((g) => (
              <button key={g.lote} onClick={() => ir('animales', 'Parto atrasado')} style={{ display: 'grid', gridTemplateColumns: '32px minmax(0, 1fr)', gap: 8 }}>
                <span style={{ fontSize: 20, fontWeight: 800, color: g.atr ? '#7A1A12' : '#6B1F4A' }}>{num(g.n)}</span>
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><span style={{ fontWeight: 700 }}>{g.lote}</span><span className="suave" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.d}</span></span>
              </button>
            ))}
            {!c.parir.length && <span className="linea muted" style={{ fontSize: 13 }}>Ningún parto probable en los próximos 30 días.</span>}
          </div>
        </section>
        <section className="panel raya c6" style={{ '--color': '#1c5d7a' } as CSSProperties}>
          <div className="cabeza"><span className="etiqueta-seccion">Próximas fechas de trabajo</span><span className="sub">Jornadas, pesajes y refuerzos · 30 días</span></div>
          <div className="lista-lineas">
            {proximas.map((x, i) => (
              <button key={i} className="fila-fecha" onClick={x.ir}>
                <span className="dia" style={colorFecha(x.nivel)}><b>{diaCorto(x.fecha).dia}</b>{diaCorto(x.fecha).mes}</span>
                <span className="txt"><span>{x.t}</span><span>{x.d}</span></span>
              </button>
            ))}
            {!proximas.length && <span className="linea muted" style={{ fontSize: 13 }}>Ninguna jornada ni refuerzo en los próximos 30 días.</span>}
          </div>
          <div><button className="boton chico" onClick={() => ir('calendario')}>Ver todo en el CALENDARIO (partos, protocolos, plazos…)</button></div>
        </section>
      </div>

      <Preguntar datos={datos} ir={ir} compacto />

      {/* alertas (más chicas, debajo de los números) */}
      <section className="inicio-alertas">
        <AlertasVacunasInicio datos={datos} ir={ir} />
        {/* v0.9.21: casos sanitarios abiertos y notas de la manga sin ver */}
        <AvisosCasosYNotas datos={datos} ir={ir} />
        {planes.filter((x) => x.estado.nivel === 'atrasado' || x.estado.nivel === 'hoy').map((x) => (
          <button key={x.plan.id} className={'alerta-chica ' + (x.estado.nivel === 'atrasado' ? 'roja' : 'ambar')} onClick={() => abrirPlan(x.plan.id)}>
            <b>Toca pesar «{x.plan.nombre}»</b> · {x.estado.texto} · {num(x.plan.animales.length)} animales
          </button>
        ))}
        <section className="panel raya alertas-animales" style={{ '--color': '#B42318' } as CSSProperties}>
          <div className="cabeza"><span className="etiqueta-seccion">Alertas</span><span className="sub">{num(conAlertas)} animales · Toca una para verlos</span></div>
          <div className="lista-lineas">
            {porTipo.map(([t, n]) => (
              <button key={t} className="fila-alerta" onClick={() => ir('animales', t)}>
                <span className="punto" style={{ background: /atrasado|repetido|Paradero/i.test(t) ? '#B42318' : '#C98A12' }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t}</span>
                <span className="n" style={{ color: /atrasado|repetido|Paradero/i.test(t) ? '#B42318' : '#C98A12' }}>{num(n)}</span>
              </button>
            ))}
            {/* v0.9.33 Cumplimiento de partos: atrasadas sin parto anotado (hasta que el dueño confirme) */}
            {faltaRaza > 0 && <button className="fila-alerta" onClick={() => ir('reproduccion')}><span className="punto" style={{ background: '#C0392B' }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Servicios sin la raza del ternero por nacer (falta la raza de un padre)</span><span className="n" style={{ color: '#C0392B' }}>{num(faltaRaza)}</span></button>}
            {atrasadas.length > 0 && <button className="fila-alerta" onClick={() => ir('nacimientos', 'atrasadas')}><span className="punto" style={{ background: '#C98A12' }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Partos atrasados: más de {TOLERANCIA_PARTO} días sin parto anotado</span><span className="n" style={{ color: '#C98A12' }}>{num(atrasadas.length)}</span></button>}
            {/* v0.9 PRODUCCIÓN LECHERA */}
            {lecheAl.pico.length > 0 && <button className="fila-alerta" onClick={() => ir('leche', 'pico')}><span className="punto" style={{ background: '#15807A' }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Leche: vacas en su pico productivo</span><span className="n" style={{ color: '#15807A' }}>{num(lecheAl.pico.length)}</span></button>}
            {lecheAl.abiertas.length > 0 && <button className="fila-alerta" onClick={() => ir('leche', 'abiertas')}><span className="punto" style={{ background: '#B42318' }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Leche: más de {LIMITE_ABIERTOS} días abiertas</span><span className="n" style={{ color: '#B42318' }}>{num(lecheAl.abiertas.length)}</span></button>}
            {!porTipo.length && !lecheAl.pico.length && !lecheAl.abiertas.length && !atrasadas.length && <span className="linea muted" style={{ fontSize: 13 }}>Sin alertas.</span>}
          </div>
        </section>
      </section>

      <Respaldos datos={datos} respaldar={respaldar} respaldando={respaldando} msg={respaldoMsg} />
    </div>
    </div>
  );
}

function Respaldos({ datos, respaldar, respaldando, msg }: {
  datos: Datos; respaldar: () => void; respaldando: boolean; msg: { ok: boolean; txt: string } | null;
}) {
  const { info } = datos;
  return (
    <div className="tarjeta">
      <h2>Respaldos y base de datos</h2>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 480px' }}>
          <span className="muted">
            La app crea un respaldo automático cada día que se abre y otro antes de cada importación. Nada se borra.
          </span>
          {info?.ultimoRespaldo && (
            <span className="suave">
              Último: {info.ultimoRespaldo.nombre} · {tamano(info.ultimoRespaldo.bytes)}
            </span>
          )}
          <span className="suave">Carpeta de respaldos:</span>
          <span className="ruta">{info?.rutaRespaldos ?? '—'}</span>
          <span className="suave">Base de datos:</span>
          <span className="ruta">{info?.rutaBd ?? '—'}</span>
        </div>
        <button className="boton" onClick={respaldar} disabled={respaldando}>
          {respaldando ? 'Creando respaldo…' : 'Crear respaldo ahora'}
        </button>
      </div>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} style={{ marginTop: 12 }}>{msg.txt}</div>}
    </div>
  );
}

/** v0.9.21: «3 casos sanitarios abiertos» y «7 notas pendientes para la próxima pasada»; cada uno abre su lista en ANIMALES. */
function AvisosCasosYNotas({ datos, ir }: { datos: Datos; ir: (p: Pantalla, x?: string) => void }) {
  const notas = useAlertasManga();
  const activos = new Set(datos.animales.filter((a) => a.estado === 'Activo').map((a) => a.id));
  const pend = notas.filter((n) => !n.vista && activos.has(n.animalId));
  const casos = casosAbiertos(datos);
  return (
    <>
      {casos.length > 0 && (
        <button className="alerta-chica roja" onClick={() => ir('animales', 'casos')}>
          <b>{num(casos.length)} {casos.length === 1 ? 'caso sanitario abierto' : 'casos sanitarios abiertos'}</b> · {[...new Set(casos.map((c) => c.enfermedad))].slice(0, 4).join(', ')} · Siguen hasta marcarlos «Resuelto» en SANIDAD
        </button>
      )}
      {pend.length > 0 && (
        <button className="alerta-chica ambar" onClick={() => ir('animales', 'notas')}>
          <b>{num(pend.length)} {pend.length === 1 ? 'nota pendiente' : 'notas pendientes'} para la próxima pasada</b> · {num(new Set(pend.map((n) => n.animalId)).size)} animales · Toca para ver la lista
        </button>
      )}
    </>
  );
}
