// Campos de un animal que se editan en la planilla: cómo se muestran, cómo se interpreta lo que se
// escribe o pega (desde Excel, por ejemplo) y qué se revisa. Las mismas reglas del importador.
import type { Fecha } from './texto.ts';
import { esAreteA, fechaDe, fmt, lomoNorm, s, toDate } from './texto.ts';
import { CAMPOS_INVENTARIO, normTitulo } from './columnas.ts';
import { DESTINO_DE_CAMPO } from './pegado.ts';

export interface AnimalCampos {
  eid: string;
  eid4: string;
  lomo: string;
  ternero: string;
  rgn: string;
  rgd: string;
  la: string;
  areteA: string;
  raza: string;
  mocho: boolean;
  grado: string;
  sexo: string;
  nacimiento: Fecha | null;
  /** Peso al nacer (kg). */
  pesoNacimiento?: number | null;
  categoria: string;
  lote: string;
  funciones: string[];
  estado: string;
  madreEid: string;
  madreLid: string;
  donante: string;
  padre: string;
  estadoRepro: string;
  fechaServicio: Fecha | null;
  partoProbable: Fecha | null;
  nota: string;
  /** Alta (v0.9): procedencia, marca y fecha de ingreso. */
  procedencia?: string;
  marca?: string;
  fechaIngreso?: Fecha | null;
  /** Carimbo: año de nacimiento que lleva marcado (de la fecha de nacimiento o escrito a mano). */
  carimbo?: number | null;
  /** Nombre del animal (el de la comunicación de nacimiento de ASOCEBÚ: «AURORA DEL REINO»). */
  nombre?: string;
  /** Ternero separado de la madre (la madre entró al ordeño o lo abandonó): ella no tiene ternero al pie. */
  separadoMadre?: boolean;
}

export type ClaveCampo = keyof AnimalCampos;

export interface Escritura {
  /** Cambios que produce lo escrito (puede tocar otro campo: un chip de 4 números va al arete del chip perdido). */
  cambio?: Partial<AnimalCampos>;
  /** Texto que no se pudo interpretar: no se guarda hasta corregirlo. */
  error?: string;
  /** Algo que conviene saber (se interpretó, pero se avisa). */
  aviso?: string;
}

export interface Revision {
  error?: string;
  aviso?: string;
}

export interface DefCampoAnimal {
  clave: ClaveCampo;
  titulo: string;
  ancho: number;
  ayuda?: string;
  texto: (a: AnimalCampos) => string;
  escribir: (texto: string, a: AnimalCampos) => Escritura;
  revisar?: (a: AnimalCampos, hoy: Fecha) => Revision | null;
  /** Para ordenar (fechas por día, no por texto). */
  orden?: (a: AnimalCampos) => string;
  opciones?: string[];
}

// ---------------------------------------------------------------- listas

export const RAZAS_APP = ['Nelore', 'Girolando', 'Gyr', 'Holstein', 'Criolla', 'Criolla de Gyr', 'Criolla de Girolando', 'Criolla de Holstein', 'Pendiente'];
export const CATEGORIAS = ['Nulípara', 'Primípara', 'Multípara', 'Lactante', 'Destete', 'Torillo', 'Toro', 'Por definir'];
export const FUNCIONES = ['Vientre', 'Donante', 'Receptora', 'Ordeño', 'Reproductor', 'Engorde'];
export const ESTADOS = ['Activo', 'Muerto', 'Vendido', 'Descarte'];
export const SEXOS = ['Hembra', 'Macho'];
/** El estado reproductivo solo aplica a hembras que ya no son terneras (no a lactantes, destetes ni machos). */
export const aplicaRepro = (a: { sexo: string; categoria: string }) => a.sexo !== 'Macho' && a.categoria !== 'Lactante' && a.categoria !== 'Destete' && a.categoria !== 'Torillo' && a.categoria !== 'Toro';
/** Vacía de verdad: hembra en edad reproductiva con estado «Vacía» (una lactante o destete nunca cuenta como vacía). */
export const esVacia = (a: { sexo: string; categoria: string; estadoRepro: string }) => aplicaRepro(a) && /^vac/i.test(a.estadoRepro);
/** Carimbo (año de nacimiento): el escrito o, si no, el año de la fecha de nacimiento. */
export const carimboDe = (a: { carimbo?: number | null; nacimiento: Fecha | null }): number | null => a.carimbo ?? (a.nacimiento ? Number(a.nacimiento.slice(0, 4)) : null);
export const ESTADOS_REPRO = ['Vacía', 'Pendiente de confirmación', 'Preñada (IATF)', 'Preñada (FIV)', 'Preñada (TE)', 'Preñada (monta)', 'Preñada'];

