// ASOCEBÚ: comunicaciones de servicio y de nacimiento armadas por la app a partir de los servicios y nacimientos (solo
// padre y madre con registro), con su plazo (15 días la de servicio, 45 la de nacimiento) y su número correlativo; las ya
// enviadas por fuera se marcan sin armar documento. Producción de embriones (FIV); estado de registro de cada animal (RGN,
// RGD y L.A., con revisión en bloque); donantes con su puntaje; las plantillas oficiales; y cómo se ve el trabajo en la manga.
// Se entra por submódulos con su dibujo, como REPRODUCCIÓN y SANIDAD.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { clavesHechas } from '../datos/asocebuQuitados.ts';
import type { Plazo } from '../../packages/reglas/src/asocebu.ts';
import { agruparNacimientos, agruparServicios, estadosActuales, nacimientosParaCdn, serviciosParaCds } from '../../packages/reglas/src/asocebu.ts';
import { indiceFamilia } from '../../packages/reglas/src/familia.ts';
import type { Datos, Pantalla } from '../App.tsx';
import type { NombreDibujo, Tarjeta } from '../componentes/Dibujos.tsx';
import { CabeceraSub, Dibujo, Submodulos } from '../componentes/Dibujos.tsx';
import * as api from '../datos/api.ts';
import type { DatosAsocebu } from '../datos/asocebu.ts';
import { leerAsocebu } from '../datos/asocebu.ts';
import { indiceToros } from '../datos/toros.ts';
import { num } from '../util.ts';
import type { Ctx } from './asocebu/comun.tsx';
import { PestanaNacimientos, PestanaServicios } from './asocebu/Comunicaciones.tsx';
import { PestanaDonantes } from './asocebu/Donantes.tsx';
import { PestanaEmbriones } from './asocebu/Embriones.tsx';
import { VistaMangaAsocebu } from './asocebu/MangaAsocebu.tsx';
import { PestanaPlantillas } from './asocebu/Plantillas.tsx';
import { PestanaRegistros } from './asocebu/Registros.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  /** Vuelve a leer los datos de la app (al guardar el RGN de los terneros). */
  recargar?: () => Promise<void>;
}

type Vista = 'hub' | 'servicio' | 'nacimiento' | 'registros' | 'donantes' | 'embriones' | 'plantillas' | 'manga';
const SUBS: { k: Exclude<Vista, 'hub'>; t: string; dibujo: NombreDibujo; color: string }[] = [
  { k: 'servicio', t: 'Comunicaciones de servicio', dibujo: 'pajuela', color: '#1F4E9A' },
  { k: 'nacimiento', t: 'Comunicaciones de nacimiento', dibujo: 'parto', color: '#1E7A4C' },
  { k: 'registros', t: 'Registros (RGN · RGD · L.A.)', dibujo: 'medalla', color: '#C98A12' },
  { k: 'manga', t: 'Trabajo ASOCEBÚ en la manga', dibujo: 'manga', color: '#8A5A2B' },
  { k: 'donantes', t: 'Donantes y genealogía', dibujo: 'arbol', color: '#6B4FBB' },
  { k: 'embriones', t: 'Embriones FIV', dibujo: 'embrion', color: '#0E7490' },
  { k: 'plantillas', t: 'Plantillas y datos', dibujo: 'catalogo', color: '#4a5868' },
];

const resumenPlazos = (ps: Plazo[]) => ({ vencidos: ps.filter((p) => p.estado === 'vencido').length, porVencer: ps.filter((p) => p.estado === 'por vencer').length, total: ps.length });

