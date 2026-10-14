/** 1749 → «1.749» (punto de miles, coma decimal). */
export function num(n: number | null | undefined, decimales = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const [ent, dec] = Math.abs(n).toFixed(decimales).split('.');
  const conPuntos = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '−' : '') + conPuntos + (dec ? ',' + dec : '');
}

/** «2026-10-14T09:30:05» → «14/10/2026 09:30». */
export function fechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(iso);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}` + (m[4] ? ` ${m[4]}:${m[5]}` : '');
}

/** Segundos desde 1970 → «14/10/2026 09:30». */
export function fechaHoraDeSegundos(seg: number): string {
  const d = new Date(seg * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function tamano(bytes: number): string {
  if (bytes < 1024 * 1024) return num(bytes / 1024, 0) + ' KB';
  return num(bytes / 1024 / 1024, 1) + ' MB';
}

/** Cuenta y ordena de mayor a menor. */
export function ordenarConteo(obj: Record<string, number>): [string, number][] {
  return Object.entries(obj).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
}
