// Todos los datos por los que se pueden filtrar los animales al armar una jornada o una campaña (v0.9.8): cada columna
// de la hoja de vida (los mismos campos de ANIMALES) y lo que la app calcula (gestación, último servicio y su método y
// toro, último peso, última condición, edad, días sin venir al corral, partos, ternero al pie, alertas, positivas a
// brucelosis, vacunas recibidas). Las listas cuentan cuántos hay de cada valor; los números y fechas van por rango.
import type { Dimension } from '../../packages/reglas/src/filtros.ts';
import type { AnimalCampos } from '../../packages/reglas/src/campos.ts';
import { CAMPOS_ANIMAL, carimboDe } from '../../packages/reglas/src/campos.ts';
import { grupoRepro } from '../../packages/reglas/src/preguntas.ts';
import { indiceFamilia, terneroAlPie } from '../../packages/reglas/src/familia.ts';
import { partosDeVaca } from '../../packages/reglas/src/nacimientos.ts';
import { tipoAlerta } from '../../packages/reglas/src/alertas.ts';
import { diasEntre } from '../../packages/reglas/src/texto.ts';
import type { Datos } from '../App.tsx';
import { extrasDeAnimales } from './preguntar.ts';
import { prenezDe } from './gestacionAnimal.ts';
import type { Animal, EventoRepro, EventoTrabajo } from './tipos.ts';

/** Campos de la planilla que van como lista (valores repetidos); el resto de texto libre va como lista también, con buscador. */
const NUMEROS = new Set(['pesoNacimiento', 'carimbo']);
const FECHAS = new Set(['nacimiento', 'fechaServicio', 'partoProbable', 'fechaIngreso']);
/** Identificaciones: un valor por animal, no sirven como lista (se buscan en la casilla de búsqueda de la tabla). */
const SOLO_BUSCAR = new Set(['eid', 'eid4', 'lomo', 'ternero', 'nota', 'nombre']);

const GRUPO_CAMPO: Record<string, string> = {
  lote: 'Lo principal', categoria: 'Lo principal', sexo: 'Lo principal', raza: 'Lo principal', estado: 'Lo principal', estadoRepro: 'Reproducción',
  funciones: 'Lo principal', fechaServicio: 'Reproducción', partoProbable: 'Reproducción', carimbo: 'Lo principal', nacimiento: 'Lo principal',
};