export default function Asocebu({ datos, ir, recargar }: Props) {
  const [vista, setVista] = useState<Vista>('hub');
  const [aso, setAso] = useState<DatosAsocebu | null>(null);
  const [error, setError] = useState('');
  const recargarAso = useCallback(async () => {
    try { setAso(await leerAsocebu()); } catch (err) { setError(api.textoError(err)); }
  }, []);
  useEffect(() => { void recargarAso(); }, [recargarAso]);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const familia = useMemo(() => indiceFamilia(datos.animales), [datos.animales]);
  const toros = useMemo(() => indiceToros(datos.toros), [datos.toros]);
  const conteo = useMemo(() => {
    if (!aso) return null;
    const hechas = clavesHechas(new Set(aso.documentos.flatMap((d) => d.claves)), datos.trabajos);
    const ya = new Set(datos.asocebu.map((r) => r.animalId).filter((x): x is string => !!x));
    const serv = agruparServicios(serviciosParaCds(datos.animales, datos.eventos, toros.rgd, hechas, {}, toros.nombre), datos.hoy);
    const nac = agruparNacimientos(nacimientosParaCdn(datos.animales, datos.eventos, familia, toros.rgd, hechas, ya, datos.hoy), datos.hoy);
    const act = estadosActuales(aso.estados);
    let pendRgn = 0, pendRgd = 0;
    for (const x of act.values()) { if (x.RGN?.estado === 'Pendiente') pendRgn++; if (x.RGD?.estado === 'Pendiente') pendRgd++; }
    return {
      serv: resumenPlazos(serv.map((g) => g.plazo)), nac: resumenPlazos(nac.map((g) => g.plazo)), terneros: nac.reduce((a, g) => a + g.filas.length, 0),
      pendRgn, pendRgd, marcadas: aso.documentos.filter((d) => d.datos.marcada === true).length,
    };
  }, [aso, datos.animales, datos.eventos, datos.asocebu, datos.hoy, familia, toros, datos.trabajos]);

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>Importa tu Excel (y tu archivo de terneros de ASOCEBÚ): las comunicaciones salen de los servicios y nacimientos.</p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }
  const ctx: Ctx | null = aso ? { datos, aso, recargarAso, recargarDatos: recargar, equipo: { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }, porId, familia, toros } : null;

  const sub = SUBS.find((x) => x.k === vista);
  if (sub) {
    return (
      <div className="pagina">
        <CabeceraSub modulo="ASOCEBÚ" titulo={sub.t} dibujo={sub.dibujo} color={sub.color} volver={() => setVista('hub')} />
        {error && <div className="aviso error"><span>{error}</span></div>}
        {!ctx && !error && <p className="muted">Cargando…</p>}
        {ctx && vista === 'servicio' && <PestanaServicios ctx={ctx} />}
        {ctx && vista === 'nacimiento' && <PestanaNacimientos ctx={ctx} />}
        {ctx && vista === 'registros' && <PestanaRegistros ctx={ctx} />}
        {ctx && vista === 'manga' && <VistaMangaAsocebu ctx={ctx} irJornada={() => ir('jornada')} />}
        {ctx && vista === 'donantes' && <PestanaDonantes ctx={ctx} />}
        {ctx && vista === 'embriones' && <PestanaEmbriones ctx={ctx} />}
        {ctx && vista === 'plantillas' && <PestanaPlantillas ctx={ctx} />}
      </div>
    );
  }

  const c = conteo;
  const plazoTxt = (p: { vencidos: number; porVencer: number; total: number }, que: string) =>
    !p.total ? `Nada por comunicar` : `${num(p.total)} ${que} por comunicar${p.vencidos ? ` · ${num(p.vencidos)} vencidas` : ''}`;
  const linea: Record<string, string> = c && aso ? {
    servicio: plazoTxt(c.serv, c.serv.total === 1 ? 'comunicación' : 'comunicaciones'),
    nacimiento: c.terneros ? `${num(c.terneros)} terneros por comunicar (${num(c.nac.total)} camadas)` : 'Ningún ternero por comunicar',
    registros: `${num(c.pendRgn)} RGN y ${num(c.pendRgd)} RGD pendientes de revisión`,
    manga: 'Cómo se ve en la manga y qué le falta a cada animal',
    donantes: `${num(new Set(aso.sesiones.map((s) => s.donanteId).filter(Boolean)).size)} donantes con aspiraciones · Puntaje automático`,
    embriones: `${num(aso.sesiones.length)} sesiones anotadas`,
    plantillas: `${num(aso.plantillas.length)} de 5 plantillas oficiales cargadas · Datos fijos del criador`,
  } : {};
  const insignia: Record<string, string | undefined> = c ? {
    servicio: c.serv.porVencer ? `${num(c.serv.porVencer)} por vencer` : undefined,
    nacimiento: c.nac.porVencer ? `${num(c.nac.porVencer)} por vencer` : undefined,
    registros: c.pendRgn + c.pendRgd ? num(c.pendRgn + c.pendRgd) : undefined,
  } : {};
  const tarjetas: Tarjeta[] = SUBS.map((x) => ({ t: x.t, dibujo: x.dibujo, color: x.color, n: linea[x.k] ?? '…', insignia: insignia[x.k], alerta: x.k === 'servicio' || x.k === 'nacimiento', ir: () => setVista(x.k) }));
  return (
    <div className="pagina">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ color: '#1b5e2a', display: 'inline-flex' }}><Dibujo nombre="asocebu" tam={40} /></span>ASOCEBÚ</h1>
        <span className="muted">Comunicaciones de servicio (15 días) y de nacimiento (45 días) armadas desde tus servicios y nacimientos, con número correlativo; registros, donantes, embriones y el trabajo en la manga.{c?.marcadas ? ` ${num(c.marcadas)} marcadas como ya enviadas.` : ''}</span>
      </div>
      {error && <div className="aviso error"><span>{error}</span></div>}
      {c && (c.serv.porVencer + c.nac.porVencer > 0) && (
        <div className="aviso atencion">
          <strong>{num(c.serv.porVencer + c.nac.porVencer)} {c.serv.porVencer + c.nac.porVencer === 1 ? 'comunicación vence' : 'comunicaciones vencen'} en 10 días o menos</strong>
          <span>Las de antes de usar la app que ya mandaste, márcalas como enviadas dentro de cada comunicación: dejan de avisar.</span>
        </div>
      )}
      <Submodulos tarjetas={tarjetas} />
    </div>
  );
}
