// NACIMIENTOS › «Partos y nacimientos» (pedido del 23/11/2026, punto 9): en una sola pestaña, arriba el cumplimiento de
// partos y abajo TODOS los nacimientos que la app conoce —los del inventario (Excel) y los registrados en la app—, del más
// nuevo al más viejo, con filtro por fechas y por el trabajo reproductivo que los dio (IATF, IA, FIV, TE, monta). Debajo,
// nacidos por mes y peso al nacer de lo que queda filtrado. Reemplaza a «Historial de partos» y «Nacidos y peso al nacer».
import { useMemo, useState } from 'react';
import { leerFecha } from '../../../packages/reglas/src/campos.ts';
import { indiceFamilia } from '../../../packages/reglas/src/familia.ts';
import { DIAS_GESTACION, DIAS_GESTACION_TE } from '../../../packages/reglas/src/gestacion.ts';
import type { Parto } from '../../../packages/reglas/src/nacimientos.ts';
import { PARTO_SIN_VIVAS, metodoServicio } from '../../../packages/reglas/src/nacimientos.ts';
import { finDeCria } from '../../../packages/reglas/src/produccion.ts';
import { diasEntre, fmt, sumarDias } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { cambiosParaGuardar } from '../../datos/convertir.ts';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import type { Animal, EventoRepro } from '../../datos/tipos.ts';
import { indiceToros } from '../../datos/toros.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, conBaja, registroDe, textoAnimal } from '../Identidad.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import { MarcaMetodo } from './Pendientes.tsx';
import { donanteDe } from '../../datos/proporcionCria.ts';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const mesTxt = (k: string) => `${MESES[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
const kg = (v: number | null | undefined) => (v === null || v === undefined ? '' : `${num(v, 1).replace(',0', '')} kg`);
const equipoDe = (d: Datos) => ({ cabanaId: d.info?.cabanaId ?? 'el-reino', dispositivoId: d.info?.dispositivoId ?? '' });
const FIN: Record<string, string> = { lactando: 'Vivo', desteto: 'Destetado', noDesteto: 'Murió antes del destete', mortinato: 'Muerto al nacer' };
/** Orden de los trabajos reproductivos en el filtro. */
const METODOS = ['IATF', 'IA', 'FIV', 'TE', 'MN', ''];
export const textoMetodo = (m: string) => (m === 'MN' ? 'Monta natural (MN)' : m === 'IA' ? 'Inseminación (IA)' : m === 'TE' ? 'Transferencia (TE)' : m || 'Sin dato');

export interface Nacido {
  clave: string;
  fecha: string;
  cria: Animal | null;
  ternero: string;
  sexo: string;
  raza: string;
  peso: number | null;
  /** Vivo, Destetado, Muerto al nacer, Murió antes del destete. */
  fin: string;
  muertoAlNacer: boolean;
  madre: Animal | null;
  /** FIV / TE: la madre genética (la madre de arriba es la receptora) y cómo está escrita. */
  donante: Animal | null;
  donanteTxt: string;
  padre: string;
  /** IATF, IA, FIV, TE, MN o vacío. */
  metodo: string;
  trabajo: string;
  tipoParto: string;
  origen: 'App' | 'Excel';
  parto: Parto | null;
}

type Periodo = 'todas' | 'mes' | 'pasado' | 'tres' | 'anio' | 'rango';
const PERIODOS: [Periodo, string][] = [['todas', 'Todas las fechas'], ['mes', 'Este mes'], ['pasado', 'El mes pasado'], ['tres', 'Últimos 3 meses'], ['anio', 'Este año'], ['rango', 'Entre dos fechas…']];

/** ¿Nació de una transferencia (FIV o TE)? Su madre es la receptora. */
export const esDeTransferencia = (x: Nacido) => x.metodo === 'FIV' || x.metodo === 'TE' || !!x.donante || !!x.donanteTxt;

/** El registro de la madre genética: en FIV el de la donante (no el de la receptora); en IATF, IA o monta el de la madre. */
export function registroMadreGenetica(x: Nacido): string {
  if (esDeTransferencia(x)) return x.donante ? registroDe(x.donante) || x.donanteTxt : x.donanteTxt || 'Falta la donante';
  return x.madre ? registroDe(x.madre) : '';
}

/** Todos los nacimientos que la app conoce, del más nuevo al más viejo. */
export function nacidosDe(datos: Datos): Nacido[] {
  const porId = new Map(datos.animales.map((a) => [a.id, a]));
  const fam = indiceFamilia(datos.animales);
  const servicios = new Map<string, EventoRepro[]>();
  for (const e of datos.eventos) {
    if ((e.tipo === 'inseminacion' || e.tipo === 'transferencia' || e.tipo === 'monta') && e.fecha && !e.datos?.sinServicio) servicios.set(e.animalId, [...(servicios.get(e.animalId) ?? []), e]);
  }
  // el servicio que la preñó: el más cercano a la gestación (290 días; 283 desde la transferencia), entre 250 y 310
  const servicioDe = (madreId: string, nac: string): EventoRepro | null => {
    let mejor: EventoRepro | null = null, dif = 99;
    for (const e of servicios.get(madreId) ?? []) {
      const d = diasEntre(e.fecha!, nac);
      const g = e.tipo === 'transferencia' ? DIAS_GESTACION_TE : DIAS_GESTACION;
      if (d < 245 || d > 310 || Math.abs(d - g) >= dif) continue;
      mejor = e; dif = Math.abs(d - g);
    }
    return mejor;
  };
  const metodoDe = (e: EventoRepro | null, donante: boolean): string => {
    if (donante) return 'FIV';
    if (!e) return '';
    if (e.tipo === 'inseminacion' && e.tipoProt === 'IATF') return 'IATF';
    if (e.tipo === 'transferencia' && e.tipoProt === 'FIV') return 'FIV';
    return metodoServicio({ tipo: e.tipo, donante: e.donante, programa: e.programa, titulo: e.titulo });
  };
  const L: Nacido[] = [];
  const fila = new Map<string, number>();
  for (const a of datos.animales) {
    if (!a.nacimiento) continue;
    const madreId = fam.madreId.get(a.id);
    // un animal comprado (con procedencia) no nació en la cabaña, salvo que su madre esté en el hato
    if (a.procedencia?.trim() && !madreId) continue;
    const don = fam.donanteId.get(a.id);
    const sv = madreId ? servicioDe(madreId, a.nacimiento) : null;
    // 25/11/2026: en FIV la madre genética es la donante (aunque la receptora tenga registro); en IATF, la madre
    const donTxt = (a.donante ?? '').trim() || (sv?.tipo === 'transferencia' ? sv.donante.trim() : '');
    const donA = (don && don !== madreId ? porId.get(don) : undefined) ?? (sv?.tipo === 'transferencia' && sv.donanteId ? porId.get(sv.donanteId) : undefined) ?? (donTxt ? donanteDe(donTxt, datos.animales) : undefined);
    const fin = FIN[finDeCria({ id: a.id, nacimiento: a.nacimiento, estado: a.estado, categoria: a.categoria, bajaFecha: a.bajaFecha }, datos.hoy)];
    fila.set(a.id, L.length);
    L.push({
      clave: 'a:' + a.id, fecha: a.nacimiento, cria: a, ternero: a.ternero, sexo: a.sexo, raza: a.raza, peso: a.pesoNacimiento ?? null,
      fin, muertoAlNacer: fin === FIN.mortinato, madre: madreId ? porId.get(madreId) ?? null : null, padre: a.padre || sv?.toro || '',
      // la donante de la transferencia tiene que ser de la raza de la cría (si no, la cría no es de ese embrión)
      ...(() => { const deTransf = !(a.donante ?? '').trim() && !(don && don !== madreId); const otraRaza = deTransf && !!donA && !!a.raza && a.raza !== 'Pendiente' && !!donA.raza && donA.raza !== 'Pendiente' && donA.raza !== a.raza; return { donante: donA && donA.id !== madreId && !otraRaza ? donA : null, donanteTxt: otraRaza ? '' : donTxt }; })(),
      metodo: metodoDe(sv, !!don && don !== madreId), trabajo: sv?.programa ?? '', tipoParto: '', origen: 'Excel', parto: null,
    });
  }
  // los partos registrados en la app: el tipo, la cría muerta al nacer (sin número) y el método anotado
  for (const p of datos.partos) {
    if (p.tipo === 'Aborto' || !p.crias.length) continue;
    p.crias.forEach((c, k) => {
      const i = c.animalId ? fila.get(c.animalId) : undefined;
      if (i !== undefined) {
        const x = L[i];
        L[i] = { ...x, donante: x.donante ?? (p.donante ? donanteDe(p.donante, datos.animales) ?? null : null), donanteTxt: x.donanteTxt || p.donante, tipoParto: p.tipo, origen: 'App', parto: p, metodo: p.metodo || x.metodo, padre: x.padre || p.padre, fin: c.viva ? x.fin : FIN.mortinato, muertoAlNacer: !c.viva || x.muertoAlNacer, peso: x.peso ?? c.peso };
        return;
      }
      L.push({
        clave: `p:${p.id}:${k}`, fecha: p.fecha, cria: null, ternero: c.ternero, sexo: c.sexo, raza: c.raza, peso: c.peso, fin: c.viva ? 'Vivo' : FIN.mortinato, muertoAlNacer: !c.viva,
        madre: porId.get(p.madreId) ?? null, donante: p.donante ? donanteDe(p.donante, datos.animales) ?? null : null, donanteTxt: p.donante, padre: p.padre, metodo: p.metodo, trabajo: '', tipoParto: p.tipo, origen: 'App', parto: p,
      });
    });
  }
  return L.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.clave.localeCompare(b.clave));
}

function rangoDe(p: Periodo, hoy: string, desde: string, hasta: string): { d: string | null; h: string | null } {
  const [y, m] = hoy.split('-').map(Number);
  const mes = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, '0')}`;
  if (p === 'mes') return { d: mes(y, m) + '-01', h: hoy };
  if (p === 'pasado') { const k = m === 1 ? mes(y - 1, 12) : mes(y, m - 1); return { d: k + '-01', h: sumarDias(mes(y, m) + '-01', -1) }; }
  if (p === 'tres') return { d: sumarDias(hoy, -91), h: hoy };
  if (p === 'anio') return { d: `${y}-01-01`, h: hoy };
  if (p === 'rango') {
    const a = leerFecha(desde), b = leerFecha(hasta);
    return { d: a && a !== 'error' ? a : null, h: b && b !== 'error' ? b : null };
  }
  return { d: null, h: null };
}

