// Servicios y diagnósticos hechos en la manga como eventos de la hoja de vida reproductiva (v0.9.1): las inseminaciones,
// transferencias y diagnósticos de la manga se guardan en eventos_trabajo, y aquí se convierten en eventos de
// REPRODUCCIÓN (mismo formato que los del Excel) para que aparezcan en todos lados: trabajos IATF/FIV, historial del
// animal, ficha, catálogo de toros, preñadas, nacimientos. El trabajo (programa) es la campaña o la jornada.
// También el estado «Pendiente de confirmación»: servida y todavía sin diagnóstico.
import type { Fecha } from './texto.ts';
import { diasEntre, fmt } from './texto.ts';

export interface TrabajoMangaRepro {
  id: string;
  animalId: string;
  fecha: Fecha | null;
  /** servicio (datos.tipo inseminacion | transferencia) o diagnostico. */
  tipo: string;
  /** Servicio: toro o embrión. Diagnóstico: Preñada o Vacía. */
  texto: string;
  resultado: string;
  /** Nombre de la jornada. */
  trabajo: string;
  origen: string;
  datos?: Record<string, unknown> | null;
}

export interface EventoReproManga {
  id: string;
  animalId: string;
  fecha: Fecha | null;
  tipo: 'inseminacion' | 'transferencia' | 'diagnostico' | 'control' | 'aspiracion' | 'celo' | 'revision' | 'tratamiento';
  titulo: string;
  resultado: string;
  toro: string;
  programa: string;
  origen: string;
  vieneDe: string | null;
  /** Quién inseminó, transfirió o aspiró (v0.9.17). */
  tecnico?: string;
  /** Inseminación: tipo de semen (convencional o sexado; 06/11/2026). */
  semen?: string;
  /** Aspiración: ovocitos aspirados y viables. */
  ovocitos?: { aspirados: number | null; viables: number | null };
  /** Transferencia: la donante del embrión (23/11/2026). */
  donante?: string;
  /** Transferencia (25/11/2026): nombre de la donante de otra cabaña y raza del embrión. */
  donanteNombre?: string;
  razaEsperada?: string;
  /** 01/12/2026: raza de una donante de otra cabaña (para la raza del ternero). */
  razaDonante?: string;
}

/** «Inseminó», «Transfirió» o «Aspiró» según el servicio. */
export const rotuloTecnico = (tipo: string) => (tipo === 'transferencia' ? 'Transfirió' : tipo === 'aspiracion' ? 'Aspiró' : 'Inseminó');

/**
 * Convierte lo reproductivo de la manga. `programaDe(nombreJornada)` = nombre de la campaña o de la jornada.
 * `servicios` = los servicios que ya están (del Excel) para enlazar un diagnóstico de la manga con su servicio.
 */
