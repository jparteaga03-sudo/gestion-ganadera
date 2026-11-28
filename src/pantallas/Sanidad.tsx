// SANIDAD por submódulos (decisión del 25/10/2026): al entrar se ven las tarjetas con dibujo de cada submódulo —
// historial sanitario de un animal (el principal), vacunas, desparasitaciones, suplementos y vitaminas, tratamientos,
// refuerzos y trabajos próximos, animales enfermos— y al final pasar lo sanitario del Excel, productos, todos los
// trabajos y el resumen de hoy. Lo aplicado sale de tu Excel (se pasa una vez) y de la manga.
import { useMemo, useState } from 'react';
import { esPreventivo, pruebaPendiente, refuerzos, resumirTrabajosSanidad, ultimaPrueba } from '../../packages/reglas/src/sanidad.ts';
import { diasEntre, fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { num } from '../util.ts';
import type { NombreDibujo, Tarjeta } from '../componentes/Dibujos.tsx';
import { CabeceraSub, Submodulos } from '../componentes/Dibujos.tsx';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from './Identidad.tsx';
import { PestanaBrucelosis } from './sanidad/Brucelosis.tsx';
import { CasosSanitarios } from './sanidad/Casos.tsx';
import { casosAbiertos } from '../datos/infoAnimal.ts';
import { enOrdeno, esLoteAislado, esPruebaBrucelosis, indiceSanidad, relativo, retirosHoy } from './sanidad/comun.tsx';
import { PestanaHoja } from './sanidad/Hoja.tsx';
import type { PestanaSan } from './sanidad/Panel.tsx';
import { PestanaPanel } from './sanidad/Panel.tsx';
import { PasarSanidad } from './sanidad/Pasar.tsx';
import { SubmoduloTipo, tipoDeEvento } from './sanidad/PorTipo.tsx';
import { PestanaProductos } from './sanidad/Productos.tsx';
import { PestanaRefuerzos } from './sanidad/Refuerzos.tsx';
import { PestanaRetiro } from './sanidad/Retiro.tsx';
import { PestanaTrabajos } from './sanidad/Trabajos.tsx';
import { ResultadosPruebas } from './sanidad/Resultados.tsx';
import { CajaAlertasVacunas, VacunasObligatorias, lineaVacunas, tomarVacunasObligatorias, useReglasVacunas, useResultadosVacunas } from './sanidad/Obligatorias.tsx';
import { BotonTrabajoAislado } from './aislados/AccionesAnimal.tsx';
import { competenciaDe } from '../datos/aislados.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Aviso = { ok: boolean; texto: string; ruta?: string };

export default function Sanidad({ datos, ir, recargar }: Props) {
  const [pedida] = useState(() => tomarVacunasObligatorias());
  const [reglaSel, setReglaSel] = useState<string | null>(pedida);
  const [vista, setVista] = useState<Vista>(pedida ? 'obligatorias' : 'hub');
  const [pasar, setPasar] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const ix = useMemo(() => indiceSanidad(datos), [datos.animales, datos.productos, datos.sanidad]);
  const imp = datos.importaciones.find((i) => i.id === datos.info?.ultimaImportacion?.id) ?? datos.importaciones[0] ?? null;
  const { reglas } = useReglasVacunas();
  const obligatorias = useResultadosVacunas(datos, ix, reglas);
  const delExcel = useMemo(() => datos.sanidad.filter((e) => e.origen.startsWith('Excel')).length, [datos.sanidad]);
  // la línea de cada tarjeta, con números de hoy
  const c = useMemo(() => {
    const hoy = datos.hoy;
    const linea: Partial<Record<Vista, string>> = {};
    const insignia: Partial<Record<Vista, string>> = {};
    const alerta: Partial<Record<Vista, boolean>> = {};
    const porTipo = (tipo: string) => {
      const evs = datos.sanidad.filter((e) => tipoDeEvento(ix, e) === tipo);
      const t = new Set(evs.map((e) => e.trabajo || 'Sin trabajo')).size;
      const u = evs.map((e) => e.fecha).filter(Boolean).sort().pop();
      return evs.length ? `${num(t)} trabajos · ${num(new Set(evs.map((e) => e.animalId)).size)} animales${u ? ` · Último ${fmt(u)}` : ''}` : 'ninguno todavía';
    };
    linea.historial = `${num(new Set(datos.sanidad.map((e) => e.animalId)).size)} animales con historia sanitaria · Busca uno`;
    linea.vacunas = porTipo('Vacuna');
    linea.desparasitaciones = porTipo('Desparasitación');
    linea.suplementos = porTipo('Vitamina o mineral');
    linea.tratamientos = porTipo('Tratamiento');
    const grupos = refuerzos(ix.resumen, ix.esActual).filter((g) => g.pendientes.length);
    const ya = grupos.filter((g) => g.toca && g.toca <= hoy).length;
    const pronto = grupos.filter((g) => g.toca && g.toca > hoy && diasEntre(hoy, g.toca) <= 30).length;
    const ret = retirosHoy(ix, hoy);
    const ob = lineaVacunas(obligatorias);
    linea.refuerzos = `${num(ya)} refuerzos ya tocan · ${num(pronto)} en 30 días · ${num(new Set(ret.map((r) => r.animal)).size)} con retiro${ob.ya ? ` · ${num(ob.ya)} con vacuna obligatoria` : ''}`;
    if (ya || ob.ya) { insignia.refuerzos = num(ya + ob.ya); alerta.refuerzos = true; }
    linea.obligatorias = ob.linea;
    if (ob.ya) { insignia.obligatorias = num(ob.ya); alerta.obligatorias = true; }
    const pos = [...ultimaPrueba(ix.resumen.filter((r) => esPruebaBrucelosis(ix, r.e))).values()].filter((e) => e.resultado === 'Positivo' && ix.esActual(e.animal));
    const fuera = pos.filter((e) => !esLoteAislado(ix.porId.get(e.animal)?.lote ?? '')).length;
    const trat = datos.sanidad.filter((e) => e.tipo === 'tratamiento' && !esPreventivo(e.producto) && e.fecha && diasEntre(e.fecha, hoy) <= 30 && ix.esActual(e.animalId));
    const casos = casosAbiertos(datos);
    linea.enfermos = `${num(casos.length)} casos abiertos · ${num(pos.length)} positivas a brucelosis${fuera ? ` (${num(fuera)} fuera del lote aislado)` : ''} · ${num(new Set(trat.map((e) => e.animalId)).size)} en tratamiento`;
    if (pos.length || casos.length) { insignia.enfermos = num(pos.length + casos.length); alerta.enfermos = casos.length > 0 || fuera > 0 || pos.some((e) => enOrdeno(ix.porId.get(e.animal))); }
    const pend = datos.sanidad.filter((e) => e.tipo === 'prueba' && pruebaPendiente(e.resultado));
    linea.resultados = pend.length ? `${num(pend.length)} pruebas esperan su resultado · ${num(new Set(pend.map((e) => e.trabajo)).size)} trabajos` : 'Ninguna prueba espera resultado';
    if (pend.length) { insignia.resultados = num(pend.length); alerta.resultados = true; }
    linea.trabajos = `${num(resumirTrabajosSanidad(ix.resumen).length)} trabajos (todos los tipos)`;
    const sinRetiro = datos.productos.filter((p) => p.tipo !== 'Prueba' && (p.retiroLeche === null || p.retiroCarne === null)).length;
    linea.productos = `${num(datos.productos.length)} productos${sinRetiro ? ` · Faltan ${num(sinRetiro)} retiros` : ''}`;
    if (sinRetiro) { insignia.productos = `Faltan ${num(sinRetiro)}`; alerta.productos = true; }
    linea.resumen = 'Lo que hay que mirar hoy y en los próximos 30 días';
    return { linea, insignia, alerta };
  }, [datos.sanidad, datos.productos, datos.hoy, datos.trabajos, datos.animales, ix, obligatorias]);

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>
            Importa tu Excel: después, en SANIDAD, se pasan las vacunas, desparasitaciones, vitaminas, tratamientos y la prueba de brucelosis.
          </p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }
  if (imp && !imp.versionApp) {
    return (
      <div className="pagina">
        <div className="aviso error">
          <strong>Primero vuelve a importar tu Excel.</strong>
          <span>Estos datos se importaron con la versión 0.1, que leía las columnas por su posición.</span>
          <div><button className="boton chico" onClick={() => ir('importar')}>Importar de nuevo</button></div>
        </div>
      </div>
    );
  }

  const avisoCaja = aviso && (
    <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}>
      <strong>{aviso.texto}</strong>
      {aviso.ruta && <span className="ruta">Respaldo previo: {aviso.ruta}</span>}
    </div>
  );

  if (imp && (pasar || !datos.sanidad.length)) {
    return (
      <div className="pagina ancha">
        {avisoCaja}
        <PasarSanidad
          datos={datos} imp={imp} hayEventos={delExcel > 0} volver={datos.sanidad.length ? () => setPasar(false) : undefined}
          listo={async (r) => {
            await recargar();
            setPasar(false);
            setVista('hub');
            setAviso({
              ok: true,
              texto: `Guardado: ${num(r.insertados)} aplicaciones, tratamientos y pruebas.` + (r.productosNuevos ? ` ${num(r.productosNuevos)} productos nuevos en Productos.` : '') +
                (r.anulados ? ` Lo que se había pasado antes (${num(r.anulados)}) quedó anulado.` : ''),
              ruta: r.respaldo ?? undefined,
            });
          }}
          fallo={(t) => setAviso({ ok: false, texto: 'No se guardó nada (la base quedó como estaba): ' + t })}
        />
      </div>
    );
  }

  const sub = SUBS.find((x) => x.k === vista);
  if (vista !== 'hub' && sub) {
    return (
      <div className="pagina">
        <CabeceraSub modulo="Sanidad" titulo={sub.t} dibujo={sub.dibujo} color={sub.color} volver={() => setVista('hub')} />
        {avisoCaja}
        {vista === 'historial' && <PestanaHoja datos={datos} ix={ix} />}
        {vista === 'vacunas' && <SubmoduloTipo datos={datos} ix={ix} tipo="Vacuna" nombre="Vacunas" />}
        {vista === 'desparasitaciones' && <SubmoduloTipo datos={datos} ix={ix} tipo="Desparasitación" nombre="Desparasitaciones" />}
        {vista === 'suplementos' && <SubmoduloTipo datos={datos} ix={ix} tipo="Vitamina o mineral" nombre="Suplementos y vitaminas" />}
        {vista === 'tratamientos' && <SubmoduloTipo datos={datos} ix={ix} tipo="Tratamiento" nombre="Tratamientos" />}
        {vista === 'refuerzos' && (
          <>
            <CajaAlertasVacunas resultados={obligatorias} ver={(id) => { setReglaSel(id); setVista('obligatorias'); }} />
            <PestanaRefuerzos datos={datos} ix={ix} recargar={recargar} />
            <h2 style={{ marginTop: 8 }}>Retiro de leche y carne</h2>
            <PestanaRetiro datos={datos} ix={ix} irProductos={() => setVista('productos')} sinLista />
          </>
        )}
        {vista === 'enfermos' && (
          <>
            <CasosSanitarios datos={datos} recargar={recargar} />
            <PestanaBrucelosis datos={datos} ix={ix} />
            <EnTratamiento datos={datos} ix={ix} />
          </>
        )}
        {vista === 'obligatorias' && <VacunasObligatorias key={reglaSel ?? ''} datos={datos} ix={ix} ir={ir} recargar={recargar} inicial={reglaSel} />}
        {vista === 'resultados' && <ResultadosPruebas datos={datos} ix={ix} recargar={recargar} />}
        {vista === 'trabajos' && <PestanaTrabajos datos={datos} ix={ix} />}
        {vista === 'productos' && <PestanaProductos datos={datos} recargar={recargar} />}
        {vista === 'resumen' && <PestanaPanel datos={datos} ix={ix} ir={(p) => setVista(DE_PESTANA[p])} />}
      </div>
    );
  }

  const animales = new Set(datos.sanidad.map((e) => e.animalId)).size;
  const tarjetas: Tarjeta[] = SUBS.map((x) => ({ t: x.t, dibujo: x.dibujo, color: x.color, n: c.linea[x.k] ?? '', insignia: c.insignia[x.k], alerta: c.alerta[x.k], ir: () => { setAviso(null); setVista(x.k); } }));
  tarjetas.splice(SUBS.findIndex((x) => x.k === 'trabajos'), 0, { t: 'Pasar lo sanitario del Excel', dibujo: 'excel', color: '#4a5868', n: delExcel ? `${num(delExcel)} aplicaciones pasadas · Volver a pasar` : 'Todavía no se pasó', ir: () => { setAviso(null); setPasar(true); } });
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>SANIDAD</h1>
          <span className="muted">
            {num(datos.sanidad.length)} aplicaciones, tratamientos y pruebas de {num(animales)} animales{imp ? `, de tu Excel importado el ${fmt(imp.fecha)}` : ''}.
          </span>
        </div>
        <BotonTrabajoAislado datos={datos} recargar={recargar} competencia={competenciaDe('sanidad')!} />
      </div>
      {avisoCaja}
      <Submodulos tarjetas={tarjetas} />
    </div>
  );
}

