// Un color propio para cada variante de un dato (24/10/2026): cada tropa, cada estado, cada categoría, cada función y cada
// estado reproductivo. En la manga sirve para darse cuenta de un vistazo de que el animal leído no es de la tropa que se
// trabaja. El color de una tropa es el mismo en toda la app (INICIO, manga, listas).

/** 16 colores bien distintos entre sí, para las tropas. */
export const PALETA_TROPAS = [
  '#1F4E9A', '#C2477E', '#0E7490', '#C98A12', '#6B4FBB', '#B42318', '#1E7A4C', '#8A5A2B',
  '#334155', '#9D174D', '#4D7C0F', '#7C3AED', '#B45309', '#0F766E', '#BE185D', '#2563EB',
];

/** Color de una tropa: por su lugar en orden alfabético entre todas las tropas (estable mientras no cambien). */
export function colorTropa(lote: string, todas: string[]): string {
  if (!lote) return '#64748B';
  const l = [...new Set(todas.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const i = l.indexOf(lote);
  if (i < 0) {
    let h = 0;
    for (const ch of lote) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return PALETA_TROPAS[h % PALETA_TROPAS.length];
  }
  return PALETA_TROPAS[i % PALETA_TROPAS.length];
}

export const COLOR_ESTADO: Record<string, string> = { Activo: '#1E7A4C', Muerto: '#B42318', Vendido: '#475569', Descarte: '#C2410C' };

export const COLOR_CATEGORIA: Record<string, string> = {
  Nulípara: '#0E7490', Primípara: '#7C3AED', Multípara: '#1F4E9A', Lactante: '#DB2777', Destete: '#C98A12',
  Torillo: '#4D7C0F', Toro: '#7C2D12', 'Por definir': '#64748B',
};

export const COLOR_FUNCION: Record<string, string> = {
  Vientre: '#1F4E9A', Donante: '#9D174D', Receptora: '#0F766E', Ordeño: '#0284C7', Reproductor: '#7C2D12', Engorde: '#B45309',
};

export function colorRepro(e: string): string {
  if (!e) return '#64748B';
  if (/pendiente/i.test(e)) return '#B7791F';
  if (/vac/i.test(e)) return '#475569';
  if (/IATF/i.test(e)) return '#1E7A4C';
  if (/FIV/i.test(e)) return '#7C3AED';
  if (/TE\)/.test(e)) return '#0E7490';
  if (/monta/i.test(e)) return '#B45309';
  return '#15803D';
}
