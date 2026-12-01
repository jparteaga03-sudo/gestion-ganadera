import type { AnimalImportado, Aviso, Resumen } from '../../packages/reglas/src/importador.ts';
import type { Celda } from '../../packages/reglas/src/texto.ts';

/** Animal tal como lo usa la app (leído de la base). */
export interface Animal extends Omit<AnimalImportado, 'origen' | 'alertas'> {
  id: string;
  importacionId: string;
  alertasImportacion: string[];
  origen: Celda[];
}

export interface RegistroAsocebuBD {
  id: string;
  animalId: string | null;
  hoja: string;
  fila: number;
  ternero: string;
  registro: string;
  arete: string;
  estadoRegistro: string;
  ubicacion: string;
  evaluacion: string;
  estado: string;
  resultado: string;
  muerto: boolean;
  proporcion: string;
  fechaRegistro: string | null;
  nacimiento: string | null;
  padre: string;
  madre: string;
  receptora: string;
  fiv: string;
  cambios: string[];
  nota: string;
}

export interface Importacion {
  id: string;
  fecha: string;
  archivoInventario: string;
  archivoAsocebu: string;
  resumen: Resumen;
  avisos: Aviso[];
  encabezados: { grupos: string[]; titulos: string[] };
  creadoEn: string;
  /** Vacío en las importaciones hechas con la versión 0.1 (columnas fijas). */
  versionApp: string;
  /** De qué columna del Excel salió cada dato (índice desde 0). */
  mapa: Partial<Record<string, number | null>>;
}

/** Un evento de la hoja de vida reproductiva (leído de la base). */
export interface EventoRepro {
  id: string;
  animalId: string;
  importacionId: string;
  fecha: string | null;
  fechaAprox: boolean;
  tipo: string;
  titulo: string;
  resultado: string;
  toro: string;
  donante: string;
  donanteId: string | null;
  sexoFeto: string;
  razaEsperada: string;
  empresa: string;
  programa: string;
  detalle: string;
  vieneDe: string | null;
  origen: string;
  /** Números del evento (ovocitos aspirados y viables de una aspiración). */
  datos: Record<string, number | string>;
  /** Tipo del protocolo de la app (campaña) al que pertenece: manda sobre el nombre del trabajo. */
  tipoProt?: 'IATF' | 'FIV';
}

export interface Toro {
  id: string;
  clave: string;
  nombre: string;
  veces: number;
  /** Decisión del 15/10/2026: los toros llevan su RGD en todos los lugares donde aparecen. */
  rgd: string;
  /** v0.9.27: lo editable del catálogo y de dónde salió. */
  raza?: string;
  tipo?: string;
  nota?: string;
  /** Otros nombres con que aparece (los del Excel y los anteriores a un cambio de nombre). */
  escritoComo?: string[];
  /** Quitado del catálogo (no se borra; se puede volver a poner). */
  quitado?: boolean;
  /** v0.9.28: parte Holando de un toro Girolando («5/8»); vacío = falta anotarla. */
  proporcion?: string;
  /** De dónde salió: «Manga · IATF N.º 10 · Día 0 · toro asignado a …1097», etc. Vacío en los del Excel. */
  origen?: string;
  /** Importación de la que vino (vacío = agregado en la app). */
  importacionId?: string;
  creadoEn?: string;
}

/** Producto sanitario (vacuna, desparasitante, vitamina o mineral, tratamiento o prueba). */
export interface ProductoSanitario {
  id: string;
  clave: string;
  nombre: string;
  tipo: string;
  laboratorio: string;
  dosis: string;
  /** Días de retiro de leche; null = falta anotarlo; 0 = no tiene. */
  retiroLeche: number | null;
  retiroCarne: number | null;
  nota: string;
}

/** Una aplicación, tratamiento o prueba de un animal (leída de la base). */
export interface EventoSanidad {
  id: string;
  animalId: string;
  importacionId: string;
  productoId: string;
  fecha: string | null;
  fechaAprox: boolean;
  /** aplicacion, tratamiento o prueba. */
  tipo: string;
  /** Nombre del producto o de la prueba ese día. */
  producto: string;
  trabajo: string;
  resultado: string;
  motivo: string;
  dosis: string;
  /** Cuándo volver a aplicar (días); -1 = una sola vez; null = sin recordatorio. */
  repetirDias: number | null;
  detalle: string;
  origen: string;
  /** v0.9.21: tratamiento hormonal y caso al que se une. */
  datos?: Record<string, unknown> | null;
}

/** Un dato de un trabajo de manga que no es reproductivo ni sanitario: peso, condición corporal, calificación o asistencia. */
export interface EventoTrabajo {
  id: string;
  animalId: string;
  importacionId: string;
  /** Pasada por la manga que lo cargó (JORNADA DE TRABAJO); vacío si vino del Excel. */
  pasadaId: string;
  fecha: string | null;
  fechaAprox: boolean;
  /** peso, cc, calificacion o asistencia. */
  tipo: string;
  trabajo: string;
  /** Peso en kg o condición corporal. */
  valor: number | null;
  /** Calificación: Buena, Regular, Refugo o Preñada. */
  texto: string;
  nota: string;
  /** Asistencia: Vino, Vino sin pesarse, Se pasó. Calificación: Entra al servicio, Refugada. */
  resultado: string;
  origen: string;
  /** Leche: litros de la mañana y de la tarde ({ am, pm }). */
  datos?: Record<string, unknown> | null;
}

export interface ResultadoHistorialGuardado {
  insertados: number;
  anulados: number;
  respaldo?: string;
}

export interface ResultadoCambios {
  nuevos: number;
  cambiados: number;
  anulados: number;
}

export interface Respaldo {
  nombre: string;
  bytes: number;
  modificado: number;
}

export interface Info {
  version: string;
  rutaBd: string;
  rutaRespaldos: string;
  activos: number;
  total: number;
  ultimaImportacion: Importacion | null;
  respaldos: number;
  ultimoRespaldo: Respaldo | null;
  dispositivoId: string;
  cabanaId: string;
  /** Lo elegido para cada columna sanitaria del Excel la última vez (JSON). */
  preferenciasSanidad: string | null;
  /** Lo elegido para cada columna de pesos del Excel la última vez (JSON). */
  preferenciasPesos: string | null;
  /** PRODUCCIÓN LECHERA: vacas quitadas de controles («animalId|fecha», JSON). */
  lecheQuitados?: string | null;
  /** 01/12/2026: nombre de cada cruza de razas («padre|madre» → raza del ternero, JSON). */
  cruzasRaza?: string | null;
}

export interface ResultadoGuardar {
  insertados: Record<string, number>;
  anulados: number;
  respaldo: string | null;
  /** Datos de la manga que siguieron a su animal en la importación nueva, y los que quedaron sin animal (anulados). */
  mangaReenlazados?: number;
  mangaSinAnimal?: number;
}

/** Alerta que el dueño desactivó para un animal (no corresponde), con el motivo. */
export interface AlertaSilenciada {
  id: string;
  animalId: string;
  tipo: string;
  texto: string;
  motivo: string;
  creadoEn: string;
}

/** Jornada de trabajo (la manga) tal como la usa la app. */
export type { Jornada, Pasada } from '../../packages/reglas/src/jornada.ts';
