// Bajas (muertes, descartes y ventas): reglas puras.

/** Causa resumida para agrupar: «MUERTE POR APARENTE PICADURA DE VIBORA» → «Picadura de víbora». */
export function causaCorta(c: string): string {
  let x = c.trim().toUpperCase().replace(/[ÀÁÂ]/g, 'A').replace(/[ÈÉÊ]/g, 'E').replace(/[ÌÍÎ]/g, 'I').replace(/[ÒÓÔ]/g, 'O').replace(/[ÙÚÛ]/g, 'U');
  if (!x || x === 'DESCONOCIDA' || x === 'DESCONOCIDO' || x === 'SIN DATO') return 'Desconocida';
  x = x.replace(/^(MUERTE|MUERTO|MURIO)\s+POR\s+/, '').replace(/^DESCARTE\s+POR\s+/, '').replace(/^APARENTE\s+/, '').replace(/^POR\s+/, '');
  x = x.split(/[.;]/)[0].trim();
  if (x.includes('VIBORA') || x.includes('VIVORA')) return 'Picadura de víbora';
  if (x.includes('HIPOTERMIA')) return 'Hipotermia';
  if (x.includes('INFERTIL')) return 'Infertilidad';
  if (x.includes('ANEMIA')) return 'Anemia severa';
  if (x.includes('TIMPANISMO')) return 'Timpanismo';
  if (x.includes('INTOXICA')) return 'Intoxicación';
  if (x.includes('ACCIDENTE')) return 'Accidente';
  if (x.includes('HERNIA')) return 'Hernia umbilical';
  if (x.includes('LESION')) return 'Lesión';
  if (x.includes('INDETERMINADA')) return 'Enfermedad indeterminada';
  const t = x.toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