/** Clave para comparar sin tildes, mayúsculas ni espacios de más. */
const k = (x: string) => normTitulo(x).replace(/ /g, '');
const porClave = (lista: string[]) => new Map(lista.map((x) => [k(x), x]));

const RAZA_ALIAS: Record<string, string> = {
  NELORE: 'Nelore', NELOREMOCHO: 'Nelore', GIROLANDO: 'Girolando', GYR: 'Gyr', GIR: 'Gyr',
  HOLSTEIN: 'Holstein', HOLANDO: 'Holstein', HOLANDES: 'Holstein', CRIOLLA: 'Criolla', CRILLA: 'Criolla', CRIOLLO: 'Criolla',
  CRIOLLADEGYR: 'Criolla de Gyr', CRIOLLAGYR: 'Criolla de Gyr', CRIOLLADEGIROLANDO: 'Criolla de Girolando',
  CRIOLLAGIROLANDO: 'Criolla de Girolando', CRIOLLADEHOLSTEIN: 'Criolla de Holstein', CRIOLLAHOLSTEIN: 'Criolla de Holstein',
  CRIOLLADEHOLANDO: 'Criolla de Holstein', PENDIENTE: 'Pendiente',
};
const CATEGORIA_ALIAS: Record<string, string> = {
  NULIPARA: 'Nulípara', VAQUILLA: 'Nulípara', PRIMIPARA: 'Primípara', MULTIPARA: 'Multípara', VACA: 'Multípara',
  LACTANTE: 'Lactante', DESTETE: 'Destete', TORILLO: 'Torillo', TORO: 'Toro', PORDEFINIR: 'Por definir', DESCONOCIDO: 'Por definir',
};
const ESTADO_ALIAS: Record<string, string> = {
  ACTIVO: 'Activo', ACTIVA: 'Activo', ENPRODUCCION: 'Activo', MUERTO: 'Muerto', MUERTA: 'Muerto', MUERTE: 'Muerto',
  VENDIDO: 'Vendido', VENDIDA: 'Vendido', VENTA: 'Vendido', DESCARTE: 'Descarte', DESCARTADO: 'Descarte', DESCARTADA: 'Descarte',
};
const REPRO_ALIAS: Record<string, string> = {
  VACIA: 'Vacía', PRENADAIATF: 'Preñada (IATF)', PRENADAFIV: 'Preñada (FIV)', PRENADATE: 'Preñada (TE)',
  PRENADAMONTA: 'Preñada (monta)', PRENADA: 'Preñada', PENDIENTEDECONFIRMACION: 'Pendiente de confirmación', PENDIENTE: 'Pendiente de confirmación', SERVIDA: 'Pendiente de confirmación', INSEMINADA: 'Pendiente de confirmación',
};
const FUNCION_POR_CLAVE = porClave(FUNCIONES);

// normTitulo convierte Ñ en Ñ; para las claves de preñez usamos N
const kr = (x: string) => k(x).replace(/Ñ/g, 'N').replace(/[()]/g, '');

// ---------------------------------------------------------------- interpretación de textos

const MESES_CORTOS: Record<string, number> = {
  ENE: 1, FEB: 2, MAR: 3, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12,
  JAN: 1, APR: 4, AUG: 8, DEC: 12,
};

