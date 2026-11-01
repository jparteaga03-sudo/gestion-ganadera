// Candidatas a descarte: reglas puras. En la 0.5.4 son las «manuales»: los animales activos cuya última calificación
// (Día 0 en la manga o del Excel) es DESCARTE, con su motivo. Dejan de ser candidatas cuando una calificación posterior
// las vuelve a poner en servicio o cuando se les da la baja. Las automáticas (infertilidad) vienen después.

export interface CalifEvento {
  animalId: string;
  tipo: string;
  texto: string;
  nota: string;
  fecha: string | null;
  trabajo: string;
}

export interface Candidata {
  animalId: string;
  fecha: string | null;
  trabajo: string;
  motivo: string;
  /** v0.9.22: algo que contradice el motivo (p. ej. «Ojo: parió el 18/08/2026 — revisar»). No la saca de la lista. */
  aviso?: string;
}

/** Motivos de descarte por no preñar (repetidora, vacía, infértil, abortos, servicios sin ternero…). */
export const MOTIVO_REPRODUCTIVO = /repet|no pre[ñn]|vac[ií]a|inf[eé]rtil|abort|sin ternero|anestro|no cicl|no queda/i;

/**
 * Una candidata por no preñar que parió hace poco (o después de la marca) se avisa: «Ojo: parió el dd/mm/aaaa —
 * revisar». Cuenta un parto en los 400 días antes de la marca (lo que tarda una gestación y un poco más) o después.
 */
export function avisoPartoReciente(c: Candidata, partos: string[]): string {
  if (!MOTIVO_REPRODUCTIVO.test(c.motivo) || !partos.length) return '';
  const u = [...partos].sort().pop()!;
  if (c.fecha && Date.parse(c.fecha) - Date.parse(u) > 400 * 864e5) return '';
  const [y, m, d] = u.split('-');
  return `Ojo: parió el ${d}/${m}/${y} — revisar si sigue siendo candidata`;
}

/**
 * Las calificaciones que cuentan para descarte: las de PESAJES y de la manga (`trabajos`, tipo calificación) y, del
 * historial reproductivo del Excel, el «Resultado final: Descarte» del Día 0 de un protocolo (IATF N.º 8) con su motivo.
 * Una calificación posterior (Buena, Regular) o un servicio posterior la sacan de candidatas.
 */
export function eventosDescarte(
  trabajos: CalifEvento[],
  repro: { animalId: string; tipo: string; fecha: string | null; detalle: string; programa: string; titulo: string }[],
): CalifEvento[] {
  const extra: CalifEvento[] = [];
  for (const e of repro) {
    if (e.tipo === 'protocolo' && /Resultado final: Descarte/i.test(e.detalle)) {
      const m = /Motivo: ([^·]+)/.exec(e.detalle);
      extra.push({ animalId: e.animalId, tipo: 'calificacion', texto: 'Descarte', nota: m ? m[1].trim() : '', fecha: e.fecha, trabajo: e.programa });
    } else if ((e.tipo === 'inseminacion' || e.tipo === 'transferencia') && e.fecha) {
      // volvió a servicio: deja de ser candidata
      extra.push({ animalId: e.animalId, tipo: 'calificacion', texto: 'Servida', nota: '', fecha: e.fecha, trabajo: e.programa });
    }
  }
  return [...trabajos, ...extra];
}

export function candidatasDescarte(eventos: CalifEvento[], activo: (animalId: string) => boolean): Candidata[] {
  const ultima = new Map<string, CalifEvento>();
  for (const e of eventos) {
    if (e.tipo !== 'calificacion') continue;
    const u = ultima.get(e.animalId);
    // el mismo día, una marca de descarte le gana al servicio (se la inseminó y se la marcó igual)
    const f = e.fecha ?? '', fu = u?.fecha ?? '';
    if (!u || f > fu || (f === fu && e.texto !== 'Servida')) ultima.set(e.animalId, e);
  }
  const r: Candidata[] = [];
  for (const e of ultima.values()) {
    if (e.texto !== 'Descarte' || !activo(e.animalId)) continue;
    r.push({ animalId: e.animalId, fecha: e.fecha, trabajo: e.trabajo, motivo: e.nota.trim() || 'Sin motivo' });
  }
  return r.sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? ''));
}
