import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fraccion, leerProporcion, proporcionEsperada, proporcionHolando, textoProporcion } from '../src/proporcion.ts';
import { limpiarToro, toroKey } from '../src/importador.ts';

test('leerProporcion entiende fracciones, porcentajes y PO', () => {
  assert.equal(leerProporcion('5/8'), 0.625);
  assert.equal(leerProporcion(' 3/4 hol '), 0.75);
  assert.equal(leerProporcion('62,5 %'), 0.625);
  assert.equal(leerProporcion('PO'), 0.625);
  assert.equal(leerProporcion('0,5'), 0.5);
  assert.equal(leerProporcion('9/8'), null);
  assert.equal(leerProporcion('x'), null);
});

test('proporción de los hijos = promedio de toro y vaca', () => {
  assert.equal(proporcionHolando('Holstein'), 1);
  assert.equal(proporcionHolando('Gyr'), 0);
  assert.equal(proporcionHolando('Girolando', '1/2'), 0.5);
  assert.equal(proporcionHolando('Nelore', '1/2'), null);
  const r = proporcionEsperada({ raza: 'Girolando', proporcion: '5/8' }, { raza: 'Girolando', grado: '1/2' });
  assert.equal(r.valor, 0.5625);
  assert.equal(r.texto, '9/16 Holando · 7/16 Gyr');
  assert.equal(proporcionEsperada({ raza: 'Gyr', proporcion: '' }, { raza: 'Holstein', grado: '' }).texto, '1/2 Holando · 1/2 Gyr');
  assert.equal(proporcionEsperada({ raza: 'Girolando', proporcion: '' }, { raza: 'Holstein', grado: '' }).falta, 'falta la proporción del toro');
  assert.equal(proporcionEsperada({ raza: 'Girolando', proporcion: '3/4' }, { raza: 'Girolando', grado: '' }).falta, 'falta el grado de la madre');
  assert.equal(fraccion(0.75), '3/4');
  assert.equal(textoProporcion(1), 'Holstein puro');
});

test('el mismo toro con o sin «(RGD …)» / «(sin RGD)» es uno solo', () => {
  assert.equal(limpiarToro('Jambu FIV da Garoupa (sin RGD)'), 'Jambu FIV da Garoupa');
  assert.equal(limpiarToro('Dc10 FIV da Cometa (RGD AGJZ-878)'), 'Dc10 FIV da Cometa');
  assert.equal(toroKey('Jambu FIV da Garoupa (sin RGD)'), toroKey('JAMBU FIV DA GAROUPA'));
});
