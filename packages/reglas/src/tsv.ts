// Texto copiado de Excel (columnas separadas por tabulación, filas por salto de línea).
// Excel pone entre comillas las celdas que tienen saltos de línea, tabulaciones o comillas.

/** Convierte lo pegado en una tabla de textos. */
export function leerTSV(texto: string): string[][] {
  const t = texto.replace(/\r\n?/g, '\n');
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let i = 0;
  let entreComillas = false;
  let inicioCelda = true;
  while (i < t.length) {
    const ch = t[i];
    if (entreComillas) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          celda += '"';
          i += 2;
          continue;
        }
        entreComillas = false;
        i++;
        continue;
      }
      celda += ch;
      i++;
      continue;
    }
    if (ch === '"' && inicioCelda) {
      entreComillas = true;
      inicioCelda = false;
      i++;
      continue;
    }
    if (ch === '\t') {
      fila.push(celda);
      celda = '';
      inicioCelda = true;
      i++;
      continue;
    }
    if (ch === '\n') {
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = '';
      inicioCelda = true;
      i++;
      continue;
    }
    celda += ch;
    inicioCelda = false;
    i++;
  }
  if (celda !== '' || fila.length) {
    fila.push(celda);
    filas.push(fila);
  }
  // Excel agrega un salto de línea al final: ya no queda fila vacía extra.
  const ancho = Math.max(0, ...filas.map((f) => f.length));
  return filas.map((f) => (f.length < ancho ? [...f, ...new Array(ancho - f.length).fill('')] : f));
}

/** Convierte una tabla de textos en lo que Excel entiende al pegar. */
export function escribirTSV(tabla: string[][]): string {
  const celda = (v: string) => (/[\t\n\r"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
  return tabla.map((f) => f.map(celda).join('\t')).join('\r\n');
}