/** Las dimensiones para filtrar animales, con lo calculado por animal una sola vez. */
export function dimensionesAnimal(datos: Datos): Dimension<Animal>[] {
  const hoy = datos.hoy;
  const porAnimal = <T extends { animalId: string }>(l: T[]) => {
    const m = new Map<string, T[]>();
    for (const e of l) m.set(e.animalId, [...(m.get(e.animalId) ?? []), e]);
    return m;
  };
  const repro = porAnimal<EventoRepro>(datos.eventos);
  const trab = porAnimal<EventoTrabajo>(datos.trabajos);
  const familia = indiceFamilia(datos.animales);
  const porId = new Map(datos.animales.map((a) => [a.id, a]));
  const extras = extrasDeAnimales(datos as never);
  const cache = new Map<string, Calc>();
  const calc = (a: Animal): Calc => {
    let c = cache.get(a.id);
    if (c) return c;
    const evs = repro.get(a.id) ?? [];
    const ts = trab.get(a.id) ?? [];
    const prenada = grupoRepro(a) === 'Preñada';
    const p = prenada ? prenezDe(a, evs, ts, hoy) : null;
    const servs = evs.filter((e) => (e.tipo === 'inseminacion' || e.tipo === 'transferencia') && e.fecha).sort((x, y) => x.fecha!.localeCompare(y.fecha!));
    const us = servs[servs.length - 1];
    const pesos = ts.filter((e) => e.tipo === 'peso' && e.valor !== null && e.fecha).sort((x, y) => x.fecha!.localeCompare(y.fecha!));
    const ccs = ts.filter((e) => e.tipo === 'cc' && e.valor !== null && e.fecha).sort((x, y) => x.fecha!.localeCompare(y.fecha!));
    const ultCalif = ts.filter((e) => e.tipo === 'calificacion' && e.fecha).sort((x, y) => x.fecha!.localeCompare(y.fecha!)).pop();
    const ex = extras.get(a.id);
    const hembraAdulta = a.sexo === 'Hembra' && a.categoria !== 'Lactante' && a.categoria !== 'Destete';
    c = {
      gestMeses: p ? Math.round((p.dias / 30.4) * 10) / 10 : null,
      partoEsperado: p?.parto ?? null,
      fuenteGest: prenada ? (p ? (p.fuente === 'estimada' ? 'Estimada al palpar' : p.fuente === 'ficha' ? 'Fecha de la ficha' : 'Servicio de la hoja de vida') : 'Sin fecha') : '',
      metodoServ: us ? (us.tipo === 'transferencia' ? (us.donante ? 'FIV' : 'TE') : /IATF/i.test(us.programa) ? 'IATF' : 'IA') : '',
      toroServ: us?.toro ?? '',
      fechaServ: us?.fecha ?? null,
      programaServ: us?.programa ?? '',
      ultPeso: pesos.length ? pesos[pesos.length - 1].valor : null,
      ultCC: ccs.length ? ccs[ccs.length - 1].valor : null,
      ultCalif: ultCalif?.texto ?? '',
      edadMeses: a.nacimiento ? Math.floor(diasEntre(a.nacimiento, hoy) / 30.4) : null,
      sinVenir: ex?.ultimaVez ? diasEntre(ex.ultimaVez, hoy) : null,
      partos: hembraAdulta ? partosDeVaca(a, familia, porId, datos.partos) : null,
      alPie: hembraAdulta ? (terneroAlPie(a, familia, porId) ? 'Sí' : 'No') : '',
      alertas: [...new Set((datos.alertas.get(a.id) ?? []).map(tipoAlerta))],
      productos: [...new Set((ex?.productos ?? []).map((x) => x.producto.split(' · ')[0]))],
      programas: [...new Set(evs.map((e) => e.programa).filter(Boolean))],
    };
    cache.set(a.id, c);
    return c;
  };
  const dims: Dimension<Animal>[] = [];
  for (const f of CAMPOS_ANIMAL) {
    if (SOLO_BUSCAR.has(f.clave)) continue;
    const grupo = GRUPO_CAMPO[f.clave] ?? 'Más datos del animal';
    if (f.clave === 'carimbo') {
      dims.push({ clave: 'c:carimbo', titulo: f.titulo, grupo, tipo: 'lista', orden: 'alfabetico', valores: (a) => [String(carimboDe(a) ?? '')] });
    } else if (NUMEROS.has(f.clave)) {
      dims.push({ clave: 'c:' + f.clave, titulo: f.titulo, grupo, tipo: 'numero', numero: (a) => { const v = (a as unknown as Record<string, unknown>)[f.clave]; return typeof v === 'number' ? v : null; } });
    } else if (FECHAS.has(f.clave)) {
      dims.push({ clave: 'c:' + f.clave, titulo: f.titulo, grupo, tipo: 'fecha', fecha: (a) => ((a as unknown as Record<string, unknown>)[f.clave] as string | null) ?? null });
    } else if (f.clave === 'funciones') {
      dims.push({ clave: 'c:funciones', titulo: f.titulo, grupo, tipo: 'lista', valores: (a) => a.funciones });
    } else {
      dims.push({ clave: 'c:' + f.clave, titulo: f.titulo, grupo, tipo: 'lista', valores: (a) => [f.texto(a as unknown as AnimalCampos)] });
    }
  }
  const R = 'Reproducción';
  dims.push(
    { clave: 'r:grupo', titulo: 'Preñada / vacía', grupo: R, tipo: 'lista', valores: (a) => [grupoRepro(a)] },
    { clave: 'r:gestacion', titulo: 'Gestación hoy (meses)', grupo: R, tipo: 'numero', unidad: 'meses', numero: (a) => calc(a).gestMeses },
    { clave: 'r:parto', titulo: 'Parto esperado', grupo: R, tipo: 'fecha', fecha: (a) => calc(a).partoEsperado },
    { clave: 'r:fuente', titulo: 'De dónde sale la gestación', grupo: R, tipo: 'lista', valores: (a) => [calc(a).fuenteGest] },
    { clave: 'r:metodo', titulo: 'Último servicio: método', grupo: R, tipo: 'lista', valores: (a) => [calc(a).metodoServ] },
    { clave: 'r:toro', titulo: 'Último servicio: toro', grupo: R, tipo: 'lista', valores: (a) => [calc(a).toroServ] },
    { clave: 'r:fechaServ', titulo: 'Último servicio: fecha', grupo: R, tipo: 'fecha', fecha: (a) => calc(a).fechaServ },
    { clave: 'r:programaServ', titulo: 'Último servicio: trabajo', grupo: R, tipo: 'lista', valores: (a) => [calc(a).programaServ] },
    { clave: 'r:programas', titulo: 'Participó en (protocolos)', grupo: R, tipo: 'lista', valores: (a) => calc(a).programas },
    { clave: 'r:partos', titulo: 'Número de partos', grupo: R, tipo: 'numero', numero: (a) => calc(a).partos },
    { clave: 'r:alpie', titulo: 'Ternero al pie', grupo: R, tipo: 'lista', valores: (a) => [calc(a).alPie] },
    { clave: 'r:calif', titulo: 'Última calificación (Día 0)', grupo: R, tipo: 'lista', valores: (a) => [calc(a).ultCalif] },
    { clave: 'p:peso', titulo: 'Último peso (kg)', grupo: 'Pesos y condición', tipo: 'numero', unidad: 'kg', numero: (a) => calc(a).ultPeso },
    { clave: 'p:cc', titulo: 'Última condición corporal', grupo: 'Pesos y condición', tipo: 'numero', numero: (a) => calc(a).ultCC },
    { clave: 'p:edad', titulo: 'Edad (meses)', grupo: 'Lo principal', tipo: 'numero', unidad: 'meses', numero: (a) => calc(a).edadMeses },
    { clave: 's:sinVenir', titulo: 'Días sin venir al corral', grupo: 'Sanidad y alertas', tipo: 'numero', unidad: 'días', numero: (a) => calc(a).sinVenir },
    { clave: 's:productos', titulo: 'Productos recibidos', grupo: 'Sanidad y alertas', tipo: 'lista', valores: (a) => calc(a).productos },
    { clave: 's:alertas', titulo: 'Alertas', grupo: 'Sanidad y alertas', tipo: 'lista', valores: (a) => calc(a).alertas },
  );
  return dims;
}

interface Calc {
  gestMeses: number | null;
  partoEsperado: string | null;
  fuenteGest: string;
  metodoServ: string;
  toroServ: string;
  fechaServ: string | null;
  programaServ: string;
  ultPeso: number | null;
  ultCC: number | null;
  ultCalif: string;
  edadMeses: number | null;
  sinVenir: number | null;
  partos: number | null;
  alPie: string;
  alertas: string[];
  productos: string[];
  programas: string[];
}

/** Grupos del panel, en orden. */
export const GRUPOS_FILTRO = ['Lo principal', 'Reproducción', 'Pesos y condición', 'Sanidad y alertas', 'Más datos del animal'];