export function reproDeManga(
  trabajos: TrabajoMangaRepro[],
  programaDe: (jornada: string) => string,
  servicios: { id: string; animalId: string; fecha: Fecha | null; tipo: string; toro: string }[] = [],
): EventoReproManga[] {
  const out: EventoReproManga[] = [];
  const servs = servicios.filter((s) => (s.tipo === 'inseminacion' || s.tipo === 'transferencia') && s.fecha).map((s) => ({ ...s }));
  const orden = [...trabajos].filter((t) => t.fecha && (t.tipo === 'servicio' || t.tipo === 'diagnostico' || t.tipo === 'aborto' || t.tipo === 'aspiracion' || t.tipo === 'celo' || t.tipo === 'ginecologia' || t.tipo === 'hormonal')).sort((a, b) => a.fecha!.localeCompare(b.fecha!) || (a.tipo === 'servicio' ? -1 : 1));
  for (const t of orden) {
    const programa = programaDe(t.trabajo) || t.trabajo;
    const tecnico = String((t.datos as { tecnico?: unknown } | null | undefined)?.tecnico ?? '').trim();
    // v0.9.21: celo observado, revisión ginecológica y tratamiento hormonal (en la hoja de vida reproductiva; no cambian
    // el estado: resultado vacío para que no cuenten como diagnóstico)
    if (t.tipo === 'celo' || t.tipo === 'ginecologia' || t.tipo === 'hormonal') {
      const tipo = t.tipo === 'celo' ? 'celo' : t.tipo === 'ginecologia' ? 'revision' : 'tratamiento';
      const titulo = t.tipo === 'celo' ? 'Celo observado' : t.tipo === 'ginecologia' ? `Revisión ginecológica · ${t.texto}` : `Tratamiento hormonal · ${t.texto}`;
      out.push({ id: 'manga-' + t.id, animalId: t.animalId, fecha: t.fecha, tipo, titulo, resultado: '', toro: '', programa, origen: t.origen, vieneDe: null });
      continue;
    }
    if (t.tipo === 'aspiracion') {
      // aspiración de la manga (v0.9.17): entra a REPRODUCCIÓN › Aspiraciones como las de la planilla de donantes
      const x = (t.datos ?? {}) as { aspirados?: number | null; viables?: number | null };
      const a = x.aspirados ?? null, v = x.viables ?? null;
      const nums = a !== null || v !== null;
      out.push({
        id: 'manga-' + t.id, animalId: t.animalId, fecha: t.fecha, tipo: 'aspiracion',
        titulo: nums ? `Aspiración (OPU) · ${a ?? '¿?'} ovocitos, ${v ?? '¿?'} viables` : 'Aspiración (OPU) · Sin ovocitos anotados',
        resultado: nums ? `${v ?? 0} viables de ${a ?? 0}` : 'Aspirada', toro: '', programa, origen: t.origen, vieneDe: null, tecnico, ovocitos: { aspirados: a, viables: v },
      });
      continue;
    }
    if (t.tipo === 'servicio') {
      const dx = (t.datos ?? {}) as { tipo?: string; donante?: string; toro?: string; semen?: string; donanteNombre?: string; raza?: string; razaDonante?: string };
      const te = dx.tipo === 'transferencia';
      // 23/11/2026: la donante y el toro del embrión (casillas separadas; lo escrito antes «REIG-120 × Tsunami» se separa)
      const pe = te ? partesEmbrion(t.texto) : null;
      const e: EventoReproManga = {
        id: 'manga-' + t.id, animalId: t.animalId, fecha: t.fecha, tipo: te ? 'transferencia' : 'inseminacion',
        titulo: te ? `Transferencia de embrión${t.texto ? ' · ' + t.texto : ''}` : `IATF · ${t.texto ? 'toro ' + t.texto : 'toro sin anotar'}`,
        resultado: te ? 'Transferida' : 'Inseminada', toro: te ? (dx.toro || pe?.toro || '') : t.texto, ...(te ? { donante: dx.donante || pe?.donante || '', ...(dx.donanteNombre ? { donanteNombre: dx.donanteNombre } : {}), ...(dx.raza ? { razaEsperada: dx.raza } : {}), ...(dx.razaDonante ? { razaDonante: dx.razaDonante } : {}), ...(dx.semen ? { semen: dx.semen } : {}) } : {}), programa, origen: t.origen, vieneDe: null, tecnico,
        ...(!te && typeof t.datos?.semen === 'string' && t.datos.semen ? { semen: t.datos.semen } : {}),
      };
      out.push(e);
      servs.push({ id: e.id, animalId: e.animalId, fecha: e.fecha, tipo: e.tipo, toro: e.toro });
    } else if (t.tipo === 'aborto') {
      // aborto anotado en la manga (trabajo aislado): va al servicio que lo explicaba
      const serv = servs.filter((s) => s.animalId === t.animalId && s.fecha! <= t.fecha!).sort((a, b) => a.fecha!.localeCompare(b.fecha!)).pop() ?? null;
      out.push({
        id: 'manga-' + t.id, animalId: t.animalId, fecha: t.fecha, tipo: 'control', titulo: t.origen.includes('Cumplimiento de partos') ? 'Aborto (confirmado al revisar los partos)' : 'Aborto (anotado en la manga)', resultado: 'Aborto',
        toro: serv?.toro ?? '', programa: serv ? programaDeServicio(serv, out, programa) : programa, origen: t.origen, vieneDe: serv?.id ?? null,
      });
    } else {
      const r = /pre/i.test(t.texto || t.resultado) ? 'Preñada' : 'Vacía';
      const serv = servs.filter((s) => s.animalId === t.animalId && s.fecha! <= t.fecha!).sort((a, b) => a.fecha!.localeCompare(b.fecha!)).pop() ?? null;
      out.push({
        id: 'manga-' + t.id, animalId: t.animalId, fecha: t.fecha, tipo: 'diagnostico', titulo: `Diagnóstico: ${r.toLowerCase()}`, resultado: r,
        toro: serv?.toro ?? '', programa: serv ? programaDeServicio(serv, out, programa) : programa, origen: t.origen, vieneDe: serv?.id ?? null,
      });
    }
  }
  return out;
}
/** El diagnóstico va al mismo trabajo que su servicio (si el servicio también vino de la manga). */
function programaDeServicio(serv: { id: string }, hechos: EventoReproManga[], porDefecto: string): string {
  return hechos.find((e) => e.id === serv.id)?.programa ?? porDefecto;
}

