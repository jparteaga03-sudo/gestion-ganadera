import { test } from 'node:test';
import assert from 'node:assert/strict';
import { causaCorta } from '../src/bajas.ts';

test('causa resumida para agrupar las bajas', () => {
  assert.equal(causaCorta('MUERTE POR APARENTE PICADURA DE VIBORA'), 'Picadura de víbora');
  assert.equal(causaCorta('PICADURA DE VIBORA'), 'Picadura de víbora');
  assert.equal(causaCorta('MUERTE POR HIPOTERMIA'), 'Hipotermia');
  assert.equal(causaCorta('DESCARTE POR INFERTILIDAD. DESTINADO PARA CONSUMO INTERNO'), 'Infertilidad');
  assert.equal(causaCorta('MUERTE POR ANEMIA SEVERA Y POSTRACIÓN'), 'Anemia severa');
  assert.equal(causaCorta('BABESIOSIS CRÓNICA, ANEMIA SEVERA Y TIMPANISMO SECUNDARIO A LA POSTRACIÓN.'), 'Anemia severa');
  assert.equal(causaCorta('INTOXICACIÒN'), 'Intoxicación');
  assert.equal(causaCorta('HIPOCALCEMIA Y ANAPLASMOSIS'), 'Hipocalcemia y anaplasmosis');
  assert.equal(causaCorta('DESCONOCIDA'), 'Desconocida');
  assert.equal(causaCorta(''), 'Desconocida');
});

test('destino del descarte escrito en la causa', async () => {
  const { destinoDeCausa, causaSinDestino } = await import('../src/bajas.ts');
  assert.equal(destinoDeCausa('DESCARTE POR INFERTILIDAD. DESTINADO PARA CONSUMO INTERNO'), 'Consumo interno');
  assert.equal(destinoDeCausa('MAL TEMPERAMENTO, VA AL MATADERO'), 'Matadero');
  assert.equal(destinoDeCausa('INFERTILIDAD'), '');
  assert.equal(causaSinDestino('DESCARTE POR INFERTILIDAD. DESTINADO PARA CONSUMO INTERNO'), 'DESCARTE POR INFERTILIDAD');
});

test('índice de mortalidad por categoría y por tropa, con período', async () => {
  const { indiceMortalidad, muertesPorMes, bajasEnRango, estuvoEnPeriodo } = await import('../src/bajas.ts');
  const A = (id: string, estado: string, categoria: string, lote: string, bajaFecha: string | null = null, nacimiento: string | null = '2025-01-01') =>
    ({ id, estado, categoria, lote, nacimiento, bajaFecha });
  const hato = [
    A('1', 'Activo', 'Lactante', 'MATERNIDAD'), A('2', 'Activo', 'Lactante', 'MATERNIDAD'), A('3', 'Activo', 'Lactante', 'MATERNIDAD'),
    A('4', 'Muerto', 'Lactante', 'MATERNIDAD', '2026-03-10'),
    A('5', 'Muerto', 'Destete', 'DESTETES', '2025-06-01'), // antes del período: no cuenta
    A('6', 'Activo', 'Destete', 'DESTETES'),
    A('7', 'Vendido', 'Destete', 'DESTETES', '2026-08-01'), // vendido dentro: estuvo expuesto, no es muerte
    A('8', 'Muerto', 'Lactante', 'MATERNIDAD', null), // sin fecha: fuera con período, se avisa
    A('9', 'Activo', 'Lactante', 'MATERNIDAD', null, '2027-01-01'), // nace después del período
  ];
  const r = indiceMortalidad(hato, 'categoria', '2026-01-01', '2026-12-31');
  const lac = r.filas.find((f) => f.grupo === 'Lactante')!;
  assert.deepEqual([lac.expuestos, lac.muertos], [4, 1]);
  assert.equal(lac.indice, 25);
  const des = r.filas.find((f) => f.grupo === 'Destete')!;
  assert.deepEqual([des.expuestos, des.muertos, des.indice], [2, 0, 0]);
  assert.deepEqual([r.total.expuestos, r.total.muertos], [6, 1]);
  assert.equal(r.muertesSinFecha, 1);
  const t = indiceMortalidad(hato, 'lote', null, null);
  assert.deepEqual(t.filas.map((f) => [f.grupo, f.expuestos, f.muertos]), [['MATERNIDAD', 6, 2], ['DESTETES', 3, 1]]);
  assert.equal(t.muertesSinFecha, 0);
  assert.equal(estuvoEnPeriodo(A('x', 'Descarte', '', '', '2026-12-31'), '2026-01-01', '2026-06-30'), true, 'se fue después: estuvo');
  const meses = muertesPorMes(hato, '2026-01-01', '2026-04-30');
  assert.deepEqual(meses.map((x) => [x.mes, x.muertos]), [['2026-01', 0], ['2026-02', 0], ['2026-03', 1], ['2026-04', 0]]);
  assert.deepEqual(bajasEnRango(hato, 'Vendido', '2026-07-01', null).map((a) => a.id), ['7']);
  assert.deepEqual(bajasEnRango(hato, 'Muerto', null, null).map((a) => a.id), ['4', '5', '8']);
});
