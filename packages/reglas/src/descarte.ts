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
}

export function candidatasDescarte(eventos: CalifEvento[], activo: (animalId: string) => boolean): Candidata[] {
  const ultima = new Map<string, CalifEvento>();
  for (const e of eventos) {
    if (e.tipo !== 'calificacion') continue;
    const u = ultima.get(e.animalId);
    if (!u || (e.fecha ?? '') >= (u.fecha ?? '')) ultima.set(e.animalId, e);
  }
  const r: Candidata[] = [];
  for (const e of ultima.values()) {
    if (e.texto !== 'Descarte' || !activo(e.animalId)) continue;
    r.push({ animalId: e.animalId, fecha: e.fecha, trabajo: e.trabajo, motivo: e.nota.trim() || 'Sin motivo' });
  }
  return r.sort((x, y) => (y.fecha ?? '').localeCompare(x.fecha ?? ''));
}