export interface PendienteConfirmacion {
  tipo: 'inseminacion' | 'transferencia';
  fecha: Fecha;
  dias: number;
  toro: string;
}

/**
 * Servida y todavía sin diagnóstico: su último servicio no tiene un diagnóstico (ni un parto) después. Solo con
 * servicios de los últimos 300 días (uno más viejo sin diagnóstico ya no se confirma por ecografía).
 */
export function pendienteConfirmacion(
  eventos: { tipo: string; fecha: Fecha | null; resultado: string; toro: string }[],
  hoy: Fecha,
  ultimoParto: Fecha | null = null,
): PendienteConfirmacion | null {
  const con = eventos.filter((e) => e.fecha && e.fecha <= hoy);
  const serv = con.filter((e) => e.tipo === 'inseminacion' || e.tipo === 'transferencia').sort((a, b) => a.fecha!.localeCompare(b.fecha!)).pop();
  if (!serv) return null;
  if (ultimoParto && ultimoParto >= serv.fecha!) return null;
  const diag = con.some((e) => (e.tipo === 'diagnostico' || e.tipo === 'control') && e.fecha! >= serv.fecha! && !!e.resultado);
  if (diag) return null;
  const dias = diasEntre(serv.fecha!, hoy);
  if (dias > 300) return null;
  return { tipo: serv.tipo as 'inseminacion' | 'transferencia', fecha: serv.fecha!, dias, toro: serv.toro };
}

export const ESTADO_PENDIENTE = 'Pendiente de confirmación';

/** «PENDIENTE DE CONFIRMACIÓN · inseminada el 03/10/2026 · hace 22 días». */
export function textoPendiente(p: PendienteConfirmacion): string {
  return `${ESTADO_PENDIENTE.toUpperCase()} · ${p.tipo === 'transferencia' ? 'Transferida' : 'Inseminada'} el ${fmt(p.fecha)} · Hace ${p.dias} ${p.dias === 1 ? 'día' : 'días'}`;
}

/** Para mostrar junto al estado: «Servida el 03/10/2026 · Hace 22 días» (vacío si no está pendiente de confirmación). */
export function detallePendiente(a: { estadoRepro: string; fechaServicio: Fecha | null }, hoy: Fecha): string {
  if (a.estadoRepro !== ESTADO_PENDIENTE || !a.fechaServicio) return '';
  const d = diasEntre(a.fechaServicio, hoy);
  return `Servida el ${fmt(a.fechaServicio)} · Hace ${d} ${d === 1 ? 'día' : 'días'}`;
}

/** «ROI-697 x KORINGA» → donante ROI-697, toro KORINGA (lo que se escribió en una sola casilla antes del 23/11/2026). */
export function partesEmbrion(texto: string): { donante: string; toro: string } {
  const m = /^(.+?)\s+[x×X]\s+(.+)$/.exec(texto.trim());
  return m ? { donante: m[1].trim(), toro: m[2].trim() } : { donante: '', toro: '' };
}