type Vista = 'hub' | 'historial' | 'vacunas' | 'desparasitaciones' | 'suplementos' | 'tratamientos' | 'refuerzos' | 'obligatorias' | 'enfermos' | 'resultados' | 'trabajos' | 'productos' | 'resumen';

/** Orden de las tarjetas: el historial de un animal primero (el principal), luego cada tipo y las alertas. */
const SUBS: { k: Vista; t: string; dibujo: NombreDibujo; color: string }[] = [
  { k: 'historial', t: 'Historial sanitario de un animal', dibujo: 'lupa', color: '#1c5d7a' },
  { k: 'vacunas', t: 'Vacunas', dibujo: 'jeringa', color: '#1E7A4C' },
  { k: 'desparasitaciones', t: 'Desparasitaciones', dibujo: 'desparasitante', color: '#8A5A2B' },
  { k: 'suplementos', t: 'Suplementos y vitaminas', dibujo: 'suplemento', color: '#C98A12' },
  { k: 'tratamientos', t: 'Tratamientos veterinarios', dibujo: 'tratamiento', color: '#0E7490' },
  { k: 'refuerzos', t: 'Refuerzos y trabajos próximos', dibujo: 'campana', color: '#6B4FBB' },
  { k: 'obligatorias', t: 'Vacunas obligatorias', dibujo: 'jeringa', color: '#C2410C' },
  { k: 'enfermos', t: 'Animales enfermos', dibujo: 'alerta', color: '#B42318' },
  { k: 'resultados', t: 'Resultados de pruebas', dibujo: 'probeta', color: '#7C3AED' },
  { k: 'trabajos', t: 'Todos los trabajos sanitarios', dibujo: 'campana-trabajo', color: '#334155' },
  { k: 'productos', t: 'Productos', dibujo: 'catalogo', color: '#4a5868' },
  { k: 'resumen', t: 'Resumen de hoy', dibujo: 'calendario', color: '#1F4E9A' },
];

