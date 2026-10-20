// Importador con los libros de prueba (datos inventados): debe dar lo mismo que el importador v0.3 en Python.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importar, ErrorImportacion, fechaBaja, fechaEscrita, toroKey } from '../src/importador.ts';
import { comoFilaV03 } from './comparar.ts';

const fx = (n: string) => JSON.parse(readFileSync(new URL('../../../test/fixtures/' + n, import.meta.url), 'utf8'));
const inv = fx('prueba-inventario.json');
const aso = fx('prueba-asocebu.json');
const esp = fx('prueba-esperado.json');
const r = importar(inv, aso, { hoy: esp.hoy });
const porFila = new Map(r.animales.map((a) => [a.fila, a]));
const animal = (n: number) => porFila.get(n + 2)!; // animal N del libro de prueba = fila N + 2
/** Los del INVENTARIO GENERAL (los que compara el importador v0.3); los de MUERTES-VENTAS tienen fila negativa. */
const delInventario = (l: typeof r.animales) => l.filter((a) => a.fila > 0);

test('paridad con el importador v0.3 (Python), columna por columna', () => {
  assert.equal(delInventario(r.animales).length, esp.animales.length);
  delInventario(r.animales).forEach((a, i) => {
    const fila = comoFilaV03(a);
    esp.columnas.forEach((col: string, j: number) => {
      assert.equal(String(fila[j]), String(esp.animales[i][j]), `fila ${a.fila} · ${col}`);
    });
  });
});

test('paridad de conteos, madres, toros y ASOCEBÚ', () => {
  const cnt: Record<string, number> = { ...r.resumen.porEstado };
  for (const [k, v] of Object.entries(r.resumen.porFuncion)) cnt['fun ' + k] = v;
  // desde el 20/10/2026 entran también los de MUERTES-VENTAS que no están en el inventario: 2 muertos y 1 vendido
  assert.deepEqual(cnt, { ...esp.cnt, Muerto: esp.cnt.Muerto + 2, Vendido: 1 });
  assert.deepEqual(r.resumen.madres, { viva: esp.madres.viva ?? 0, muerta: esp.madres.muerta ?? 0, sin: esp.madres.sin ?? 0 });
  assert.deepEqual(r.toros.map((t) => [t.nombre, t.veces]), esp.toros);
  assert.deepEqual(r.resumen.asocebu.porEstado, esp.asocebu);
  assert.equal(r.resumen.asocebu.sinAnimal, esp.asocebuSinAnimal);
  assert.equal(r.resumen.asocebu.cambios, esp.asocebuCambios);
  assert.equal(r.resumen.fechasInvertidas, esp.fechasInvertidas);
});

test('decisiones del 13/10/2026', () => {
  assert.equal(animal(1).categoria, 'Multípara');
  assert.deepEqual(animal(1).funciones, ['Donante', 'Vientre']);
  assert.equal(animal(1).sexo, 'Hembra');
  assert.equal(animal(5).raza, 'Holstein');
  assert.equal(animal(5).identificacion, 'arete del chip …0575');
  assert.equal(animal(6).raza, 'Pendiente');
  assert.equal(animal(6).categoria, 'Por definir');
  assert.ok(animal(6).alertas.some((t) => t.startsWith('Paradero por confirmar')));
  assert.equal(animal(7).estado, 'Muerto');
  assert.ok(animal(3).alertas.includes('N.º de ternero repetido (sigue hasta corregirlo)'));
  assert.ok(animal(4).alertas.includes('N.º de ternero repetido (sigue hasta corregirlo)'));
  assert.equal(animal(8).mocho, true);
  assert.equal(animal(14).ternero, '0808');
  assert.equal(animal(15).grado, '1/2');
  assert.equal(animal(15).areteA, '9003-A');
  assert.equal(animal(15).resultadoAsocebu, 'Aceptado');
  assert.equal(animal(17).estado, 'Activo');
  assert.equal(animal(2).padre, 'Curry SEX');
});

test('fecha invertida corregida (aftosa 08/12 → 12/08)', () => {
  assert.equal(animal(5).ultimoTrabajo, '2026-08-12');
  assert.equal(r.resumen.fechasInvertidas, 1);
});