export default function Nacidos({ datos, recargar, avisar }: { datos: Datos; recargar: () => Promise<void>; avisar: (ok: boolean, t: string) => void }) {
  const hoy = datos.hoy;
  const todos = useMemo(() => nacidosDe(datos), [datos.animales, datos.eventos, datos.partos, hoy]);
  const toros = useMemo(() => indiceToros(datos.toros), [datos.toros]);
  const [periodo, setPeriodo] = useState<Periodo>('todas');
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const [metodos, setMetodos] = useState<string[]>([]);
  const [visibles, setVisibles] = useState<Nacido[]>([]);
  const { d, h } = rangoDe(periodo, hoy, desdeTxt, hastaTxt);
  const enFecha = useMemo(() => todos.filter((x) => (!d || x.fecha >= d) && (!h || x.fecha <= h)), [todos, d, h]);
  const cuentaMetodo = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of enFecha) m.set(x.metodo, (m.get(x.metodo) ?? 0) + 1);
    return m;
  }, [enFecha]);
  const lista = useMemo(() => (metodos.length ? enFecha.filter((x) => metodos.includes(x.metodo)) : enFecha), [enFecha, metodos]);
  const errorFecha = periodo === 'rango' && [desdeTxt, hastaTxt].some((t) => t.trim() && leerFecha(t) === 'error');

  const vivos = lista.filter((x) => !x.muertoAlNacer).length;
  const conPeso = lista.filter((x) => x.peso !== null);
  const pesoProm = conPeso.length ? conPeso.reduce((s, x) => s + (x.peso ?? 0), 0) / conPeso.length : null;
  const porMes = useMemo(() => {
    const m = new Map<string, { n: number; muertos: number; machos: number; hembras: number }>();
    for (const x of lista) {
      const k = x.fecha.slice(0, 7);
      const y = m.get(k) ?? { n: 0, muertos: 0, machos: 0, hembras: 0 };
      y.n++; if (x.muertoAlNacer) y.muertos++;
      if (x.sexo === 'Macho') y.machos++; else if (x.sexo === 'Hembra') y.hembras++;
      m.set(k, y);
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [lista]);
  const pesos = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const x of lista) if (x.peso !== null) { const k = `${x.raza || 'Sin raza'}|${x.sexo || 'Sin sexo'}`; m.set(k, [...(m.get(k) ?? []), x.peso]); }
    return [...m.entries()].map(([k, v]) => ({ raza: k.split('|')[0], sexo: k.split('|')[1], n: v.length, promedio: Math.round((v.reduce((s, y) => s + y, 0) / v.length) * 10) / 10, min: Math.min(...v), max: Math.max(...v) }))
      .sort((a, b) => a.raza.localeCompare(b.raza) || a.sexo.localeCompare(b.sexo));
  }, [lista]);

  const anular = async (p: Parto) => {
    const motivo = window.prompt('¿Por qué anulas este parto? (las crías creadas siguen en ANIMALES: dales de baja o corrígelas con el lápiz)');
    if (motivo === null) return;
    try {
      await api.anularParto(p.id, motivo.trim());
      // la madre vuelve a la categoría que tenía antes de este parto (si nadie la cambió después y no hay otro parto más nuevo)
      const m = datos.animales.find((a) => a.id === p.madreId);
      const otroDespues = datos.partos.some((x) => x.id !== p.id && x.madreId === p.madreId && x.fecha >= p.fecha);
      const vuelve = m && p.categoriaAntes && p.categoriaDespues && m.categoria === p.categoriaDespues && p.categoriaAntes !== p.categoriaDespues && !otroDespues;
      if (vuelve) await api.guardarCambios(cambiosParaGuardar(new Map([[m.id, m]]), new Map([[m.id, { categoria: p.categoriaAntes }]]), [], new Set(), datos.hoy, equipoDe(datos)));
      await recargar();
      avisar(true, vuelve ? `Parto anulado. La madre vuelve a ${p.categoriaAntes}.` : 'Parto anulado.');
    } catch (err) {
      avisar(false, 'No se pudo anular: ' + api.textoError(err));
    }
  };
  const textoPeriodo = periodo === 'todas' ? 'en todas las fechas' : `del ${fmt(d) || '…'} al ${fmt(h) || '…'}`;
  const excel = () => ({
    nombre: nombreArchivo('Nacimientos', hoy),
    datos: excelLista([{
      nombre: 'Nacimientos',
      titulos: ['Fecha de nacimiento', 'N.º de ternero', 'Sexo', 'Raza', 'Peso al nacer (kg)', 'Cómo está', 'Madre (en FIV, la receptora)', 'Donante (FIV)', 'Registro de la madre', 'Padre', 'Trabajo reproductivo', 'Trabajo', 'Tipo de parto', 'De dónde sale'],
      filas: visibles.map((x) => ({ a: x.cria ?? undefined, resto: [{ fecha: x.fecha }, x.ternero, x.sexo, x.raza, x.peso ?? '', x.fin, x.madre ? textoAnimal(x.madre) : '', x.donante ? textoAnimal(x.donante) : esDeTransferencia(x) ? x.donanteTxt || 'Falta la donante' : '', registroMadreGenetica(x), x.padre, textoMetodo(x.metodo), x.trabajo, x.tipoParto, x.origen === 'App' ? 'Registrado en la app' : 'Inventario (Excel)'] })),
    }]),
  });

  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="fila" style={{ gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0 }}>Todos los nacimientos</h2>
        <span className="muted">Del inventario y los registrados en la app, del más nuevo al más viejo.</span>
      </div>
      <div className="filtros-partos">
        <div className="desplegable">
          <span className="etiqueta-seccion">Fecha de nacimiento</span>
          <div className="fila" style={{ gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Fecha de nacimiento">
            {PERIODOS.map(([k, t]) => <button key={k} className={'boton chico' + (periodo === k ? ' activo' : '')} aria-pressed={periodo === k} onClick={() => setPeriodo(k)}>{t}</button>)}
          </div>
          {periodo === 'rango' && (
            <span className="fila" style={{ gap: 6, marginTop: 6 }}>
              <input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="Desde dd/mm/aaaa" aria-label="Nacidos desde" style={{ width: 150 }} />
              <input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="Hasta dd/mm/aaaa" aria-label="Nacidos hasta" style={{ width: 150 }} />
              {errorFecha && <span className="error-txt">Escribe las fechas como dd/mm/aaaa.</span>}
            </span>
          )}
        </div>
        <div className="desplegable">
          <span className="etiqueta-seccion">Trabajo reproductivo que los dio</span>
          <div className="fila" style={{ gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Trabajo reproductivo">
            {METODOS.filter((m) => cuentaMetodo.get(m) || metodos.includes(m)).map((m) => (
              <button key={m || 'sin'} className={'boton chico' + (metodos.includes(m) ? ' activo' : '')} aria-pressed={metodos.includes(m)}
                onClick={() => setMetodos(metodos.includes(m) ? metodos.filter((x) => x !== m) : [...metodos, m])}>
                {textoMetodo(m)} <span className="suave">({num(cuentaMetodo.get(m) ?? 0)})</span>
              </button>
            ))}
            {metodos.length > 0 && <button className="boton chico" onClick={() => setMetodos([])}>Todos</button>}
          </div>
        </div>
      </div>

      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Nacidos {textoPeriodo}</span><span className="valor">{num(lista.length)}</span><span className="detalle">{num(lista.filter((x) => x.sexo === 'Macho').length)} machos · {num(lista.filter((x) => x.sexo === 'Hembra').length)} hembras</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Nacieron vivos</span><span className="valor">{num(vivos)}</span><span className="detalle">{num(lista.length - vivos)} muertos al nacer · {num(lista.filter((x) => x.fin === FIN.noDesteto).length)} murieron antes del destete</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Peso al nacer</span><span className="valor">{pesoProm === null ? '—' : kg(Math.round(pesoProm * 10) / 10)}</span><span className="detalle">Promedio de {num(conPeso.length)} con peso</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Por trabajo reproductivo</span><span className="detalle" style={{ fontSize: 14 }}>{METODOS.filter((m) => lista.some((x) => x.metodo === m)).map((m) => `${m || 'Sin dato'}: ${num(lista.filter((x) => x.metodo === m).length)}`).join(' · ') || '—'}</span></div>
      </div>

      <div className="fila" style={{ gap: 10, alignItems: 'center', justifyContent: 'flex-end' }}>
        <BotonExcel texto="Descargar Excel" armar={excel} />
      </div>
      <TablaDatos filas={lista} clave={(x) => x.clave} alFiltrar={setVisibles} animal={(x) => x.cria ?? undefined} vacio="Ningún nacimiento con estos filtros." columnas={[
        { titulo: 'Nació', valor: (x) => x.fecha, celda: (x) => <strong>{fmt(x.fecha)}</strong> },
        { titulo: 'Cría', valor: (x) => (x.cria ? textoAnimal(x.cria) : x.ternero || 'sin número'), celda: (x) => (x.cria ? <ChipAnimal a={x.cria} /> : <span className="suave">{x.ternero || 'Sin número'}</span>) },
        { titulo: 'Sexo', valor: (x) => x.sexo },
        { titulo: 'Raza', valor: (x) => x.raza },
        { titulo: 'Peso al nacer', num: true, valor: (x) => x.peso ?? '', celda: (x) => kg(x.peso) },
        { titulo: 'Cómo está', valor: (x) => x.fin, clase: (x) => (x.muertoAlNacer || x.fin === FIN.noDesteto ? 'resultado mal' : '') },
        { titulo: 'Madre (en FIV, la receptora)', valor: (x) => (x.madre ? textoAnimal(x.madre) : ''), celda: (x) => (x.madre ? <ChipAnimal a={x.madre} /> : <span className="suave">no está enlazada</span>) },
        { titulo: 'Donante (FIV)', valor: (x) => (x.donante ? textoAnimal(x.donante) : esDeTransferencia(x) ? x.donanteTxt || 'Falta la donante' : ''), celda: (x) => (x.donante ? <ChipAnimal a={x.donante} /> : esDeTransferencia(x) ? <span className={x.donanteTxt ? '' : 'rojo-txt'}>{x.donanteTxt || 'Falta la donante'}</span> : '') },
        { titulo: 'Registro de la madre', valor: (x) => registroMadreGenetica(x), clase: (x) => (registroMadreGenetica(x) === 'Falta la donante' ? 'resultado mal' : '') },
        { titulo: 'Padre', valor: (x) => (x.padre ? toros.texto(x.padre) : '') },
        { titulo: 'Trabajo reproductivo', valor: (x) => x.metodo || 'Sin dato', celda: (x) => (x.metodo ? <MarcaMetodo m={x.metodo} /> : <span className="suave">Sin dato</span>) },
        { titulo: 'Trabajo', valor: (x) => x.trabajo },
        { titulo: 'Tipo de parto', valor: (x) => x.tipoParto, clase: (x) => (PARTO_SIN_VIVAS.has(x.tipoParto) ? 'resultado mal' : '') },
        { titulo: 'De dónde sale', valor: (x) => (x.origen === 'App' ? 'Registrado en la app' : 'Inventario') },
        { titulo: '', sinFiltro: true, valor: () => '', celda: (x) => (x.parto ? <button className="boton chico" title="Anular el parto registrado en la app" onClick={() => void anular(x.parto!)}>Anular parto</button> : null) },
      ]} />
      {lista.some((x) => x.madre && conBaja(x.madre)) && <span className="suave">Una madre con baja se ve igual: es la historia de la cría.</span>}

      <div className="fila" style={{ alignItems: 'stretch' }}>
        <div className="tarjeta" style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 style={{ margin: 0 }}>Nacidos por mes</h3>
          <TablaDatos sinCuenta alto="420px" filas={porMes} clave={(x) => x[0]} vacio="Ninguno." columnas={[
            { titulo: 'Mes', valor: (x) => x[0], celda: (x) => mesTxt(x[0]) },
            { titulo: 'Nacidos', num: true, valor: (x) => x[1].n },
            { titulo: 'Muertos al nacer', num: true, valor: (x) => x[1].muertos, clase: (x) => (x[1].muertos ? 'resultado mal' : '') },
            { titulo: 'Machos', num: true, valor: (x) => x[1].machos },
            { titulo: 'Hembras', num: true, valor: (x) => x[1].hembras },
          ]} />
        </div>
        <div className="tarjeta" style={{ flex: '1 1 380px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 style={{ margin: 0 }}>Peso al nacer por raza y sexo</h3>
          <TablaDatos sinCuenta filas={pesos} clave={(x) => x.raza + x.sexo} vacio="Ninguno con peso al nacer." columnas={[
            { titulo: 'Raza', valor: (x) => x.raza },
            { titulo: 'Sexo', valor: (x) => x.sexo },
            { titulo: 'Animales', num: true, valor: (x) => x.n },
            { titulo: 'Promedio', num: true, valor: (x) => x.promedio, celda: (x) => kg(x.promedio) },
            { titulo: 'Mínimo', num: true, valor: (x) => x.min, celda: (x) => kg(x.min) },
            { titulo: 'Máximo', num: true, valor: (x) => x.max, celda: (x) => kg(x.max) },
          ]} />
        </div>
      </div>
      <span className="suave">Los nacidos por mes y los pesos son de lo que queda con los filtros de arriba (fecha y trabajo reproductivo). El trabajo reproductivo sale del servicio de la madre que cuadra con la fecha de nacimiento (290 días; 283 desde la transferencia), o del parto registrado.</span>
    </div>
  );
}