/** Las tarjetas del resumen de hoy (antes «Panel») llevan al submódulo que corresponde. */
const DE_PESTANA: Record<PestanaSan, Vista> = {
  panel: 'resumen', trabajos: 'trabajos', refuerzos: 'refuerzos', brucelosis: 'enfermos', retiro: 'refuerzos', productos: 'productos', hoja: 'historial',
};

/** Animales en tratamiento con retiro vigente hoy (están enfermos o recién tratados). */
function EnTratamiento({ datos, ix }: { datos: Datos; ix: ReturnType<typeof indiceSanidad> }) {
  const hoy = datos.hoy;
  const filas = useMemo(() => {
    const trat = new Set(datos.sanidad.filter((e) => e.tipo === 'tratamiento').map((e) => e.id));
    return retirosHoy(ix, hoy).filter((r) => trat.has(r.evento));
  }, [datos.sanidad, ix, hoy]);
  const ultimos = useMemo(() => datos.sanidad.filter((e) => e.tipo === 'tratamiento' && !esPreventivo(e.producto) && e.fecha && diasEntre(e.fecha, hoy) <= 30 && ix.esActual(e.animalId)), [datos.sanidad, ix, hoy]);
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2>En tratamiento ({num(new Set([...filas.map((r) => r.animal), ...ultimos.map((e) => e.animalId)]).size)})</h2>
      <span className="muted">Tratados en los últimos 30 días o con retiro de leche o carne vigente hoy.</span>
      <TablaDatos filas={ultimos.sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''))} clave={(e) => e.id} vacio="Ningún animal tratado en los últimos 30 días." columnas={[
        { titulo: 'Animal', valor: (e) => { const a = ix.porId.get(e.animalId); return a ? textoAnimal(a) : ''; }, celda: (e) => { const a = ix.porId.get(e.animalId); return a ? <ChipAnimal a={a} /> : '—'; } },
        { titulo: 'En ordeño', valor: (e) => (enOrdeno(ix.porId.get(e.animalId)) ? 'Sí' : 'No') },
        { titulo: 'Fecha', valor: (e) => e.fecha ?? '', celda: (e) => fmt(e.fecha) },
        { titulo: 'Producto', valor: (e) => ix.nombre(e.productoId, e.producto) },
        { titulo: 'Motivo', valor: (e) => e.motivo },
        { titulo: 'Retiro hasta', valor: (e) => { const r = filas.find((x) => x.evento === e.id); return r ? [r.leche && `Leche ${fmt(r.leche)}`, r.carne && `Carne ${fmt(r.carne)}`].filter(Boolean).join(' · ') : ''; }, celda: (e) => { const r = filas.find((x) => x.evento === e.id); return r ? <>{[r.leche && `Leche ${fmt(r.leche)}`, r.carne && `Carne ${fmt(r.carne)}`].filter(Boolean).join(' · ')} <span className="suave">({relativo(r.leche ?? r.carne, hoy)})</span></> : '—'; } },
      ]} />
    </div>
  );
}