/** dd/mm/aaaa, d/m/aa, aaaa-mm-dd, 6-ene-27 o el número de serie de Excel. */
export function leerFecha(texto: string): Fecha | null | 'error' {
  const x = texto.trim();
  if (!x) return null;
  const d = toDate(x);
  if (d) return d;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(x);
  if (m) return fechaDe(Number(m[1]), Number(m[2]), Number(m[3])) ?? 'error';
  m = /^(\d{1,2})[-/ .]([A-Za-zÁÉÍÓÚáéíóú]{3})[a-záéíóú.]*[-/ .](\d{2}|\d{4})$/.exec(x);
  if (m) {
    const mes = MESES_CORTOS[normTitulo(m[2])];
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    return mes ? fechaDe(y, mes, Number(m[1])) ?? 'error' : 'error';
  }
  if (/^\d{5}$/.test(x)) {
    const n = Number(x);
    if (n > 20000 && n < 80000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
      return fechaDe(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    }
  }
  return 'error';
}

const sinEspacios = (x: string) => x.replace(/\s+/g, '');
const mayus = (x: string) => s(x).toUpperCase();

function escribirFecha(clave: 'nacimiento' | 'fechaServicio' | 'partoProbable' | 'fechaIngreso'): DefCampoAnimal['escribir'] {
  return (texto) => {
    const f = leerFecha(texto);
    if (f === 'error') return { error: `«${texto}» no es una fecha (usa dd/mm/aaaa)` };
    return { cambio: { [clave]: f } };
  };
}

export function textoFunciones(f: string[]): string {
  return f.join(' · ');
}

export function leerFunciones(texto: string): string[] | { error: string } {
  const partes = texto.split(/[·,;/+]|\s-\s/).map((x) => x.trim()).filter((x) => x);
  const r: string[] = [];
  for (const p of partes) {
    const f = FUNCION_POR_CLAVE.get(k(p));
    if (!f) return { error: `«${p}» no es una función. Usa: ${FUNCIONES.join(', ')}` };
    if (!r.includes(f)) r.push(f);
  }
  return r;
}

/** Funciones que corresponden según categoría, lote, estado y sexo (las mismas reglas del importador). */
export function funcionesSugeridas(a: Pick<AnimalCampos, 'categoria' | 'lote' | 'estado' | 'sexo'>, extra: { donante?: boolean; enProduccion?: boolean } = {}): string[] {
  const lote = a.lote.toUpperCase();
  const fun: string[] = [];
  if (extra.donante) fun.push('Donante');
  if (extra.enProduccion || lote === 'LECHERIA') fun.push('Ordeño');
  // una cría nacida en la tropa de receptoras no es receptora (lactantes, destetes y machos no)
  const hembraAdulta = a.sexo !== 'Macho' && a.categoria !== 'Lactante' && a.categoria !== 'Destete' && a.categoria !== 'Torillo' && a.categoria !== 'Toro';
  if (lote.includes('RECEPTORAS') && hembraAdulta) fun.push('Receptora');
  if (a.categoria === 'Toro') fun.push('Reproductor');
  if (a.categoria === 'Torillo' || lote.includes('BRUCELOSIS')) fun.push('Engorde');
  const adulta = a.sexo === 'Hembra' && ['Nulípara', 'Primípara', 'Multípara'].includes(a.categoria);
  if (adulta && !lote.includes('RECEPTORAS') && !lote.includes('BRUCELOSIS') && lote !== 'DESCONOCIDO') fun.push('Vientre');
  return fun;
}

/** Identificación principal (igual que en la importación). */
export function identificacionDe(a: Pick<AnimalCampos, 'eid' | 'eid4' | 'ternero' | 'lomo'>): string {
  if (a.eid4) return 'arete del chip …' + a.eid4;
  if (a.eid.length === 15) return 'chip ' + a.eid;
  if (a.ternero) return 'ternero ' + a.ternero;
  if (a.lomo) return 'lomo ' + a.lomo;
  return 'sin identificación';
}

/** Resumen del registro como en la importación v0.3. */
export function tipoRegistroDe(a: Pick<AnimalCampos, 'rgn' | 'rgd' | 'la'>): { tipo: string; num: string } {
  if (a.la) return { tipo: 'L.A.', num: a.la };
  const num = a.rgd || a.rgn;
  if (num && num.toUpperCase().replaceAll(' ', '').includes('ASOCRALE')) return { tipo: 'Holstein (ASOCRALE)', num };
  if (num) return { tipo: 'Tradicional', num };
  return { tipo: 'Sin registro', num: '' };
}

const preñada = (x: string) => x.toUpperCase().includes('PREÑ');

// ---------------------------------------------------------------- campos de la planilla

const txt = (clave: ClaveCampo, titulo: string, ancho: number, mayusculas = false, ayuda?: string): DefCampoAnimal => ({
  clave, titulo, ancho, ayuda,
  texto: (a) => String(a[clave] ?? ''),
  escribir: (t) => ({ cambio: { [clave]: mayusculas ? mayus(t) : s(t) } }),
});

const fecha = (clave: 'nacimiento' | 'fechaServicio' | 'partoProbable' | 'fechaIngreso', titulo: string): DefCampoAnimal => ({
  clave, titulo, ancho: 100,
  texto: (a) => fmt(a[clave] ?? null),
  escribir: escribirFecha(clave),
  orden: (a) => a[clave] ?? '',
});

/**
 * Campos en el mismo orden que el INVENTARIO GENERAL del 14/10/2026 (EID, LID, TERNERO N°, ARETE ASOCEBÚ,
 * RGN, RGD, REGISTRO L.A., RAZA, FECHA NACIMIENTO; luego de CATEGORIA a ESTADO REPRODUCTIVO), para copiar
 * varias columnas seguidas de Excel y pegarlas de una vez. Al final, los campos propios de la app.
 */
export const CAMPOS_ANIMAL: DefCampoAnimal[] = [
  {
    clave: 'eid', titulo: 'Chip (EID)', ancho: 150, ayuda: '15 números. Si pegas 4 números, van al arete del chip perdido.',
    texto: (a) => a.eid || (a.eid4 ? `…${a.eid4}` : ''),
    escribir: (t) => {
      const x = sinEspacios(s(t)).replace(/^…/, '');
      if (!x) return { cambio: { eid: '', eid4: '' } };
      if (/^\d{15}$/.test(x)) return { cambio: { eid: x, eid4: '' } };
      if (/^\d{4}$/.test(x)) return { cambio: { eid: '', eid4: x }, aviso: 'Chip perdido: se guarda como arete del chip (4 números)' };
      return { error: `«${t.trim()}» no es un chip: deben ser 15 números (o 4 si se perdió el chip)` };
    },
  },
  { ...txt('lomo', 'Lomo (LID)', 90), escribir: (t) => ({ cambio: { lomo: lomoNorm(t) } }) },
  txt('ternero', 'N.º ternero', 90),
  {
    clave: 'areteA', titulo: 'Arete ASOCEBÚ', ancho: 110, ayuda: 'Solo Girolando: número terminado en A (ej. 1234-A).',
    texto: (a) => a.areteA,
    escribir: (t) => {
      const x = mayus(t).replace(/\s+/g, '');
      if (!x) return { cambio: { areteA: '' } };
      if (esAreteA(x)) return { cambio: { areteA: x.replace(/-?A$/, '-A') } };
      if (/^\d+$/.test(x)) return { cambio: { areteA: x + '-A' }, aviso: 'Se agregó la A final' };
      return { error: `«${t.trim()}» no es un arete ASOCEBÚ: debe ser un número terminado en A (ej. 1234-A)` };
    },
    revisar: (a) => (a.areteA && a.raza !== 'Girolando' && a.raza !== 'Pendiente' ? { error: `El arete ASOCEBÚ es solo para Girolando (este animal es ${a.raza})` } : null),
  },
  {
    ...txt('rgn', 'RGN', 110, true),
    escribir: (t) => {
      const x = mayus(t).replace(/\s+/g, '');
      if (esAreteA(x)) return { cambio: { rgn: '', areteA: x.replace(/-?A$/, '-A') }, aviso: 'Es un arete ASOCEBÚ: se guarda en «Arete ASOCEBÚ»' };
      return { cambio: { rgn: mayus(t) } };
    },
  },
  txt('rgd', 'RGD', 110, true),
  txt('la', 'Registro L.A.', 110, true),
  {
    clave: 'raza', titulo: 'Raza', ancho: 140, opciones: RAZAS_APP,
    texto: (a) => a.raza,
    escribir: (t) => {
      const x = k(s(t));
      if (!x) return { cambio: { raza: 'Pendiente' }, aviso: 'Raza vacía: queda «Pendiente»' };
      const v = RAZA_ALIAS[x];
      if (!v) return { error: `«${t.trim()}» no es una raza conocida. Usa: ${RAZAS_APP.join(', ')}` };
      if (x === 'NELOREMOCHO') return { cambio: { raza: v, mocho: true } };
      return { cambio: { raza: v } };
    },
  },
  fecha('nacimiento', 'Fecha nac.'),
  {
    clave: 'pesoNacimiento', titulo: 'Peso al nacer (kg)', ancho: 90, ayuda: 'Kilos al nacer (de 5 a 90).',
    texto: (a) => (a.pesoNacimiento === null || a.pesoNacimiento === undefined ? '' : String(a.pesoNacimiento).replace('.', ',')),
    escribir: (t) => {
      const x = s(t).replace(/\s*kg$/i, '').replace(',', '.');
      if (!x) return { cambio: { pesoNacimiento: null } };
      const n = Number(x);
      if (!Number.isFinite(n) || n < 5 || n > 90) return { error: `«${t.trim()}» no es un peso al nacer: escribe los kilos (de 5 a 90)` };
      return { cambio: { pesoNacimiento: Math.round(n * 10) / 10 } };
    },
    orden: (a) => String(a.pesoNacimiento ?? '').padStart(6, '0'),
  },
  {
    clave: 'categoria', titulo: 'Categoría', ancho: 110, opciones: CATEGORIAS,
    texto: (a) => a.categoria,
    escribir: (t, a) => {
      const x = k(t);
      if (!x) return { cambio: { categoria: 'Por definir' } };
      if (x === 'DONANTE') {
        const f = a.funciones.includes('Donante') ? a.funciones : ['Donante', ...a.funciones];
        return { cambio: { categoria: 'Multípara', funciones: f }, aviso: 'Donante: queda Multípara con la función Donante' };
      }
      const v = CATEGORIA_ALIAS[x];
      if (!v) return { error: `«${t.trim()}» no es una categoría. Usa: ${CATEGORIAS.join(', ')} (o DONANTE)` };
      return { cambio: { categoria: v } };
    },
  },
  { ...txt('lote', 'Lote', 200, true), opciones: [] },
  {
    ...txt('madreEid', 'Madre (chip)', 150),
    escribir: (t) => ({ cambio: { madreEid: sinEspacios(s(t)) } }),
  },
  { ...txt('madreLid', 'Madre (lomo)', 100), escribir: (t) => ({ cambio: { madreLid: lomoNorm(t) } }) },
  txt('donante', 'Madre donante', 120, true),
  txt('padre', 'Padre', 130),
  {
    clave: 'estado', titulo: 'Estado', ancho: 90, opciones: ESTADOS,
    texto: (a) => a.estado,
    escribir: (t) => {
      const x = k(t);
      if (!x) return { error: 'El estado no puede quedar vacío. Usa: ' + ESTADOS.join(', ') };
      const v = ESTADO_ALIAS[x];
      if (!v) return { error: `«${t.trim()}» no es un estado. Usa: ${ESTADOS.join(', ')}` };
      return { cambio: { estado: v } };
    },
  },
  {
    clave: 'sexo', titulo: 'Sexo', ancho: 80, opciones: SEXOS,
    texto: (a) => a.sexo,
    escribir: (t) => {
      const x = k(t);
      if (!x) return { cambio: { sexo: '' } };
      if (['HEMBRA', 'H', 'F', 'FEMENINO'].includes(x)) return { cambio: { sexo: 'Hembra' } };
      if (['MACHO', 'M', 'MASCULINO'].includes(x)) return { cambio: { sexo: 'Macho' } };
      return { error: `«${t.trim()}» no es un sexo. Usa: Hembra o Macho` };
    },
    revisar: (a) => {
      if (!a.sexo && ['Nulípara', 'Primípara', 'Multípara'].includes(a.categoria)) return { aviso: 'Sin sexo: por la categoría debería ser Hembra' };
      if (a.sexo === 'Macho' && ['Nulípara', 'Primípara', 'Multípara'].includes(a.categoria)) return { error: `Macho con categoría ${a.categoria}` };
      if (a.sexo === 'Hembra' && ['Torillo', 'Toro'].includes(a.categoria)) return { error: `Hembra con categoría ${a.categoria}` };
      return null;
    },
  },
  txt('nota', 'Nota', 160),
  {
    ...fecha('partoProbable', 'Parto probable'),
    revisar: (a) => {
      if (a.partoProbable && a.fechaServicio) {
        const d = Math.round((Date.parse(a.partoProbable) - Date.parse(a.fechaServicio)) / 86400000);
        if (Math.abs(d - 283) > 3 && Math.abs(d - 290) > 3) return { aviso: `Del servicio al parto hay ${d} días, no 290: ¿día y mes invertidos?` };
      }
      return null;
    },
  },
  {
    ...fecha('fechaServicio', 'Fecha servicio'),
    revisar: (a, hoy) => (a.fechaServicio && a.fechaServicio > hoy ? { aviso: 'Servicio con fecha futura: ¿día y mes invertidos?' } : null),
  },
  {
    clave: 'estadoRepro', titulo: 'Estado reproductivo', ancho: 140, opciones: ESTADOS_REPRO,
    texto: (a) => a.estadoRepro,
    escribir: (t) => {
      const x = kr(t);
      if (!x) return { cambio: { estadoRepro: '' } };
      const v = REPRO_ALIAS[x] ?? ESTADOS_REPRO.find((e) => kr(e) === x);
      if (v) return { cambio: { estadoRepro: v } };
      return { cambio: { estadoRepro: s(t) }, aviso: 'Estado reproductivo no habitual: se guarda tal cual' };
    },
    revisar: (a) => (a.estadoRepro && !aplicaRepro(a) ? { aviso: `${a.sexo === 'Macho' ? 'Un macho' : a.categoria === 'Lactante' ? 'Una lactante' : 'Una destete'} no lleva estado reproductivo: no cuenta como vacía ni preñada` } : preñada(a.estadoRepro) && !a.fechaServicio ? { aviso: 'Preñada sin fecha de servicio' } : null),
  },
  {
    clave: 'eid4', titulo: 'Arete chip perdido', ancho: 100, ayuda: 'Los últimos 4 números del chip que se perdió.',
    texto: (a) => a.eid4,
    escribir: (t) => {
      const x = sinEspacios(s(t)).replace(/^…/, '');
      if (!x) return { cambio: { eid4: '' } };
      if (/^\d{4}$/.test(x)) return { cambio: { eid4: x, eid: '' } };
      return { error: `«${t.trim()}» debe tener 4 números` };
    },
  },
  {
    clave: 'mocho', titulo: 'Mocho', ancho: 70, opciones: ['Sí', 'No'],
    texto: (a) => (a.mocho ? 'Sí' : ''),
    escribir: (t) => {
      const x = k(t);
      if (['SI', 'X', '1', 'VERDADERO', 'TRUE', 'MOCHO'].includes(x)) return { cambio: { mocho: true } };
      if (['', 'NO', '0', 'FALSO', 'FALSE'].includes(x)) return { cambio: { mocho: false } };
      return { error: `«${t.trim()}»: escribe Sí o deja vacío` };
    },
  },
  {
    clave: 'grado', titulo: 'Grado de sangre', ancho: 90, ayuda: 'Ejemplo: 1/2, 5/8, 3/4, PO',
    texto: (a) => a.grado,
    escribir: (t) => {
      const x = mayus(t).replace(/^GH/, '').replace(/\s+/g, '');
      if (!x) return { cambio: { grado: '' } };
      if (/^\d+\/\d+$/.test(x) || x === 'PO' || x === 'PC') return { cambio: { grado: x } };
      return { error: `«${t.trim()}» no es un grado de sangre (ej. 1/2, 5/8, PO)` };
    },
  },
  {
    clave: 'funciones', titulo: 'Funciones', ancho: 170, opciones: FUNCIONES,
    texto: (a) => textoFunciones(a.funciones),
    escribir: (t) => {
      const f = leerFunciones(t);
      if (!Array.isArray(f)) return { error: f.error };
      return { cambio: { funciones: f } };
    },
  },
  // alta de animales (v0.9): de dónde vino, la marca que lleva y cuándo entró
  txt('procedencia', 'Procedencia', 140, true),
  txt('marca', 'Marca', 90, true),
  fecha('fechaIngreso', 'Fecha de ingreso'),
  {
    clave: 'carimbo', titulo: 'Carimbo', ancho: 80, ayuda: 'Año de nacimiento que lleva marcado (4 números, ej.: 2022).',
    texto: (a) => (a.carimbo ? String(a.carimbo) : ''),
    escribir: (t) => {
      if (!s(t).trim()) return { cambio: { carimbo: null } };
      const x = s(t).replace(/\D/g, '');
      const n = Number(x.length === 2 ? '20' + x : x);
      if (!/^\d{4}$/.test(String(n)) || n < 1990 || n > 2100) return { error: `«${s(t)}» no es un carimbo: escribe el año, ej.: 2022` };
      return { cambio: { carimbo: n } };
    },
    revisar: (a, hoy) => (a.carimbo && a.carimbo > Number(hoy.slice(0, 4)) ? { aviso: 'Carimbo de un año que todavía no llegó' } : a.carimbo && a.nacimiento && Number(a.nacimiento.slice(0, 4)) !== a.carimbo ? { aviso: `El carimbo no coincide con el año de nacimiento (${a.nacimiento.slice(0, 4)})` } : null),
    orden: (a) => String(a.carimbo ?? ''),
  },
  // el nombre que se le da al comunicar el nacimiento a ASOCEBÚ
  txt('nombre', 'Nombre', 170, true, 'El nombre que se le dio en la comunicación de nacimiento de ASOCEBÚ.'),
  // v0.9.22: un ternero que se separó de la madre (ordeño o abandono): ella no tiene ternero al pie. Los de una tropa
  // de lechería (LACTANTES LECHERIA) ya cuentan como separados sin marcarlos.
  {
    clave: 'separadoMadre', titulo: 'Separado de la madre', ancho: 90, opciones: ['Sí', 'No'],
    ayuda: 'Sí = el ternero se separó de su madre (entró al ordeño o lo abandonó): ella no tiene ternero al pie.',
    texto: (a) => (a.separadoMadre ? 'Sí' : ''),
    escribir: (t) => {
      const x = k(t);
      if (['SI', 'X', '1', 'VERDADERO', 'TRUE', 'SEPARADO'].includes(x)) return { cambio: { separadoMadre: true } };
      if (['', 'NO', '0', 'FALSO', 'FALSE'].includes(x)) return { cambio: { separadoMadre: false } };
      return { error: `«${t.trim()}»: escribe Sí o deja vacío` };
    },
  },
];

export const CAMPO_POR_CLAVE = new Map(CAMPOS_ANIMAL.map((c) => [c.clave, c]));

/** Revisión general de la fila (se muestra en el chip). */
export function revisarIdentificacion(a: AnimalCampos): Revision | null {
  if (!a.eid && !a.eid4 && !a.lomo && !a.ternero) return { error: 'Sin chip, lomo ni N.º de ternero: no se podrá identificar' };
  if (a.eid && a.eid.length !== 15) return { error: 'El chip debe tener 15 números' };
  return null;
}

/** ¿Es el título de ESTA columna (como en la app o como en tu Excel)? */
export function pareceTitulo(texto: string, def: DefCampoAnimal): boolean {
  const t = normTitulo(texto);
  if (!t) return false;
  if (t === normTitulo(def.titulo)) return true;
  return CAMPOS_INVENTARIO.some((c) => DESTINO_DE_CAMPO[c.campo] === def.clave && c.reconoce(t));
}

/** ¿Es el título de alguna columna conocida? (para saber si lo pegado trae la fila de títulos) */
export function esTituloConocido(texto: string): boolean {
  const t = normTitulo(texto);
  if (!t) return false;
  return CAMPOS_ANIMAL.some((d) => normTitulo(d.titulo) === t) || CAMPOS_INVENTARIO.some((c) => c.reconoce(t));
}
