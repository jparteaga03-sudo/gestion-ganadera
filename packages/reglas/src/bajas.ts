// Bajas (muertes, descartes y ventas): reglas puras.

/** A dónde va un animal descartado o vendido (decisión del 25/10/2026). */
export const DESTINOS_BAJA = ['Matadero', 'Consumo interno', 'Venta en pie'];
export const TIPOS_BAJA = [{ estado: 'Muerto', t: 'Muerte' }, { estado: 'Vendido', t: 'Venta' }, { estado: 'Descarte', t: 'Descarte' }];

/** Destino escrito dentro de la causa («…DESTINADO PARA CONSUMO INTERNO»); vacío = sin especificar. */
export function destinoDeCausa(causa: string): string {
  const x = causa.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (x.includes('CONSUMO INTERNO') || x.includes('CONSUMO DE LA CABANA')) return 'Consumo interno';
  if (x.includes('MATADERO') || x.includes('FRIGORIFICO')) return 'Matadero';
  if (x.includes('EN PIE')) return 'Venta en pie';
  return '';
}

/** La causa sin la parte del destino: «DESCARTE POR INFERTILIDAD. DESTINADO PARA CONSUMO INTERNO» → «DESCARTE POR INFERTILIDAD». */
export function causaSinDestino(causa: string): string {
  return causa.replace(/[.,;]?\s*DESTINAD[OA]\s+(PARA|A|AL)\s+.*$/i, '').trim();
}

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
