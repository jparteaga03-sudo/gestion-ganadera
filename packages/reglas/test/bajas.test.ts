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