test('registro de ASOCEBÚ con su animal o sin él', () => {
  const g26 = r.asocebu.find((x) => x.hoja === 'Girolando' && x.ternero === '26')!;
  assert.equal(g26.filaAnimal, animal(15).fila);
  assert.equal(g26.fechaRegistro, '2026-07-07');
  assert.equal(g26.nacimiento, null); // 29/02/2026 no existe
  assert.equal(g26.nacimientoTxt, '29/02/2026');
  const g173 = r.asocebu.find((x) => x.ternero === '173')!;
  assert.equal(g173.filaAnimal, null);
  assert.equal(g173.muerto, true);
  const gyr = r.asocebu.find((x) => x.hoja === 'Gyr')!;
  assert.equal(gyr.filaAnimal, null);
  assert.match(gyr.nota, /es otro animal \(Criolla/);
  assert.equal(gyr.fiv, 'FIV N°5');
});

test('sin hoja INVENTARIO GENERAL: error claro', () => {
  assert.throws(() => importar({ Hoja1: [] }, null, { hoy: '2026-10-13' }), ErrorImportacion);
});

test('sin registro de ASOCEBÚ también importa', () => {
  const r2 = importar(inv, null, { hoy: '2026-10-13' });
  assert.equal(delInventario(r2.animales).length, 19);
  assert.equal(r2.asocebu.length, 0);
});

test('utilidades', () => {
  assert.equal(fechaEscrita('Junio 2, 2026'), '2026-06-02');
  assert.equal(fechaEscrita('Agosto 12, 2026'), '2026-08-12');
  assert.equal(fechaEscrita('algo'), null);
  assert.equal(toroKey('MAGNUS MAXIMA'), 'MAGNUS');
  assert.equal(toroKey('PeakAltaMayo'), 'MAYO');
  assert.equal(toroKey('EL CRIADOR'), 'CRIADOR');
  assert.equal(toroKey('COROMANDEL FIV'), 'COROMANDEL');
});

// Caso real del 14/10/2026: se agregó la columna «ARETE ASOCEBÚ (GIROLANDO)» entre TERNERO N° y RGN.
// Con columnas fijas, la raza se leía del Registro L.A. y el sexo del Estado. Ahora se buscan por su título.
function conColumnaNueva(libro: Record<string, unknown[][]>, idx: number, titulo: string, valores: Record<number, string>) {
  const h = libro['INVENTARIO GENERAL'].map((fila, i) => {
    const f = [...fila];
    f.splice(idx, 0, i === 1 ? titulo : i >= 2 ? valores[i + 1] ?? null : null);
    return f;
  });
  return { ...libro, 'INVENTARIO GENERAL': h };
}

test('columna agregada en el Excel: todo se sigue leyendo bien', () => {
  const inv2 = conColumnaNueva(inv, 4, 'ARETE ASOCEBÚ (GIROLANDO)', { 5: '9004-A' });
  const r2 = importar(inv2 as never, aso, { hoy: esp.hoy });
  assert.equal(r2.columnas.mapa.raza, 8);
  assert.equal(r2.columnas.mapa.areteA, 4);
  assert.equal(r2.columnas.mapa.sexo, 20);
  delInventario(r2.animales).forEach((a, i) => {
    const fila = comoFilaV03(a);
    esp.columnas.forEach((col: string, j: number) => {
      // el ternero 0297 (fila 5) no tenía arete; ahora lo toma de la columna nueva
      const esperado = a.fila === 5 && col === 'Arete -A' ? '9004-A' : esp.animales[i][j];
      assert.equal(String(fila[j]), String(esperado), `fila ${a.fila} · ${col}`);
    });
  });
  assert.equal(r2.animales[2].areteA, '9004-A');
});

test('campos separados: RGN, RGD, Registro L.A. y Arete ASOCEBÚ', () => {
  assert.equal(animal(1).rgn, 'PRBN-0019');
  assert.equal(animal(2).rgn, '', 'el 9001A del RGN es un arete, no un registro');
  assert.equal(animal(2).areteA, '9001-A');
  assert.equal(animal(8).rgd, 'PRBD-0450');
  assert.equal(animal(18).la, 'AF-1234');
  assert.equal(animal(18).raza, 'Nelore');
  assert.equal(animal(15).rgn, 'PRBL-0125', 'ASOCEBÚ manda');
  assert.equal(animal(15).rgd, 'PRBL-0125', 'el registro de ASOCEBÚ va tanto en RGN como en RGD');
  assert.equal(animal(3).madreEid, '982000000001002');
  assert.equal(animal(11).madreLid, '4-444');
});

test('columnas corregidas a mano en la revisión', () => {
  const r3 = importar(inv, aso, { hoy: esp.hoy, columnas: { raza: null } });
  assert.ok(delInventario(r3.animales).every((a) => a.raza === 'Pendiente'));
  const d = r3.columnas.inventario.find((c) => c.campo === 'raza')!;
  assert.equal(d.indice, null);
  const ok = r.columnas.inventario.find((c) => c.campo === 'raza')!;
  assert.equal(ok.letra, 'H');
  assert.deepEqual(ok.ejemplos.slice(0, 2), ['NELORE', 'GIROLANDO']);
});

test('MUERTES-VENTAS: los que no están en el inventario entran con su baja (20/10/2026)', () => {
  const bajas = r.animales.filter((a) => a.fila < 0);
  assert.deepEqual(bajas.map((a) => [a.fila, a.estado, a.identificacion, a.bajaCausa, a.bajaFecha, a.bajaFechaAprox]), [
    [-3, 'Muerto', 'chip 982000000009999', 'Parto', '2026-02-01', false],
    [-4, 'Vendido', 'lomo 7-777', '', '2025-03-15', false],
    [-5, 'Muerto', 'registro PRBD-900', 'Vejez', '2025-07-07', false],
  ]);
  assert.equal(bajas[0].lomo, '4-999');
  assert.deepEqual([bajas[2].rgn, bajas[2].rgd, bajas[2].categoria, bajas[2].sexo, bajas[2].raza], ['PRBD-900', 'PRBD-900', 'Multípara', 'Hembra', 'Girolando']);
  assert.ok(bajas.every((a) => a.origen.length === 0 && a.funciones.length === 0));
  // el ternero 188 sí está en el inventario: queda muerto con su fecha y causa
  const t188 = r.animales.find((a) => a.ternero === '188')!;
  assert.deepEqual([t188.estado, t188.bajaFecha, t188.bajaCausa], ['Muerto', '2026-09-20', 'Diarrea']);
  assert.ok(r.avisos.some((x) => x.clave === 'bajasagregadas' && x.n === 3));
  assert.equal(r.resumen.total, 22);
});

test('fecha de una baja: dd/mm/aaaa, mm/dd/aaaa, «AGOSTO DE 2026», DESCONOCIDA', () => {
  assert.deepEqual(fechaBaja('17/06/2026'), { fecha: '2026-06-17', aprox: false });
  assert.deepEqual(fechaBaja('15/07/26'), { fecha: '2026-07-15', aprox: false });
  assert.deepEqual(fechaBaja('9/20/2026'), { fecha: '2026-09-20', aprox: false });
  assert.deepEqual(fechaBaja('5/12/2026', '2026-10-20'), { fecha: '2026-05-12', aprox: false }, 'futura con día ≤ 12: estaba mes/día');
  assert.deepEqual(fechaBaja('05/12/2025', '2026-10-20'), { fecha: '2025-12-05', aprox: false }, 'pasada: se deja');
  assert.deepEqual(fechaBaja('AGOSTO DE 2026'), { fecha: '2026-08-01', aprox: true });
  assert.deepEqual(fechaBaja('Julio del 2026'), { fecha: '2026-07-01', aprox: true });
  assert.deepEqual(fechaBaja('DESCONOCIDA'), { fecha: null, aprox: false });
  assert.deepEqual(fechaBaja({ f: '2026-03-24' }), { fecha: '2026-03-24', aprox: false });
});
